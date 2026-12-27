// How fast a page draws, on a machine that may be busy with other tests. Load only ever takes frames away, so a page is judged by the best
// of up to fifteen two-second stretches: one that can't keep the pace never reaches it, and one that can is not failed for a busy moment.
import { expect, test, type Page } from "@playwright/test";

const stretch = (page: Page) => page.evaluate(() => new Promise<number>((ok) => {
  let n = 0;
  const t = performance.now();
  const f = () => { n++; if (performance.now() - t > 2000) ok(n); else requestAnimationFrame(f); };
  requestAnimationFrame(f);
}));

/** The page draws more than `frames` frames in some two-second stretch of its first half minute. */
export async function keepsPace(page: Page, frames: number) {
  test.setTimeout(75_000);
  let best = 0;
  for (let i = 0; i < 15 && best <= frames; i++) best = Math.max(best, await stretch(page));
  expect(best, "frames in the best two seconds of fifteen tries").toBeGreaterThan(frames);
}
