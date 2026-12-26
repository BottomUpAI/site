import { expect, test, type Page } from "@playwright/test";
import { FIXTURE_NOW, serveLive, snapshots } from "./live-fixtures";

// Home's painted stage (HomeStage.astro, scripts/stage.ts, scripts/scene.ts): its box on every phone, its only control, its stillness
// (paused, or reduced motion), the kraken that rises for a FRESH open incident and for nothing else, what is and is not asked of the
// network, and the plaques' words. The sea moves only by script, so time is the page's clock (page.clock), not the wall's.
test.skip(process.env["LOOK"] !== "chart", "the stage is the chart look's");

const BEAST = /(head-open|grip-|coil-|sailor-held|eyes-pair|arm-curl|arm3-|churn-head)[^/]*\.webp/;

/** Opens home with the page's clock installed at the fixtures' hour (it moves only when the test moves it). */
async function open(page: Page, o: { incident?: "none" | "open" | "stale" | "missing"; width?: number; height?: number } = {}): Promise<void> {
  await page.clock.install({ time: FIXTURE_NOW });
  await serveLive(page, FIXTURE_NOW);
  // the shared fixture says one incident is open and fresh: a test of a quiet sea says none is
  const mode = o.incident ?? "none";
  {
    const snap = { ...(snapshots(FIXTURE_NOW)["incidents"] as Record<string, unknown>) };
    snap["open"] = mode === "none" ? 0 : 1;
    snap["at"] = (mode === "stale" ? new Date(FIXTURE_NOW.getTime() - 2 * 86_400_000) : new Date(FIXTURE_NOW.getTime() - 5 * 60_000)).toISOString();
    await page.route("**/live/v1/incidents.json", (route) => (mode === "missing" ? route.fulfill({ status: 404 }) : route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(snap) })));
  }
  if (o.width) await page.setViewportSize({ width: o.width, height: o.height ?? 900 });
  await page.goto("/", { waitUntil: "load" });
  await page.locator("#p-inc.on").waitFor({ state: "attached" });
}
/** Lets the page's clock run, in frames, so every animation frame in the span is drawn. */
const run = (page: Page, ms: number) => page.clock.runFor(ms);
const rows = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".row")].map((r) => r.style.transform));
const beastP = (page: Page) => page.locator("#stage").getAttribute("data-p");
/** data-p at each step of the page's clock over `ms`. */
async function watchP(page: Page, ms: number, step = 250): Promise<string[]> {
  const seen: string[] = [];
  for (let t = 0; t < ms; t += step) {
    await run(page, step);
    seen.push((await beastP(page)) ?? "none");
  }
  return seen;
}
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (msg) => {
    const text = msg.text();
    if (text.startsWith("Failed to load resource") || text.startsWith("net::ERR_ABORTED")) return;
    errors.push(`console.${msg.type()}: ${text}`);
  });
  return errors;
}

for (const width of [320, 390, 820, 1180, 1440]) {
  test(`no horizontal scroll at ${width}`, async ({ page }) => {
    await open(page, { width, height: 800 });
    await run(page, 500);
    const wide = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, body: document.body.scrollWidth, win: innerWidth }));
    expect(wide.doc).toBeLessThanOrEqual(wide.win);
    expect(wide.body).toBeLessThanOrEqual(wide.win);
  });
}

test("the sign (and the lead hanging under it) and the ship's sails do not overlap at 320x568, however she rolls", async ({ page }) => {
  await open(page, { width: 320, height: 568 });
  for (let i = 0; i < 6; i++) {
    const r = await page.evaluate(() => {
      const t = document.querySelector(".sign > img")!.getBoundingClientRect(); // the picture's box: its foot is the lead's
      const s = document.querySelector("#b-ship img")!.getBoundingClientRect(); // the picture's box: its top is the top of the rigging
      return { titleBottom: t.bottom, shipTop: s.top, titleLeft: t.left, titleRight: t.right, shipLeft: s.left, shipRight: s.right };
    });
    expect(r.shipTop, `at ${i}s`).toBeGreaterThanOrEqual(r.titleBottom);
    await run(page, 1000);
  }
});

