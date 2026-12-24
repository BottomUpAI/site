// Rook's page in a real browser, under the production CSP: the static shell says "not reported"
// until the feeds load, the fixtures fill every block, and each way the house can fail leaves the
// page quiet and honest (stale fades and says so; missing is hatched; hostile values never draw).
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { councilSnapshots, FIXTURE_NOW, snapshots } from "./live-fixtures";

const NOW = FIXTURE_NOW;
const PATH = "/agents/rook/";

type Snaps = Record<string, unknown>;
const rookSnaps = (now = NOW): Snaps => ({ ...councilSnapshots(now), systems: snapshots(now).systems });

async function serve(page: Page, snaps: Snaps): Promise<void> {
  await page.route("**/live/v1/*.json", (route) => {
    const feed = /\/live\/v1\/([a-z]+)\.json$/.exec(new URL(route.request().url()).pathname)?.[1] ?? "";
    const snap = snaps[feed];
    return snap === undefined ? route.fulfill({ status: 404 }) : route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(snap) });
  });
}
async function open(page: Page, snaps: Snaps = rookSnaps(), now = NOW): Promise<void> {
  await page.clock.setFixedTime(now);
  await serve(page, snaps);
  await page.goto(PATH, { waitUntil: "networkidle" });
}
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (msg) => {
    const text = msg.text();
    if (text.startsWith("Failed to load resource") || text.startsWith("net::ERR_ABORTED")) return;
    if (text === "Error with Permissions-Policy header: Unrecognized feature: 'interest-cohort'.") return;
    errors.push(`console.${msg.type()}: ${text}`);
  });
  return errors;
}
const states = (page: Page) => page.locator("#agent-page [data-state]").evaluateAll((els) => els.map((e) => `${e.tagName.toLowerCase()}:${e.getAttribute("data-state")}`));

test("the shell: the masthead, Rook's own words, every reading not reported, the fold", async ({ page }) => {
  const errors = watchErrors(page);
  // the house is down: every feed 404s
  await open(page, {});
  await expect(page.locator("h1")).toHaveText("Rook");
  await expect(page.locator(".mast-voice .said")).toHaveText("A node that comes back on its own. Every reboot that needs a hand is a defect.");
  await expect(page.locator(".mast-voice .label")).toHaveText("◆ ROOK");
  await expect(page.locator("#ap-hero figure.inst")).toHaveAttribute("data-state", "missing");
  for (const id of ["ap-a", "ap-b", "ap-foot"]) expect(await page.locator(`#${id} [data-part]`).evaluateAll((els) => els.map((e) => e.getAttribute("data-state")))).not.toContain("ok");
  await expect(page.locator("#ap-asof")).toHaveText("No reading yet.");
  const fold = page.locator("details.notlive");
  await expect(fold.locator("summary")).toHaveText("What is not live yet");
  await fold.locator("summary").click();
  await expect(fold).toContainText("Reboots that needed a hand");
  await expect(fold).toContainText("Change records still open");
  expect(await fold.textContent()).not.toMatch(/needs-yes|needs-collector|collector/i);
  expect(errors).toEqual([]);
});

test("the fixtures fill every block, with one source-and-time line", async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  expect(await states(page)).not.toContain("figure:missing");
  await expect(page.locator("#ap-hero")).toContainText("7");
  await expect(page.locator("#ap-hero")).toContainText("of 8");
  await expect(page.locator("#ap-hero")).toContainText("synced");
  await expect(page.locator("#ap-asof .asof")).toHaveCount(1);
  await expect(page.locator("#ap-asof")).toContainText("As of ");
  await expect(page.locator("#ap-asof")).toContainText("Prometheus");
  // no block stamps its own source and time
  await expect(page.locator(".part .src, .part .stamp, .reading")).toHaveCount(0);
  expect(errors).toEqual([]);
});

const LATER = new Date("2026-12-21T16:35:00Z");

test("a stale feed fades, says so, and the line gives the age", async ({ page }) => {
  await open(page, rookSnaps(NOW), LATER);
  await expect(page.locator("#ap-hero figure.inst")).toHaveAttribute("data-state", "stale");
  await expect(page.locator("#ap-hero .flag.stale").first()).toHaveText("stale"); // the dial, and the alerts scale beside it
  await expect(page.locator("#ap-asof")).toContainText("ago");
  expect(await states(page)).not.toContain("figure:ok");
});

test("a feed that is missing leaves only its own blocks not reported, never a zero", async ({ page }) => {
  const snaps = rookSnaps();
  delete snaps["incidents"];
  delete snaps["activity"];
  await open(page, snaps);
  await expect(page.locator("#ap-hero figure.inst")).toHaveAttribute("data-state", "ok");
  await expect(page.locator(".p-log")).toHaveAttribute("data-state", "missing");
  await expect(page.locator(".p-manifest")).toHaveAttribute("data-state", "missing");
  await expect(page.locator(".p-manifest")).not.toContainText(/\b0\b/);
  await expect(page.locator(".p-almanac")).toHaveAttribute("data-state", "ok");
  await expect(page.locator("#ap-asof")).not.toContainText("incident log");
});

test("hostile feed values never draw", async ({ page }) => {
  const errors = watchErrors(page);
  const snaps = rookSnaps();
  const sys = snaps["systems"] as { lights: Record<string, unknown>[] };
  sys.lights[0] = { ...sys.lights[0], value: "<img src=x onerror=alert(1)>", of: 8e9 };
  sys.lights[1] = { ...sys.lights[1], value: -3 };
  sys.lights[2] = { ...sys.lights[2], value: "<b>synced</b>", source: "<script>x</script>" };
  await open(page, snaps);
  await expect(page.locator("#ap-hero figure.inst")).toHaveAttribute("data-state", "missing");
  await expect(page.locator(".p-scale")).toHaveAttribute("data-state", "missing");
  await expect(page.locator("#ap-hero .p-hoist .wd")).toHaveText("not reported");
  await expect(page.locator("#agent-page img[src='x'], #agent-page script")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("only Rook has a page yet: the others are a 404", async ({ page }) => {
  for (const handle of ["postern", "akmon", "nobody"]) {
    const res = await page.goto(`/agents/${handle}/`);
    expect(res?.status()).toBe(404);
  }
});

test("reduced motion changes nothing: nothing moves", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  const moving = await page.locator("#agent-page *").evaluateAll((els) =>
    els.filter((e) => { const c = getComputedStyle(e); return (c.animationName !== "none" && parseFloat(c.animationDuration) > 0) || parseFloat(c.transitionDuration) > 0; }).length);
  expect(moving).toBe(0);
  await expect(page.locator("#ap-hero figure.inst")).toHaveAttribute("data-state", "ok");
});

test("forced colors: the page still reads and every part is visible", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await open(page);
  for (const sel of ["h1", "#ap-hero .figure", ".p-log h2", ".p-almanac table", ".p-manifest dl", ".asof"]) await expect(page.locator(sel).first()).toBeVisible();
  const box = await page.locator(".book").boundingBox();
  expect(box?.height).toBeGreaterThan(200);
});

test("no sideways scroll on a phone, light or dark", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await open(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test("no accessibility violations, with the readings and without", async ({ page }) => {
  for (const snaps of [rookSnaps(), {}]) {
    await open(page, snaps);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  }
});

test("stray words: the page says only what its data says", async ({ page }) => {
  await open(page, {});
  const text = await page.locator("#agent-page").innerText();
  expect(text).not.toMatch(/needs-yes|needs-collector|\bmock\b|made up|sample/i);
});
