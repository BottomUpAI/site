import { expect, test, type Page } from "@playwright/test";
import { FIXTURE_NOW, serveLive } from "./live-fixtures";

// How home opens (src/scripts/opening.ts, stage.css "the opening", HomeStage.astro): the title card stands first (the valance, the footlights,
// the curtains, the sign), the set behind it is asked for after, and when it is in the lights come up. What these hold is the ORDER and the WEIGHT, in
// requests and bytes (never in seconds, which differ from one machine to the next): which pieces are asked for first, what the title card weighs
// before it can stand, what the first screen weighs before the lights, and that nothing moves while it opens. Each test says what it was made to catch.
test.skip(process.env["LOOK"] !== "chart", "the stage is the chart look's");
// the other specs are told to skip the opening (playwright.config.ts); these play it
test.use({ storageState: { cookies: [], origins: [] }, timezoneId: "Asia/Tokyo", viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });

const HOUSE = /\/(sign|valance|footlights|tab)-[sl]\.[\w-]+\.webp$/;
const SCRIPTS = /\/_astro\/(render|preload-helper|scene)\.[\w-]+\.js$/;
const HUNG = /\/(sun|moon|cloud\d|gull)-[sl]\.[\w-]+\.webp$/;
const AFTER_THE_SET = /\/(churn|grip|coil|head-open|sailor|arm-curl|eyes-pair|sky-dusk|sky-night)[\w-]*\.[\w-]+\.webp$/;
const PICTURE = /\/_astro\/[\w-]+\.[\w-]+\.webp$/;

async function prepare(page: Page): Promise<void> {
  await page.addInitScript(() => sessionStorage.removeItem("stage-opened")); // every load plays the whole opening, not the short one of a second visit
  await page.clock.setFixedTime(FIXTURE_NOW);
  await serveLive(page, FIXTURE_NOW);
}
/** The quiet day: no incident open (the usual one: the beast's pictures are not asked for at all). */
async function quiet(page: Page): Promise<void> {
  await page.route("**/live/v1/incidents.json", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ version: 1, feed: "incidents", at: new Date(FIXTURE_NOW.getTime() - 5 * 60_000).toISOString(), source: "incident log", open: 0, closed: 0, items: [] }) }),
  );
}
/** Every request in the order the browser made it, with the priority it started at (Chromium's own record). */
async function recordRequests(page: Page): Promise<{ url: string; prio: string; type: string }[]> {
  const asked: { url: string; prio: string; type: string }[] = [];
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  cdp.on("Network.requestWillBeSent", (e) => asked.push({ url: e.request.url.replace(/^https?:\/\/[^/]+/, ""), prio: e.request.initialPriority, type: e.type ?? "" }));
  return asked;
}
const lightsUp = (page: Page) => page.waitForFunction(() => document.getElementById("stage")?.classList.contains("up") === true);
/** The opening is over: the dark is gone, the sign is in. */
const opened = (page: Page) =>
  page.waitForFunction(() => {
    const q = (s: string) => getComputedStyle(document.querySelector(s)!);
    return document.getElementById("stage")!.classList.contains("up") && q(".lights").opacity === "0" && q(".sign").opacity === "1" && ["none", "0px"].includes(q(".sign").translate);
  });

