import { expect, test } from "@playwright/test";
import { drawAll } from "./draw-all";
import { councilSnapshots, FIXTURE_NOW, serveCouncil, serveLive } from "./live-fixtures";
import { TEMPLATES } from "./templates";

// The tablet pictures (light only): each kind of page at an iPad's two shapes. Like visual.spec.ts, the baselines are rendered in
// CI's container (`Update Visual Baselines`); the column test (columns.spec.ts) is what keeps the lines straight, these are what show it.
const SHAPES = [
  { label: "tablet-portrait", width: 820, height: 1180 },
  { label: "tablet-landscape", width: 1180, height: 820 },
];

// Pages are independent: with more than one worker they run side by side.
test.describe.configure({ mode: "parallel" });

for (const shape of SHAPES) {
  test.describe(shape.label, () => {
    test.use({ colorScheme: "light", viewport: { width: shape.width, height: shape.height } });

    for (const { name, path } of TEMPLATES.filter((t) => t.picture !== false)) {
      test(`${name}`, async ({ page }) => {
        test.setTimeout(60_000);
        await page.clock.setFixedTime(FIXTURE_NOW);
        if (path === "/") await page.addInitScript(() => localStorage.setItem("stage-paused", "1"));
        // the crystals are never twice the same: their picture is the page a reader who asked for less motion gets, the stills
        if (path === "/wardian-case/crystals/" || path === "/wardian-case/slime-mould/") await page.emulateMedia({ reducedMotion: "reduce" });
        if (path === "/council/") await serveCouncil(page, FIXTURE_NOW, councilSnapshots(FIXTURE_NOW));
        else await serveLive(page, FIXTURE_NOW, "pictures");
        await page.goto(path, { waitUntil: "networkidle" });
        await page.evaluate(() => document.fonts.ready);
        if (path === "/") {
          // as visual.spec.ts: the stage at rest, every picture on it in and decoded
          await expect(page.locator("#stage")).toHaveClass(/\bstill\b/, { timeout: 20_000 });
          await page.waitForFunction(() => {
            const sky = document.querySelectorAll<HTMLImageElement>("#sky-day img.t0");
            return sky.length === 1 && sky[0]!.naturalWidth > 1 && [...document.images].every((i) => i.complete);
          });
          await page.evaluate(async () => {
            await Promise.all([...document.images].map((i) => i.decode().catch(() => undefined)));
            await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
          });
        }
        await drawAll(page);
        await expect(page).toHaveScreenshot(`${name}-light-${shape.label}.png`, { fullPage: true, maxDiffPixels: 20, timeout: 30_000 });
      });
    }
  });
}
