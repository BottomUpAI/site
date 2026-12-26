import { expect, test, type Page } from "@playwright/test";

// /learning/ at rest (the rehearsal room, src/rooms/rehearsal-room.css): the painted stands, the floorboards and the wall are still
// pictures, and the page carries no script, so at rest it runs nothing a phone would repaint for. Counted, not timed, as in
// builds-rest.spec.ts (this file borrows its counters): 0 animation frames, timers, changes and running animations. It runs in the
// iPhone project too (WebKit), where a repaint at rest costs most; the room is checked at four hours, night and day.
const WINDOW_MS = 3000;
const MAX = { raf: 0, timers: 0, mutations: 0, running: 0 };
const HOURS = ["03:00", "08:00", "14:00", "21:00"];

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


const open = async (page: Page, hour: string) => {
  await page.clock.setFixedTime(new Date(`2026-12-26T${hour}:00-05:00`));
  await page.addInitScript(COUNT);
  await page.goto("/learning/", { waitUntil: "load" });
  await page.waitForLoadState("networkidle");
};

test.describe("phone by touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  for (const hour of HOURS) {
    test(`at ${hour} the room at rest runs no frames, timers, changes or animations, and has no CSS animation at all`, async ({ page }) => {
      await open(page, hour);
      await settle(page);
      rests(await observe(page));
      expect(await page.evaluate(() => [...document.querySelectorAll("*")].filter((e) => getComputedStyle(e).animationName !== "none").map((e) => e.className))).toEqual([]);
      // scrolled to the foot, still nothing
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      await settle(page);
      rests(await observe(page));
    });
  }
});

test.describe("desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test("at rest the room runs nothing", async ({ page }) => {
    await open(page, "21:00");
    await settle(page);
    rests(await observe(page));
  });
});
