// The bismuth drawer grows its crystals in a Web Worker: the page only uploads what the worker hands over. This runs the live page (no ?hold: the page's own pacing), under the
// production CSP, and checks the worker started from this origin, nothing was blocked, the specimen grows, and (as a number, not a limit) how long the page's own thread stalls.
import { expect, test } from "@playwright/test";

test.setTimeout(180_000);
type W = Window & { __long?: number[]; __up?: number[]; __wc?: { spec: unknown } };

test("bismuth: the model runs in a worker, under the CSP, and the specimen grows", async ({ page }) => {
  const bad: string[] = [], workers: string[] = [];
  page.on("console", (m) => { if (/Content.Security.Policy/i.test(m.text())) bad.push(m.text()); });
  page.on("pageerror", (e) => bad.push(e.message));
  page.on("worker", (w) => workers.push(w.url()));
  await page.addInitScript(() => {
    const w = window as W; w.__long = []; w.__up = [];
    new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__long!.push(e.duration); }).observe({ entryTypes: ["longtask"] });
    const f = WebGL2RenderingContext.prototype.texSubImage2D as (...a: unknown[]) => void;   // what the page does with the worker's atlas: the one upload
    WebGL2RenderingContext.prototype.texSubImage2D = function (this: WebGL2RenderingContext, ...a: unknown[]) { const t = performance.now(); f.apply(this, a); w.__up!.push(performance.now() - t); } as typeof WebGL2RenderingContext.prototype.texSubImage2D;
  });
  await page.goto("/wardian-case/crystals/?drawer=bismuth&wctest");
  await page.waitForFunction(() => (window as W).__wc?.spec, null, { timeout: 60_000 });
  const tray = page.locator("[data-tray]");
  await expect.poll(async () => +((await tray.getAttribute("data-progress")) ?? 0), { timeout: 120_000, intervals: [1000] }).toBeGreaterThan(4);
  expect(workers.some((u) => /bismuth-worker/.test(u) && u.startsWith(new URL(page.url()).origin))).toBe(true);
  expect(bad).toEqual([]);
  const m = await page.evaluate(() => { const w = window as W, long = w.__long!, up = w.__up!; return { longMax: Math.max(0, ...long), longN: long.length, upMax: Math.max(0, ...up), upN: up.length, upMean: up.reduce((a, b) => a + b, 0) / Math.max(1, up.length) }; });
  console.log("bismuth worker run:", JSON.stringify(m));
  expect(m.upN).toBeGreaterThan(5);
});

// The page with the bismuth drawer open, at the widths the site is checked at, light and dark: the tray draws (the canvas is not one colour), and nothing makes the page wider than the screen.
for (const scheme of ["light", "dark"] as const) for (const width of [390, 744, 820, 1180, 1440]) {
  test(`bismuth: the drawer draws and the page fits at ${width} wide, ${scheme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 500 ? 844 : 1000 }); await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/wardian-case/crystals/?drawer=bismuth&wctest&hold");
    await page.waitForFunction(() => (window as W).__wc?.spec, null, { timeout: 60_000 });
    await page.evaluate(() => { const wc = (window as unknown as { __wc: { run(n: number): number } }).__wc; wc.run(1200); });
    const shot = await page.locator("canvas.wc-canvas").screenshot();
    const { PNG } = await import("pngjs").catch(() => ({ PNG: null }));
    if (PNG) { const im = PNG.sync.read(shot); const seen = new Set<number>(); for (let i = 0; i < im.data.length; i += 4 * 97) seen.add(im.data[i]! >> 3); expect(seen.size).toBeGreaterThan(6); } else expect(shot.length).toBeGreaterThan(4000);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });
}
