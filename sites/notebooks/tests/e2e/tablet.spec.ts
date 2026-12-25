import { expect, test } from "@playwright/test";
import { PAGES } from "./pages";

// The tablet pictures (light only): each kind of page at an iPad's two shapes. Like visual.spec.ts, the baselines are rendered in
// CI's container (`Update Visual Baselines`); the column test (columns.spec.ts) is what keeps the lines straight, these are what show it.
// One picture per kind of page (the run's time budget); columns.spec.ts visits every page.
const PICTURED = ["home", "all", "subject", "notebook-outputs", "404"];
const SHAPES = [
  { label: "tablet-portrait", width: 820, height: 1180 },
  { label: "tablet-landscape", width: 1180, height: 820 },
];

// Pages are independent: with more than one worker they run side by side.
test.describe.configure({ mode: "parallel" });

for (const shape of SHAPES) {
  test.describe(shape.label, () => {
    test.use({ colorScheme: "light", viewport: { width: shape.width, height: shape.height } });

    for (const { name, path } of PAGES.filter((page) => PICTURED.includes(page.name))) {
      test(`${name}`, async ({ page }) => {
        test.setTimeout(60_000);
        await page.goto(path, { waitUntil: "networkidle" });
        await page.evaluate(() => document.fonts.ready);
        await expect(page).toHaveScreenshot(`${name}-light-${shape.label}.png`, { fullPage: true, maxDiffPixels: 20, timeout: 30_000 });
      });
    }
  });
}