test("the footlights and the valance stand in the frame, and the sign is on the stage", async ({ page }) => {
  await open(page, { width: 390, height: 844 });
  const foot = page.locator("#stage .tiles.f");
  await expect(foot).toBeAttached();
  const f = await foot.locator("img").first().boundingBox();
  expect(f!.height).toBeGreaterThan(10);
  const stage = (await page.locator("#stage").boundingBox())!;
  expect(f!.y + f!.height).toBeLessThanOrEqual(stage.y + stage.height + 1);
  expect(f!.y + f!.height).toBeGreaterThan(stage.y + stage.height - 4); // standing on the bottom edge
  const v = await page.locator("#stage .tiles.v img").first().boundingBox();
  expect(v!.height).toBeGreaterThan(10);
  expect(v!.y).toBeLessThan(stage.y + 4);
  await expect(page.locator("h1#name")).toHaveText("Bottom-Up Labs"); // the words are real (read, not painted: the picture is the sign)
  await expect(page.locator(".sign > img")).toBeVisible();
  const sign = (await page.locator(".sign > img").boundingBox())!;
  expect(sign.y).toBeGreaterThan(stage.y);
  expect(sign.y + sign.height).toBeLessThan(stage.y + stage.height / 2); // in the first screen, in the upper half
});

test("no crank, no sound, no controls: one button inside the stage, the pause, named and big enough to hit", async ({ page }) => {
  await open(page, { width: 390, height: 844 });
  await expect(page.locator("#stage button")).toHaveCount(1);
  await expect(page.locator("#stage button")).toHaveAttribute("id", "pause");
  await expect(page.locator("#stage a, #stage input, #stage select, #stage textarea, #stage [role=button], #stage [tabindex]")).toHaveCount(0);
  await expect(page.locator("audio, video")).toHaveCount(0);
  const pause = page.getByRole("button", { name: "Pause the stage" });
  await expect(pause).toHaveCount(1);
  await expect(pause).toHaveAttribute("aria-pressed", "false");
  expect((await pause.textContent())!.trim()).toBe("");
  const box = (await pause.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(24);
  expect(box.height).toBeGreaterThanOrEqual(24);
});

test("pause: the sea stops, the mark is pressed, it is remembered after a reload, and a second press sets it going", async ({ page }) => {
  await open(page, { width: 390, height: 844 });
  await run(page, 600);
  const pause = page.locator("#pause");
  // it moves before it is paused (so the test below means something)
  const a0 = await rows(page);
  await run(page, 1500);
  expect(await rows(page)).not.toEqual(a0);
  await pause.click();
  await expect(pause).toHaveAttribute("aria-pressed", "true");
  await run(page, 200);
  const held = await rows(page);
  await run(page, 1500);
  expect(await rows(page)).toEqual(held);
  expect(await page.evaluate(() => localStorage.getItem("stage-paused"))).toBe("1");
  await page.reload({ waitUntil: "load" });
  await expect(page.locator("#pause")).toHaveAttribute("aria-pressed", "true");
  await run(page, 300);
  const after = await rows(page);
  await run(page, 1500);
  expect(await rows(page)).toEqual(after);
  await page.locator("#pause").click();
  await expect(page.locator("#pause")).toHaveAttribute("aria-pressed", "false");
  expect(await page.evaluate(() => localStorage.getItem("stage-paused"))).toBe("0");
  const b0 = await rows(page);
  await run(page, 1500);
  expect(await rows(page)).not.toEqual(b0);
});

test("the sea is redrawn at most about thirty times a second, not on every frame, and still moves", async ({ page }) => {
  await open(page, { width: 390, height: 844 });
  await run(page, 600);
  await page.evaluate(() => {
    const w = window as unknown as { __draws: number };
    w.__draws = 0;
    // one callback per frame that wrote any row's transform
    new MutationObserver(() => w.__draws++).observe(document.getElementById("stage")!, { attributes: true, attributeFilter: ["style"], subtree: true });
  });
  const a0 = await rows(page);
  await run(page, 2000);
  const draws = await page.evaluate(() => (window as unknown as { __draws: number }).__draws);
  expect(await rows(page)).not.toEqual(a0);
  expect(draws).toBeGreaterThan(30); // 15 a second at the least: it is not stuck
  expect(draws).toBeLessThanOrEqual(70); // 62 at 30 a second; 125 when every frame (here every 16 ms) is drawn
});

test("reduced motion: nothing moves, and the lamps' glow has no animation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, { width: 390, height: 844 });
  await run(page, 600);
  const a = await rows(page);
  const clouds = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".cloud, #b-ship, .gull")].map((e) => e.style.transform + e.hidden));
  const c = await clouds();
  await run(page, 1500);
  expect(await rows(page)).toEqual(a);
  expect(await clouds()).toEqual(c);
  expect(await page.locator("#stage").evaluate((e) => e.classList.contains("still"))).toBe(true);
  expect(await page.locator(".glow i").first().evaluate((e) => getComputedStyle(e).animationName)).toBe("none");
  expect(await page.locator("#sun").evaluate((e) => getComputedStyle(e).transitionDuration)).toBe("0s");
});

