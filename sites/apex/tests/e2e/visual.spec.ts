import { expect, test } from "@playwright/test";
import { drawAll } from "./draw-all";
import { PAGES } from "./pages";
import { councilSnapshots, FIXTURE_NOW, serveCouncil, serveLive } from "./live-fixtures";

// Home is drawn at a fixed time on the fixture line's day, with the live
// snapshots served (the plausible set: no test strings in the picture), so its
// picture holds the journal line and every slot whatever day the suite runs.

const VIEWPORTS = [
  { label: "desktop", width: 1280, height: 800 },
  { label: "phone", width: 375, height: 812 },
];

// Each picture is its own page and its own file: the runner's two workers share them, instead of one worker taking the whole file (a fifth of the suite's time).
test.describe.configure({ mode: "parallel" });

for (const colorScheme of ["light", "dark"] as const) {
  for (const viewport of VIEWPORTS) {
    test.describe(`${colorScheme} ${viewport.label}`, () => {
      test.use({ colorScheme, viewport: { width: viewport.width, height: viewport.height } });

      for (const { name, path } of PAGES.filter((p) => p.visual !== false)) {
        test(`${name}`, async ({ page }) => {
          // A long page takes
          // ~10s to capture full-page, twice over the 5s expect default.
          test.setTimeout(60_000);
          await page.clock.setFixedTime(FIXTURE_NOW);
          // The painted stage moves by script, which the screenshot's animation switch does not stop. Hold it by the page's own
          // remembered pause: at rest it takes one pose, the same every time, and the sky comes from the fixed clock.
          if (path === "/") await page.addInitScript(() => localStorage.setItem("stage-paused", "1"));
          // the crystals are never twice the same: their picture is the page a reader who asked for less motion gets, the stills
          if (path === "/wardian-case/crystals/" || path === "/wardian-case/slime-mould/") await page.emulateMedia({ reducedMotion: "reduce" });
          // The council page draws its own full fixtures (the flow chart, floored times).
          if (path === "/council/") await serveCouncil(page, FIXTURE_NOW, councilSnapshots(FIXTURE_NOW));
          else await serveLive(page, FIXTURE_NOW, "pictures");
          await page.goto(path, { waitUntil: "networkidle" });
          await page.evaluate(() => document.fonts.ready);
          if (path === "/") {
            // the stage is at rest and every picture on it is in (a sky board fades in once its picture has decoded)
            await expect(page.locator("#stage")).toHaveClass(/\bstill\b/, { timeout: 20_000 });
            await page.waitForFunction(() => {
              const sky = [...document.querySelectorAll<HTMLElement>("div.sky")].filter((d) => Number(getComputedStyle(d).opacity) > 0).map((d) => d.querySelector<HTMLImageElement>("img.t0")!);
              return sky.length >= 1 && sky.every((i) => i.naturalWidth > 1) && [...document.images].every((i) => i.complete);
            });
            // decoded, and two frames drawn, so no board is caught between rasters
            await page.evaluate(async () => {
              await Promise.all([...document.images].map((i) => i.decode().catch(() => undefined)));
              await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
            });
          }
          await drawAll(page);
          await expect(page).toHaveScreenshot(`${name}-${colorScheme}-${viewport.label}.png`, {
            fullPage: true,
            // An absolute count, not a share of the page: on a tall page a share
            // lets a whole changed word through. Baselines are rendered in the
            // container CI compares in, so only stray antialiasing is allowed.
            maxDiffPixels: 20,
            timeout: 30_000,
          });
        });
      }
    });
  }
}
