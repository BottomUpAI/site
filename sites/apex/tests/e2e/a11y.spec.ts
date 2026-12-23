import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { PAGES } from "./pages";
import { FIXTURE_NOW, serveLive } from "./live-fixtures";

// The live snapshots are served and the clock is fixed on the fixture line's
// day, so home is checked with his line and every slot drawn, fresh.
// live.spec.ts checks the stale drawing.

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} scheme`, () => {
    test.use({ colorScheme });

    for (const { name, path } of PAGES) {
      test(`${name}: no axe violations`, async ({ page }) => {
        await page.clock.setFixedTime(FIXTURE_NOW);
        await serveLive(page, FIXTURE_NOW, "pictures");
        await page.goto(path, { waitUntil: "networkidle" });
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(results.violations).toEqual([]);
      });
    }
  });
}