test("with no incident the kraken is down, at every moment of four seconds", async ({ page }) => {
  await open(page, { width: 390, height: 844 });
  const seen = await watchP(page, 4000);
  expect(new Set(seen)).toEqual(new Set(["0.00"]));
  await expect(page.locator("#p-inc")).toContainText("No incident");
});

test("an open incident from a fresh reading raises him within nine seconds, and the plaque says so", async ({ page }) => {
  await open(page, { incident: "open", width: 390, height: 844 });
  await expect(page.locator("#p-inc")).toContainText("1 incident open");
  await expect(page.locator("#p-inc")).toHaveClass(/hot/);
  let top = 0;
  for (let t = 0; t < 9000 && top <= 0.9; t += 250) {
    await run(page, 250);
    top = Math.max(top, Number(await beastP(page)));
  }
  expect(top).toBeGreaterThan(0.9);
});

test("a reading that goes old while he is up and the stage is off screen: he is under when it comes back, and the plaque says so", async ({ page }) => {
  await open(page, { incident: "open", width: 390, height: 844 });
  let top = 0;
  for (let t = 0; t < 9000 && top <= 0.9; t += 250) {
    await run(page, 250);
    top = Math.max(top, Number(await beastP(page)));
  }
  expect(top).toBeGreaterThan(0.9);
  // the stage leaves the window: nothing draws, so nothing could notice the reading ageing but its own clock
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.locator("#stage")).toHaveClass(/\brest\b/);
  // the feeds are judged again every five minutes, and an hour on this one is old
  await run(page, 70 * 60_000);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator("#p-inc")).toContainText("is old");
  await expect(page.locator("#p-inc")).not.toHaveClass(/hot/);
  expect(await beastP(page)).toBe("0.00");
  expect(new Set(await watchP(page, 3000))).toEqual(new Set(["0.00"]));
});

test("an open incident in a reading from two days ago does not raise him; the plaque says the reading is old", async ({ page }) => {
  await open(page, { incident: "stale", width: 390, height: 844 });
  await expect(page.locator("#p-inc")).toContainText("Incident reading");
  await expect(page.locator("#p-inc")).toContainText("is old");
  await expect(page.locator("#p-inc")).not.toHaveClass(/hot/);
  await expect(page.locator("#p-inc")).not.toContainText("1 incident");
  expect(new Set(await watchP(page, 4000))).toEqual(new Set(["0.00"]));
});

test("an incident feed that does not arrive does not raise him; the plaque says it is not reported", async ({ page }) => {
  await open(page, { incident: "missing", width: 390, height: 844 });
  await expect(page.locator("#p-inc")).toContainText("Incident reading");
  await expect(page.locator("#p-inc")).toContainText("not reported");
  await expect(page.locator("#p-inc")).not.toHaveClass(/hot/);
  expect(new Set(await watchP(page, 4000))).toEqual(new Set(["0.00"]));
});

test("an open incident and reduced motion: one still composed pose, no motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, { incident: "open", width: 390, height: 844 });
  await expect(page.locator("#p-inc")).toContainText("1 incident open");
  await expect.poll(async () => { await run(page, 250); return Number(await beastP(page)); }).toBeGreaterThan(0.5);
  await run(page, 500);
  const still = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".p, .row")].map((e) => e.style.transform));
  await run(page, 1500);
  expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".p, .row")].map((e) => e.style.transform))).toEqual(still);
});

test("the beast's pictures are not requested before the page has loaded and an incident is read, and then they are", async ({ page }) => {
  const asked: string[] = [];
  const early: string[] = []; // asked for before the page's `load`
  let loaded = false;
  page.on("load", () => (loaded = true));
  page.on("request", (r) => {
    if (!/\.webp(\?|$)/.test(r.url())) return;
    const u = new URL(r.url()).pathname;
    asked.push(u);
    if (!loaded && BEAST.test(u)) early.push(u);
  });
  await open(page, { incident: "open", width: 390, height: 844 });
  await expect.poll(async () => { await run(page, 500); return asked.some((u) => /head-open/.test(u)); }, { timeout: 15_000 }).toBe(true);
  for (const name of ["grip-", "coil-", "sailor-held", "eyes-pair"]) expect(asked.some((u) => u.includes(name)), name).toBe(true);
  expect(early, "requested before load").toEqual([]);
});

