import { expect, test, type Page } from "@playwright/test";

// /builds/ at rest (docs/builds-wall.md): a phone with no graphics chip repaints the whole page for every script tick or running CSS
// animation, and drew 1 to 7 frames a second until the wall rested. So these tests COUNT what the page runs (animation frames,
// interval and timer callbacks, DOM mutations, running animations) instead of timing anything: a slow machine runs fewer, never more.
// The counts are wrapped in before the page's own script, and the real timers are kept for the test's own waiting.
const WINDOW_MS = 3000;
// Measured on the fixed page: 0 of each at rest. The old page ran 180 animation frames, 360 mutations and 2 infinite CSS animations (sway, breathe) in the same window.
// The limit on changes is 12, not 3: a clock that is on screen is redrawn once a minute (the gauge's minute, the booth's hands each 15 s) and one of those may fall in the
// window; each writes a handful of things. Timers are counted only when they are a tick (under 5 s): those minute jobs are not ticks, and one that repaints is caught by the changes.
const MAX = { raf: 3, timers: 3, mutations: 12, running: 0 };

const COUNT = () => {
  const w = window as unknown as Record<string, unknown>;
  const n = { raf: 0, timers: 0 };
  w["__n"] = n;
  const real = { raf: window.requestAnimationFrame.bind(window), si: window.setInterval.bind(window), st: window.setTimeout.bind(window) };
  w["__real"] = real;
  window.requestAnimationFrame = (cb) => real.raf((t) => { n.raf++; cb(t); });
  window.setInterval = ((cb: TimerHandler, ms?: number, ...a: unknown[]) => real.si(typeof cb === "function" ? (...x: unknown[]) => { if ((ms ?? 0) < 5000) n.timers++; (cb as (...x: unknown[]) => void)(...x); } : cb, ms, ...a)) as typeof setInterval;
  window.setTimeout = ((cb: TimerHandler, ms?: number, ...a: unknown[]) => real.st(typeof cb === "function" ? (...x: unknown[]) => { if ((ms ?? 0) < 5000) n.timers++; (cb as (...x: unknown[]) => void)(...x); } : cb, ms, ...a)) as typeof setTimeout;
};


// Wait for the page to be still: the sign's one swing done, the middle band's three seconds over, the live file loaded. Judged by
// counts (four looks, 400 ms apart, with no new frame, no change to the page and no running animation), not by a fixed sleep.
const settle = (page: Page) => page.evaluate(() => new Promise<void>((done) => {
  const w = window as unknown as { __n: { raf: number; timers: number }; __real: { st: typeof setTimeout } };
  let quiet = 0, last = -1, looks = 0, changed = 0;
  new MutationObserver((l) => { changed += l.length; }).observe(document.documentElement, { attributes: true, childList: true, characterData: true, subtree: true });
  const look = () => {
    const busy = w.__n.raf !== last || changed > 0 || document.getAnimations().some((a) => a.playState === "running");
    last = w.__n.raf; changed = 0; quiet = busy ? 0 : quiet + 1;
    // a page that never rests stops being waited for after 10 s, so the count that follows fails the test with its numbers
    if (quiet >= 4 || ++looks > 25) done(); else w.__real.st(look, 400);
  };
  w.__real.st(look, 400);
}));

// What the page does over a window: callbacks run, nodes changed, animations still running at the end.
const observe = (page: Page, ms = WINDOW_MS) => page.evaluate((ms) => new Promise<{ raf: number; timers: number; mutations: number; running: string[] }>((done) => {
  const w = window as unknown as { __n: { raf: number; timers: number }; __real: { st: typeof setTimeout } };
  const a = { ...w.__n }; let mutations = 0;
  const mo = new MutationObserver((l) => { mutations += l.length; });
  mo.observe(document.documentElement, { attributes: true, childList: true, characterData: true, subtree: true });
  w.__real.st(() => {
    mutations += mo.takeRecords().length; mo.disconnect();
    done({ raf: w.__n.raf - a.raf, timers: w.__n.timers - a.timers, mutations, running: document.getAnimations().filter((x) => x.playState === "running").map((x) => ((x as CSSAnimation).animationName ?? "") + "@" + ((x.effect as KeyframeEffect | null)?.target as Element | null)?.className) });
  }, ms);
}), ms);

