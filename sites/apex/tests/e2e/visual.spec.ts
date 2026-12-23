import { expect, test } from "@playwright/test";
import { PAGES } from "./pages";
import { councilSnapshots, FIXTURE_NOW, serveCouncil, serveLive } from "./live-fixtures";

// Home is drawn at a fixed time on the fixture line's day, with the live
// snapshots served (the plausible set: no test strings in the picture), so its
// picture holds his line and every slot whatever day the suite runs.

const VIEWPORTS = [
  { label: "desktop", width: 1280, height: 800 },
  { label: "phone", width: 375, height: 812 },
];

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
          // The council page draws its own full fixtures (the flow chart, floored times).
          if (path === "/council/") await serveCouncil(page, FIXTURE_NOW, councilSnapshots(FIXTURE_NOW));
          else await serveLive(page, FIXTURE_NOW, "pictures");
          await page.goto(path, { waitUntil: "networkidle" });
          await page.evaluate(() => document.fonts.ready);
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
