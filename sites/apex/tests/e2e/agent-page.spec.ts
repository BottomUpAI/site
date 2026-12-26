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

/** The hero's "not reported": the plate with its one word, and the hatch, each still painted (computed fill / stroke not none). */
async function expectNotReportedDrawn(page: Page, hatched = true): Promise<void> {
  await expect(page.locator("#ap-hero figure.inst")).toHaveAttribute("data-state", "missing");
  await expect(page.locator("#ap-hero text.onplate")).toHaveText("not reported");
  expect(await page.locator("#ap-hero rect.plate:has(+ text.onplate)").evaluate((e) => getComputedStyle(e).fill)).not.toBe("none");
  if (!hatched) return; // Rook's dial says it on the plate alone
  const hatch = page.locator("#ap-hero .hatched").first();
  await expect(hatch).toHaveCount(1);
  expect(await hatch.evaluate((e) => getComputedStyle(e).stroke + " " + getComputedStyle(e).fill)).not.toBe("none none");
  expect(await hatch.evaluate((e) => getComputedStyle(e).display)).not.toBe("none");
}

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
  const fold = page.locator(".notlive");
  await expect(fold.locator("h2")).toHaveText("What is not live yet");
  await expect(fold.locator("li").first()).toBeVisible(); // plain text, open: nothing to click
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

test("not reported with its reading column still full (the hoist, the scale), Rook's dial keeps its visible name beside it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, {});
  await expect(page.locator("#ap-hero")).toHaveAttribute("data-drawn", "");
  await expect(page.locator("#ap-hero figure.inst")).toHaveAttribute("data-state", "missing");
  await expect(page.locator("#ap-hero .stage-read .name")).toBeVisible();
  await expect(page.locator("#ap-hero .stage-read .name")).toHaveText("Nodes ready");
  const [obj, read] = await Promise.all([page.locator("#ap-hero .stage-object").boundingBox(), page.locator("#ap-hero .stage-read").boundingBox()]);
  expect(read!.x).toBeGreaterThanOrEqual(obj!.x + obj!.width);
});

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