const rests = (r: Awaited<ReturnType<typeof observe>>) => {
  expect(r.raf, "animation frames").toBeLessThanOrEqual(MAX.raf);
  expect(r.timers, "interval and timer callbacks").toBeLessThanOrEqual(MAX.timers);
  expect(r.mutations, "DOM mutations").toBeLessThanOrEqual(MAX.mutations);
  expect(r.running, "running animations").toHaveLength(MAX.running);
};

// The live drawings wake after the page's load, when the browser is idle (up to 2 s), then load their file; the gauge says so by putting the
// level and the next waters into its name. Until then nothing has run, so quiet alone would prove nothing on a slow machine.
// The wait is long for the first page a WebKit draws: with no graphics chip it took 15 s to say what is on screen on a quiet machine (2 s on
// later pages), over 20 s on a busy one. Nothing here is timed, so a long wait hides nothing; the test's own limit leaves room for the counts after it.
const FIRST_PAGE_MS = 75_000;
const open = async (page: Page) => {
  test.setTimeout(150_000);
  await page.addInitScript(COUNT); await page.goto("/builds/", { waitUntil: "load" }); await page.waitForLoadState("networkidle");
  await expect(page.locator('.wall [data-id="tide"] > .thing')).toHaveAttribute("aria-label", /rising|falling/, { timeout: FIRST_PAGE_MS });
};

const cases = [
  { name: "phone", viewport: { width: 390, height: 844 }, touch: true },
  { name: "desktop", viewport: { width: 1440, height: 900 }, touch: false },
];

for (const c of cases) {
  test.describe(c.touch ? `${c.name} by touch` : c.name, () => {
    test.use({ viewport: c.viewport, hasTouch: c.touch, isMobile: c.touch });

    test("at rest the page runs no frames, timers, mutations or animations", async ({ page }) => {
      await open(page);
      // the middle band wakes the gauge on a phone (a few seconds), then everything rests
      await settle(page);
      rests(await observe(page));
    });

    test("scrolled so the gauge and the games are off screen, nothing ticks", async ({ page }) => {
      await open(page);
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      await settle(page);
      rests(await observe(page));
      // and if the gauge is awake (focused) while off screen it still draws nothing
      await page.locator('.wall [data-id="tide"] > .thing').focus();
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      await settle(page);
      expect((await observe(page)).raf).toBeLessThanOrEqual(MAX.raf);
    });

    test("under reduced motion nothing moves at all", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await open(page);
      await settle(page);
      await page.locator('.wall [data-id="tide"] > .thing').focus();
      const r = await observe(page);
      expect(r.raf).toBe(0);
      expect(r.mutations).toBeLessThanOrEqual(MAX.mutations);
      expect(r.running).toEqual([]);
    });
  });
}

// The positive control: a gauge that is awake does tick, and stops when it is let go. Without it a fix that deleted the liveness would pass.
test.describe("the gauge's ticks are alive only while it is awake", () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test("hover starts them, moving off stops them", async ({ page }) => {
    await open(page);
    const g = page.locator('.wall [data-id="tide"] > .thing');
    await g.scrollIntoViewIfNeeded();
    await settle(page);
    await g.hover();
    const awake = await observe(page, 1000);
    expect(awake.raf, "animation frames while hovered").toBeGreaterThan(5);
    expect(awake.mutations, "changes while hovered: the ticks draw something").toBeGreaterThan(5);
    await page.mouse.move(2, 2);
    await settle(page);
    rests(await observe(page));
  });
});