test("the scripts and the title card's four pictures are asked for before any board of the set, and at high priority; what hangs, last", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "the order of asking is read from Chromium's own record");
  await prepare(page);
  await quiet(page);
  const asked = await recordRequests(page);
  await page.goto("/", { waitUntil: "load" });
  await opened(page);
  const at = (re: RegExp) => asked.findIndex((r) => re.test(r.url));
  const scripts = asked.filter((r) => SCRIPTS.test(r.url));
  const house = asked.filter((r) => HOUSE.test(r.url));
  expect(scripts.map((r) => /(render|preload-helper|scene)/.exec(r.url)![1]).sort(), "the page's three script chunks are each asked for once, up front").toEqual(["preload-helper", "render", "scene"]);
  expect(house.map((r) => /\/(\w+)-[sl]/.exec(r.url)![1]).sort(), "the title card is four pictures").toEqual(["footlights", "sign", "tab", "valance"]);
  const firstOfTheSet = asked.findIndex((r) => PICTURE.test(r.url) && !HOUSE.test(r.url));
  expect(firstOfTheSet).toBeGreaterThan(0);
  for (const r of [...scripts, ...house]) expect(asked.indexOf(r), `${r.url} comes before the first board of the set`).toBeLessThan(firstOfTheSet);
  for (const r of [...scripts, ...house]) expect(r.prio, `${r.url} is asked for at high priority`).toBe("High");
  for (const r of asked.filter((r) => HUNG.test(r.url))) expect(r.prio, `${r.url} hangs: asked for last`).toBe("Low");
  const boards = asked.filter((r) => PICTURE.test(r.url) && !HOUSE.test(r.url) && !HUNG.test(r.url));
  for (const r of boards) expect(r.prio, `${r.url}: a board of the set is not asked for at the title card's priority`).not.toBe("High");
  // the first board of the set is the sky, the back of the set: the set is asked for back to front
  expect(at(/\/sky-day-s/)).toBeLessThan(at(/\/coast-day-s/));
  expect(at(/\/coast-day-s/)).toBeLessThan(at(/\/ship-s/));
  // nothing twice: every picture is asked for once
  const urls = asked.filter((r) => PICTURE.test(r.url)).map((r) => r.url);
  expect(new Set(urls).size, "no picture is asked for twice").toBe(urls.length);
});

test("the title card weighs little, the first screen's pictures weigh what the budget says, and what comes after the set is asked for after the lights", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "bytes by Chromium's record");
  await prepare(page);
  const bytes: Record<string, number> = {};
  const order: string[] = [];
  page.on("request", (req) => PICTURE.test(req.url()) && order.push(new URL(req.url()).pathname));
  page.on("response", (res) => {
    if (!PICTURE.test(res.url())) return;
    const p = new URL(res.url()).pathname;
    void res.body().then((b) => (bytes[p] = b.length)).catch(() => undefined);
  });
  await page.goto("/", { waitUntil: "load" }); // the shared fixture's incident is open: the beast's pictures come, after the set
  await opened(page);
  await page.waitForLoadState("networkidle");
  const kb = (re: RegExp) => Object.entries(bytes).filter(([p]) => re.test(p)).reduce((s, [, n]) => s + n, 0) / 1024;
  const card = kb(HOUSE);
  expect(card, `the title card (the valance, the footlights, the curtain, the sign) weighs ${card.toFixed(1)} KB`).toBeLessThan(125);
  const first = kb(PICTURE) - kb(AFTER_THE_SET);
  expect(first, `the first screen's pictures weigh ${first.toFixed(1)} KB`).toBeLessThan(470);
  // the beast and the dusk and night backdrops come after the set: none is asked for before the boards that stand (the ones that hang come last of all, and may overlap them)
  const firstAfter = order.findIndex((p) => AFTER_THE_SET.test(p));
  expect(firstAfter, "the incident is open in this fixture: the beast comes").toBeGreaterThan(-1);
  for (const board of ["sky-day", "coast-day", "swell-far-a", "swell-ship", "chop-a", "chop-b", "chop-c", "wave3", "wave5", "foam-low", "ship", "wake", "bow-wave"])
    expect(order.findIndex((p) => p.includes(`/${board}-`)), `${board} is asked for before the beast's pictures`).toBeLessThan(firstAfter);
});