test("an agent that is not live has no page: a 404", async ({ page }) => {
  for (const handle of ["house", "nobody", "ROOK"]) {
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
  expect(box?.height).toBeGreaterThan(200);  // with no feeds, the hero's "not reported" plate and hatch are still drawn (not left to a background that forced colors drops)
  await page.unrouteAll();
  await open(page, {});
  await expectNotReportedDrawn(page, false);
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

// ---- Postern and Akmon: the three counts arrive in activity.counts (fixture values, labelled as such) ----
const withCounts = (counts: unknown | undefined): Snaps => {
  const s = rookSnaps();
  const activity = structuredClone(s["activity"]) as Record<string, any>;
  activity["now"].roles["the Small Council"] = 2;
  if (counts !== undefined) {
    // every count is given or named in `missing`, once (the contract's rule 23)
    const given = counts as Record<string, unknown>;
    const missing = ["waiting", "builds", "questions"].filter((n) => !(n in given));
    activity["counts"] = { at: activity["at"], ...given, ...(missing.length ? { missing } : {}) };
  }
  return { ...s, activity };
};
const FIXTURE_COUNTS = { waiting: 2, builds: { used: 3, limit: 5 }, questions: 1 };

test("print: the hero's picture loses its drop shadow, and the page is black on white", async ({ page }) => {
  for (const path of ["/agents/rook/", "/agents/postern/", "/agents/akmon/"]) {
    await page.emulateMedia({ media: "screen" });
    await page.unrouteAll();
    await page.clock.setFixedTime(NOW);
    await serve(page, withCounts(FIXTURE_COUNTS));
    await page.goto(path, { waitUntil: "networkidle" });
    const svg = page.locator("#ap-hero .stage-object > svg");
    await expect(svg, path).toHaveCount(1);
    const filter = () => svg.evaluate((e) => getComputedStyle(e).filter);
    // on screen the shadow is there, so the print check below says something
    expect(await filter(), `${path} screen`).toContain("drop-shadow");
    await page.emulateMedia({ media: "print" });
    expect(await filter(), `${path} print`).toBe("none");
    expect(await page.locator(".agentpage").evaluate((e) => getComputedStyle(e).color), path).toBe("rgb(0, 0, 0)");
  }
});

test("a long office line in the crumb wraps on a 320 px phone, never sideways", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.clock.setFixedTime(NOW);
  await serve(page, withCounts(undefined));
  await page.goto("/agents/akmon/", { waitUntil: "networkidle" });
  const office = page.locator(".masthead .crumb span + span");
  await expect(office).toHaveCount(1);
  // the longest office line on the stack's pages (Isobath's, later): set here so this page can test the layout
  await office.evaluate((e) => { e.textContent = "the Workshop, shared with Akmon"; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const box = await office.boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(320);
  expect(box!.height).toBeGreaterThan(20); // it took a second line
  const first = await page.locator(".masthead .crumb span").first().boundingBox();
  expect(first!.height).toBeLessThan(20); // "agents / akmon" stays one line
});

// the largest values the contract allows (fixture values): six digits must not push a 320 px phone sideways
const withHuge = (): Snaps => {
  const s = withCounts({ waiting: 100000, builds: { used: 100000, limit: 100000 }, questions: 100000 });
  const q = (s["activity"] as Record<string, any>)["queue"];
  for (const office of ["the Goldentooth Works", "the Small Council"]) q.offices[office] = { open: 100000, held: 100000, finished: 100000 };
  return s;
};
const HUGE_PAGES = ["/agents/rook/", "/agents/postern/", "/agents/akmon/"];
test("a 320 px phone with six-digit readings has no sideways scroll, light and dark", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const path of HUGE_PAGES) {
      await page.unrouteAll();
      await page.clock.setFixedTime(NOW);
      await serve(page, withHuge());
      await page.goto(path, { waitUntil: "networkidle" });
      if (path === "/agents/postern/") await expect(page.locator("#ap-hero .figure")).toContainText("100000");
      if (path === "/agents/akmon/") await expect(page.locator("#ap-hero .figure .of")).toHaveText("of 100000");
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${path} ${scheme}`).toBeLessThanOrEqual(320);
    }
  }
});

test.describe("postern", () => {
  test("without counts: the dial is not reported, the rest is drawn, the fold says the number is waiting", async ({ page }) => {
    const errors = watchErrors(page);
    await page.clock.setFixedTime(NOW);
    await serve(page, withCounts(undefined));
    await page.goto("/agents/postern/", { waitUntil: "networkidle" });
    await expect(page.locator("h1")).toHaveText("Postern");
    await expect(page.locator(".mast-voice .said")).toHaveText("Handing work over with instructions good enough that nobody has to guess.");
    await expect(page.locator("#ap-hero figure.inst")).toHaveAttribute("data-state", "missing");
    await expect(page.locator("#ap-hero")).not.toContainText(/\b0\b/);
    await expect(page.locator(".p-bill")).toHaveAttribute("data-state", "ok");
    await expect(page.locator(".p-almanac")).toHaveAttribute("data-state", "ok");
    await expect(page.locator(".p-manifest")).toHaveAttribute("data-state", "ok");
    await expect(page.locator("#ap-asof .asof")).toHaveCount(1);
    const fold = page.locator(".notlive");
    await expect(fold).toContainText("Waiting on him. Not reported yet: this number is waiting for the live feed.");
    await expect(fold).toContainText("Runs handed over a day");
    expect(errors).toEqual([]);
  });
  // The static shell ships every hero as "missing": it keeps its two columns, so a page whose feed answers does not jump on load. Only once
  // the feeds have settled (agent-page.ts marks #ap-hero drawn) and the dial is still not reported does it stand alone, centred, its name over it.
  test("not reported, the hero is the door alone, centred, once the feed has said nothing; never on the static first paint", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.clock.setFixedTime(NOW);
    await serve(page, withCounts(undefined));
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await page.route("**/live/v1/*.json", async (route) => { await gate; await route.fallback(); });
    await page.goto("/agents/postern/", { waitUntil: "load" });
    const hero = page.locator("#ap-hero");
    const boxes = async () => {
      const [fig, obj, name] = await Promise.all([hero.locator("figure.inst"), hero.locator(".stage-object"), hero.locator(".stage-read .name")].map((l) => l.boundingBox()));
      return { fig: fig!, obj: obj!, name: name! };
    };
    // the static first paint: two columns, the name beside the dial
    await expect(hero.locator("figure.inst")).toHaveAttribute("data-state", "missing");
    expect(await hero.getAttribute("data-drawn")).toBeNull();
    await expect(hero.locator(".stage-read .name")).toBeVisible();
    let b = await boxes();
    expect(b.name.x).toBeGreaterThanOrEqual(b.obj.x + b.obj.width);
    // the feeds settle with nothing for the dial: now it stands alone, centred, and keeps its visible name, over it
    release();
    await expect(hero).toHaveAttribute("data-drawn", "");
    await expect(hero.locator(".stage-read .name")).toBeVisible();
    await expect(hero.locator(".stage-read .name")).toHaveText("Waiting on him");
    b = await boxes();
    expect(Math.abs(b.obj.x + b.obj.width / 2 - (b.fig.x + b.fig.width / 2))).toBeLessThan(4);
    expect(Math.abs(b.name.x + b.name.width / 2 - (b.fig.x + b.fig.width / 2))).toBeLessThan(4);
    expect(b.name.y + b.name.height).toBeLessThanOrEqual(b.obj.y);
  });
  test("with live counts the hero keeps its two columns from the first paint to the drawn page", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.clock.setFixedTime(NOW);
    await serve(page, withCounts(FIXTURE_COUNTS));
    await page.goto("/agents/postern/", { waitUntil: "networkidle" });
    await expect(page.locator("#ap-hero")).toHaveAttribute("data-drawn", "");
    const [obj, name] = await Promise.all([page.locator("#ap-hero .stage-object").boundingBox(), page.locator("#ap-hero .stage-read .name").boundingBox()]);
    expect(name!.x).toBeGreaterThanOrEqual(obj!.x + obj!.width);
  });
  test("with counts: the dial says 2, and the fold no longer lists it", async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    await serve(page, withCounts(FIXTURE_COUNTS));
    await page.goto("/agents/postern/", { waitUntil: "networkidle" });
    await expect(page.locator("#ap-hero figure.inst")).toHaveAttribute("data-state", "ok");
    await expect(page.locator("#ap-hero .figure")).toHaveText("2");
    await expect(page.locator(".notlive")).not.toContainText("waiting for the live feed");
    await expect(page.locator(".notlive")).toContainText("Runs handed over a day");
  });
  test("a stale or hostile counts block is not reported, never 0", async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    const old = withCounts(FIXTURE_COUNTS);
    (old["activity"] as any).counts.at = "2026-12-01T00:00:00Z";
    for (const s of [old, withCounts({ waiting: -1 }), withCounts({ waiting: "<img src=x onerror=alert(1)>" }), withCounts({ waiting: 1.5 })]) {
      await page.unrouteAll();
      await serve(page, s);
      await page.goto("/agents/postern/", { waitUntil: "networkidle" });
      await expect(page.locator("#ap-hero figure.inst")).toHaveAttribute("data-state", "missing");
      await expect(page.locator("#agent-page img[src='x']")).toHaveCount(0);
    }
  });
  test("a 390 px phone has no sideways scroll, light and dark, with and without counts", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      for (const counts of [undefined, FIXTURE_COUNTS]) {
        await page.unrouteAll();
        await page.clock.setFixedTime(NOW);
        await serve(page, withCounts(counts));
        await page.goto("/agents/postern/", { waitUntil: "networkidle" });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      }
    }
  });
  test("axe: no violations, with counts and without", async ({ page }) => {
    for (const counts of [undefined, FIXTURE_COUNTS]) {
      await page.unrouteAll();
      await page.clock.setFixedTime(NOW);
      await serve(page, withCounts(counts));
      await page.goto("/agents/postern/", { waitUntil: "networkidle" });
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    }
  });
});

test.describe("akmon", () => {
  test("no words of its own; the gauge is not reported until the counts arrive; the fold lists its asks", async ({ page }) => {
    const errors = watchErrors(page);
    await page.clock.setFixedTime(NOW);
    await serve(page, withCounts(undefined));
    await page.goto("/agents/akmon/", { waitUntil: "networkidle" });
    await expect(page.locator("h1")).toHaveText("Akmon");
    await expect(page.locator(".mast-voice, .said-by")).toHaveCount(0);
    await expect(page.locator("#ap-hero figure.inst")).toHaveAttribute("data-state", "missing");
    await expect(page.locator(".book")).toBeHidden();
    await expect(page.locator("#ap-asof")).toHaveText("No reading yet.");
    const fold = page.locator(".notlive");
    await expect(fold).toContainText("Builds used today. Not reported yet: this number is waiting for the live feed.");
    await expect(fold).toContainText("Minutes to build");
    expect(errors).toEqual([]);
  });
  test("with counts: 3 of 5; used above the limit is drawn as given", async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    await serve(page, withCounts(FIXTURE_COUNTS));
    await page.goto("/agents/akmon/", { waitUntil: "networkidle" });
    await expect(page.locator("#ap-hero .figure")).toContainText("3");
    await expect(page.locator("#ap-hero .figure .of")).toHaveText("of 5");
    await expect(page.locator("#ap-asof")).toContainText("As of ");
    await expect(page.locator(".notlive")).not.toContainText("waiting for the live feed");
    await page.unrouteAll();
    await serve(page, withCounts({ builds: { used: 7, limit: 5 } }));
    await page.goto("/agents/akmon/", { waitUntil: "networkidle" });
    await expect(page.locator("#ap-hero .figure")).toContainText("7");
    await page.unrouteAll();
    await serve(page, withCounts({ builds: { used: 140, limit: 250 } }));
    await page.goto("/agents/akmon/", { waitUntil: "networkidle" });
    await expect(page.locator("#ap-hero .figure .of")).toHaveText("of 250");
    await expect(page.locator("#ap-hero figure.inst")).toHaveAttribute("data-state", "ok");
    await expect(page.locator(".notlive")).not.toContainText("Builds used today");
    await page.unrouteAll();
    await serve(page, withCounts({ builds: { used: 0, limit: 0 } }));
    await page.goto("/agents/akmon/", { waitUntil: "networkidle" });
    await expect(page.locator("#ap-hero figure.inst")).toHaveAttribute("data-state", "missing");
  });
  test("phone, forced colors, reduced motion and axe", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
    for (const counts of [undefined, FIXTURE_COUNTS]) {
      await page.unrouteAll();
      await page.clock.setFixedTime(NOW);
      await serve(page, withCounts(counts));
      await page.goto("/agents/akmon/", { waitUntil: "networkidle" });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await expect(page.locator("h1")).toBeVisible();
      await expect(page.locator("#ap-hero")).toBeVisible();
      if (counts === undefined) await expectNotReportedDrawn(page);
    }
    // axe in each state: the not-reported gauge and the drawn one
    await page.emulateMedia({ forcedColors: "none", reducedMotion: "no-preference" });
    for (const counts of [undefined, FIXTURE_COUNTS]) {
      await page.unrouteAll();
      await page.clock.setFixedTime(NOW);
      await serve(page, withCounts(counts));
      await page.goto("/agents/akmon/", { waitUntil: "networkidle" });
      await expect(page.locator("#ap-hero figure.inst")).toHaveAttribute("data-state", counts === undefined ? "missing" : "ok");
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), counts === undefined ? "missing" : "ok").toEqual([]);
    }
  });
});

// "Concordator" broke before its last letter on a phone; the longest names must stay on one line.
test("a long name stays whole at the head of its own page, at 320, 360 and 390", async ({ page }) => {
  for (const handle of ["concordator", "tickwright", "evenhand"]) {
    await page.goto(`/agents/${handle}/`);
    for (const width of [320, 360, 390]) {
      await page.setViewportSize({ width, height: 800 });
      const lines = await page.evaluate(() => {
        const range = document.createRange();
        range.selectNodeContents(document.querySelector(".agentpage h1")!);
        return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
      });
      expect(lines, `${handle} at ${width}px`).toBe(1);
    }
  }
});