test("with no incident none of his pictures is ever requested", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (r) => { if (/\.webp(\?|$)/.test(r.url())) asked.push(new URL(r.url()).pathname); });
  await open(page, { width: 390, height: 844 });
  await run(page, 6000);
  expect(asked.filter((u) => /head-open|grip-|coil-|sailor-held|eyes-pair/.test(u))).toEqual([]);
});

test("the first screen on a phone at 3x weighs under 560 KB of pictures (500 before the painted sign: its small tier is 66.8 KB)", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const sizes: { url: string; bytes: number }[] = [];
  const pending: Promise<void>[] = [];
  page.on("response", (r) => {
    if (/\.webp(\?|$)/.test(r.url())) pending.push(r.body().then((b) => void sizes.push({ url: new URL(r.url()).pathname, bytes: b.length })).catch(() => undefined));
  });
  await open(page, { width: 390, height: 844 });
  await run(page, 1000);
  await Promise.all(pending);
  const total = sizes.reduce((n, s) => n + s.bytes, 0);
  expect(sizes.length).toBeGreaterThan(5);
  expect(total, sizes.map((s) => `${s.url} ${s.bytes}`).join("\n")).toBeLessThan(560 * 1024);
  await ctx.close();
});

test("every request is to the page's own origin, and there are no console errors", async ({ page }) => {
  const errors = watchErrors(page);
  const foreign: string[] = [];
  const base = new URL(page.context().browser() ? "http://localhost" : "http://localhost").hostname;
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.protocol === "data:" || u.protocol === "blob:") return;
    if (u.origin !== new URL(page.url() === "about:blank" ? `http://${base}` : page.url()).origin && !u.href.startsWith(String(test.info().project.use.baseURL))) foreign.push(r.url());
  });
  await open(page, { incident: "open", width: 390, height: 844 });
  await run(page, 6000);
  expect(foreign).toEqual([]);
  expect(errors).toEqual([]);
});

test("the plaques and the wake read like a harbour board: the words come from the clock and the feeds, and no caption explains them", async ({ page }) => {
  await open(page, { width: 390, height: 844 });
  await expect(page.locator("#scene-clock")).toHaveText("09:10 ET");
  await expect(page.locator("#scene-watch")).toHaveText("Forenoon watch");
  await expect(page.locator("#p-work")).toContainText("at work");
  await expect(page.locator(".wake-tag")).toHaveText("The wake");
  await expect(page.locator("#wake-read")).toHaveText(/^Now \d+ at work\.$/);
  const all = (await page.locator("#scene").innerText()).replace(/\s+/g, " ");
  for (const gone of ["Under way", "squall", "windward", "last 24 hours", "One bubble", "Press the water", "needs JavaScript"]) expect(all, gone).not.toContain(gone);
  await expect(page.locator("#moon-name")).toHaveClass(/vh/);
});

test("with no feed the brass window folds to its one line", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route("**/live/**", (r) => r.fulfill({ status: 404, body: "" }));
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.locator("#wake-read")).toHaveText("The wake is not reported.");
  await expect(page.locator(".wake-window")).toBeHidden();
  expect((await page.locator("#scene-wake").boundingBox())!.height).toBeLessThan(80);
  await expect(page.locator("#p-work")).toContainText("not reported");
  // the council band's lone "not reported" is a quiet mono word, not a sentence in the display face
  await expect(page.locator("#council-line")).toHaveText("not reported");
  expect(await page.locator("#council-line").evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeLessThanOrEqual(12);
});

test("without script: the site's name is on the stage as the page's one h1 (the sign is its picture), and the empty plaques and the wake are not shown", async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto("/");
  await expect(page.locator("h1#name")).toHaveText("Bottom-Up Labs");
  await expect(page.locator(".sign > img")).toBeVisible();
  await expect(page.locator("#plaques")).toBeHidden();
  await expect(page.locator("#scene-wake")).toBeHidden();
  await ctx.close();
});

test("on a wide screen the builds band's word and its maker's label do not print over each other", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const word = (await page.locator('.band[data-band="builds"] > .band-word').boundingBox())!;
  const label = (await page.locator('.band[data-band="builds"] .rail .label').first().boundingBox())!;
  expect(label.y).toBeGreaterThanOrEqual(word.y + word.height);
});

// The glow of the lamps and the sun take no clicks: the menu's links stay clickable under the stage's frame.
test("the stage takes no clicks but its one button", async ({ page }) => {
  await open(page, { width: 390, height: 844 });
  for (const sel of [".glow", ".lf", ".frame", ".set", ".flash"]) expect(await page.locator(sel).first().evaluate((e) => getComputedStyle(e).pointerEvents), sel).toBe("none");
});