test("(touch) the title card stands before the set is in; the set stays out of sight until the lights come up, then shows", async ({ page }) => {
  test.setTimeout(Math.max(test.info().timeout, 60_000));
  await prepare(page);
  await quiet(page);
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  // the sky, the back of the set, is held: the set cannot be in
  await page.route("**/_astro/sky-day-*.webp", async (route) => {
    await held;
    await route.continue().catch(() => undefined);
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.getElementById("stage")?.classList.contains("hung") === true, undefined, { timeout: 45_000 });
  // the title card is whole and the set is hidden behind the dark
  const state = await page.evaluate(() => {
    const q = (s: string) => getComputedStyle(document.querySelector(s)!);
    return { up: document.getElementById("stage")!.classList.contains("up"), set: q(".set").visibility, skies: q(".skies").visibility, dark: q(".lights").opacity, lights: q(".lights").display, tiles: q(".tiles.v").opacity };
  });
  expect(state.up).toBe(false);
  expect(state).toMatchObject({ set: "hidden", skies: "hidden", dark: "1", lights: "block" });
  await expect(page.locator(".sign > img")).toHaveJSProperty("complete", true);
  // the house fades in: its first frame may still be at nothing
  await expect.poll(() => page.evaluate(() => Number(getComputedStyle(document.querySelector(".tiles.v")!).opacity))).toBeGreaterThan(0);
  release();
  await lightsUp(page);
  await opened(page);
  const after = await page.evaluate(() => ({ set: getComputedStyle(document.querySelector(".set")!).visibility, skies: getComputedStyle(document.querySelector(".skies")!).visibility, sky: (document.querySelector("#sky-day img") as HTMLImageElement).complete }));
  expect(after).toEqual({ set: "visible", skies: "visible", sky: true });
});

test("(touch) a board that comes after the lights is lowered on its wires, and a plain board fades in: none appears at once", async ({ page }) => {
  test.setTimeout(Math.max(test.info().timeout, 60_000));
  await prepare(page);
  await quiet(page);
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route("**/_astro/sun-*.webp", async (route) => {
    await held;
    await route.continue().catch(() => undefined);
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await lightsUp(page);
  // the sun is not in: it stands out of sight, above, with its wires
  const out = await page.evaluate(() => ({ cls: document.getElementById("sun")!.className, shift: getComputedStyle(document.getElementById("sun")!).translate }));
  expect(out.cls).toContain("wait");
  expect(out.shift).not.toBe("none");
  release();
  await page.waitForFunction(() => !document.getElementById("sun")!.classList.contains("wait"), undefined, { timeout: 30_000 });
  await page.waitForFunction(() => ["none", "0px"].includes(getComputedStyle(document.getElementById("sun")!).translate) || getComputedStyle(document.getElementById("sun")!).translate === "0px 0px", undefined, { timeout: 30_000 });
});

test("nothing shifts while it opens: the stage, the plaques, the wake and every band keep their boxes from the title card to the end, and no shift is scored in the set", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "layout shifts are Chromium's");
  await prepare(page);
  await quiet(page);
  await page.addInitScript(() => {
    const w = window as unknown as { __ls: { v: number; inScene: boolean }[] };
    w.__ls = [];
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean; sources: { node: Node | null }[] }[])
        if (!e.hadRecentInput) w.__ls.push({ v: e.value, inScene: e.sources.some((s) => s.node && (s.node.parentElement ?? (s.node as Element))?.closest?.("#scene") != null) });
    }).observe({ type: "layout-shift", buffered: true });
  });
  const boxes = () =>
    page.evaluate(() => Object.fromEntries(["#stage", "#plaques", "#scene-wake", ".band[data-band=today]", ".band[data-band=days]", ".band[data-band=council]"].map((s) => { const e = document.querySelector(s); const r = e?.getBoundingClientRect(); return [s, r ? [Math.round(r.top + scrollY), Math.round(r.height)] : null]; })));
  for (const [w, h] of [[390, 844], [820, 1180], [1024, 1366]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/", { waitUntil: "load" });
    await page.locator("#scene-plaque.on").waitFor({ state: "attached" });
    await lightsUp(page);
    const atTheLights = await boxes(); // the layout when the lights come up: the plaques and the wake are in, their feeds answered
    await opened(page);
    await page.waitForLoadState("networkidle");
    expect(await boxes(), `at ${w}: nothing moved from the lights to the end`).toEqual(atTheLights);
    const ls = await page.evaluate(() => (window as unknown as { __ls: { v: number; inScene: boolean }[] }).__ls);
    expect(ls.filter((x) => x.inScene), `at ${w}: a shift in the stage, the plaques or the wake`).toEqual([]);
    expect(ls.reduce((a, x) => a + x.v, 0), `at ${w}: all shifts together (a face's late swap moves a line a pixel)`).toBeLessThan(0.002);
  }
});

