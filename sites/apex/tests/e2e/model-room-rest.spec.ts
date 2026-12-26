import { expect, test, type Page } from "@playwright/test";

// The model room at rest (/research/ and a study): nothing on these pages should move or tick. Counted as builds-rest.spec.ts counts
// (animation frames, interval and timer callbacks, DOM mutations, running animations over 3 s), in Chromium and, by touch, in
// Safari's engine as an iPhone (playwright.config.ts REST), where a repaint at rest costs most.
const WINDOW_MS = 3000;
const COUNT = () => {
  const w = window as unknown as Record<string, unknown>;
  const n = { raf: 0, timers: 0 };
  w["__n"] = n;
  const real = { raf: window.requestAnimationFrame.bind(window), si: window.setInterval.bind(window), st: window.setTimeout.bind(window) };
  w["__real"] = real;
  window.requestAnimationFrame = (cb) => real.raf((t) => { n.raf++; cb(t); });
  window.setInterval = ((cb: TimerHandler, ms?: number, ...a: unknown[]) => real.si(typeof cb === "function" ? (...x: unknown[]) => { n.timers++; (cb as (...x: unknown[]) => void)(...x); } : cb, ms, ...a)) as typeof setInterval;
  window.setTimeout = ((cb: TimerHandler, ms?: number, ...a: unknown[]) => real.st(typeof cb === "function" ? (...x: unknown[]) => { n.timers++; (cb as (...x: unknown[]) => void)(...x); } : cb, ms, ...a)) as typeof setTimeout;
};

const observe = (page: Page) => page.evaluate((ms) => new Promise<{ raf: number; timers: number; mutations: number; running: string[] }>((done) => {
  const w = window as unknown as { __n: { raf: number; timers: number }; __real: { st: typeof setTimeout } };
  const a = { ...w.__n }; let mutations = 0;
  const mo = new MutationObserver((l) => { mutations += l.length; });
  mo.observe(document.documentElement, { attributes: true, childList: true, characterData: true, subtree: true });
  w.__real.st(() => {
    mutations += mo.takeRecords().length; mo.disconnect();
    done({ raf: w.__n.raf - a.raf, timers: w.__n.timers - a.timers, mutations, running: document.getAnimations().filter((x) => x.playState === "running").map((x) => ((x as CSSAnimation).animationName ?? "") + "@" + ((x.effect as KeyframeEffect | null)?.target as Element | null)?.className) });
  }, ms);
}), WINDOW_MS);

const cases = [
  { name: "phone", viewport: { width: 390, height: 844 }, touch: true },
  { name: "desktop", viewport: { width: 1440, height: 900 }, touch: false },
];

for (const c of cases) {
  test.describe(c.touch ? `${c.name} by touch` : c.name, () => {
    test.use({ viewport: c.viewport, hasTouch: c.touch, isMobile: c.touch });
    for (const path of ["/research/", "/research/longer-prompts/"]) {
      test(`${path} at rest: no frames, timers, mutations or running animations (top, then scrolled to the end)`, async ({ page }) => {
        test.setTimeout(150_000);
        await page.addInitScript(COUNT);
        await page.goto(path, { waitUntil: "load" });
        await page.waitForLoadState("networkidle");
        // Counting starts once a frame has been drawn: with no graphics chip the first page a WebKit draws takes 15 s or more, and until
        // then a page that never rests would count no frames either. Asked for with the real function, so it is not counted.
        await page.evaluate(() => new Promise<void>((drawn) => { (window as unknown as { __real: { raf: typeof requestAnimationFrame } }).__real.raf(() => drawn()); }));
        const top = await observe(page);
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        const end = await observe(page);
        console.log(`${test.info().project.name} ${c.name} ${path}: top ${JSON.stringify(top)} end ${JSON.stringify(end)}`);
        for (const r of [top, end]) {
          expect(r.raf, "animation frames").toBe(0);
          expect(r.timers, "timer callbacks").toBe(0);
          expect(r.mutations, "DOM mutations").toBe(0);
          expect(r.running, "running animations").toEqual([]);
        }
        // the control: the counters do count (one frame and one timer, waited for however long the machine takes over them)
        const k = await page.evaluate(() => new Promise<{ raf: number; timers: number }>((done) => {
          const w = window as unknown as { __n: { raf: number; timers: number }; __real: { st: typeof setTimeout } }, a = { ...w.__n };
          requestAnimationFrame(() => { setTimeout(() => { w.__real.st(() => done({ raf: w.__n.raf - a.raf, timers: w.__n.timers - a.timers }), 0); }, 10); });
        }));
        expect(k.raf).toBeGreaterThanOrEqual(1);
        expect(k.timers).toBeGreaterThanOrEqual(1);
      });
    }
  });
}