test("(touch) with reduced motion, or the stage paused, the stage is whole at once: no dark, nothing held back, no transition", async ({ page }) => {
  test.setTimeout(Math.max(test.info().timeout, 60_000));
  const look = async (p: Page) =>
    p.evaluate(() => {
      const q = (s: string) => getComputedStyle(document.querySelector(s)!);
      return { lights: q(".lights").display, set: q(".set").visibility, tiles: q(".tiles.v").opacity, tab: q(".tab.l").opacity, sign: q(".sign").opacity, sun: q("#sun").translate, cls: document.getElementById("stage")!.className.split(" ").includes("up") };
    });
  await prepare(page);
  await quiet(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/", { waitUntil: "load" });
  await page.waitForFunction(() => document.getElementById("stage")?.classList.contains("up") === true);
  const reduced = await look(page);
  expect(reduced).toMatchObject({ lights: "none", set: "visible", tiles: "1", tab: "1", sign: "1", cls: true });
  expect(["none", "0px"]).toContain(reduced.sun);
  // paused: the pause mark is kept in the page's storage
  const p2 = await page.context().newPage();
  await p2.addInitScript(() => localStorage.setItem("stage-paused", "1"));
  await prepare(p2);
  await quiet(p2);
  await p2.goto("/", { waitUntil: "load" });
  await p2.waitForFunction(() => document.getElementById("stage")?.classList.contains("up") === true);
  expect(await p2.evaluate(() => getComputedStyle(document.querySelector(".lights")!).transitionDuration)).toBe("0s");
  expect(await look(p2)).toMatchObject({ set: "visible", tiles: "1", tab: "1", sign: "1" });
  // paused means still: the sun and the moon do not glide, and the script's limits (not the style's fallbacks) are in charge
  expect(await p2.evaluate(() => ["#sun", "#moon"].map((s) => getComputedStyle(document.querySelector(s)!).transitionDuration))).toEqual(["0s", "0s"]);
  expect(await p2.evaluate(() => [document.getElementById("stage")!.classList.contains("scripted"), getComputedStyle(document.querySelector(".tiles")!).animationName])).toEqual([true, "none"]);
});

test("without script the stage is whole at once, as it always was: no dark board, every picture drawn from the markup", async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false, timezoneId: "Asia/Tokyo", viewport: { width: 390, height: 844 }, storageState: { cookies: [], origins: [] } });
  const page = await ctx.newPage();
  await page.goto("/", { waitUntil: "load" });
  const s = await page.evaluate(() => {
    const q = (sel: string) => getComputedStyle(document.querySelector(sel)!);
    return { lights: q(".lights").display, set: q(".set").visibility, skies: q(".skies").visibility, tiles: q(".tiles.v").opacity, tab: q(".tab.l").opacity, sign: q(".sign").opacity, plaques: q(".plaques").display };
  });
  expect(s).toMatchObject({ lights: "none", set: "visible", skies: "visible", tiles: "1", tab: "1", sign: "1" });
  await ctx.close();
});

test("if the script never comes, the style opens the stage by itself (the failsafe)", async ({ page }) => {
  test.setTimeout(60_000);
  await prepare(page);
  await page.route("**/_astro/*.js", (route) => route.abort());
  await page.goto("/", { waitUntil: "load" });
  await page.waitForFunction(
    () => {
      const q = (s: string) => getComputedStyle(document.querySelector(s)!);
      // (the pause button is hidden without script, so it is not asked here)
      return q(".lights").opacity === "0" && q(".set").visibility === "visible" && q(".tiles.v").opacity === "1" && q(".tab.l").opacity === "1" && q(".sign").opacity === "1" && !document.getElementById("stage")!.classList.contains("scripted");
    },
    undefined,
    { timeout: 30_000 },
  );
});

// The sky is set again and again while the stage is still dark (the clock, a feed, a new size), and each time finds the night's boards not yet asked for.
// Made to catch: the second ask overwrote the first with nothing ("/undefined"), and the night had no sky.
for (const [name, hours] of [["night", 14], ["dusk", 7.4]] as const) {
  test(`(touch) opened at ${name}, its sky is asked for once and stands`, async ({ page }) => {
    test.setTimeout(Math.max(test.info().timeout, 60_000));
    const now = new Date(FIXTURE_NOW.getTime() + hours * 3_600_000);
    const bad: string[] = [];
    page.on("request", (r) => /undefined|null/.test(r.url()) && bad.push(r.url()));
    await page.addInitScript(() => sessionStorage.removeItem("stage-opened"));
    await page.clock.setFixedTime(now);
    await serveLive(page, now);
    await page.goto("/", { waitUntil: "load" });
    await opened(page);
    await page.waitForFunction((n) => {
      const boards = [...document.querySelectorAll<HTMLImageElement>(`#sky-${n} img`)].filter((i) => i.getClientRects().length > 0);
      return boards.length > 0 && boards.every((i) => i.complete && i.naturalWidth > 1 && !i.dataset["srcset"]);
    }, name, { timeout: 20_000 });
    expect(bad, "no picture is asked for by a name it does not have").toEqual([]);
  });
}
