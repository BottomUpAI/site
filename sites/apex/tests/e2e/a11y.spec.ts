import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { PAGES } from "./pages";
import { councilSnapshots, FIXTURE_NOW, serveCouncil, serveLive } from "./live-fixtures";

// The live snapshots are served and the clock is fixed on the fixture line's
// day, so home is checked with the journal line and every slot drawn, fresh.
// live.spec.ts checks the stale drawing.

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} scheme`, () => {
    test.use({ colorScheme });

    // A card is page content too: with one open, nothing new may fail (contrast, names).
    for (const [name, path, mark] of [["home", "/", "#lights > .light"], ["timeline", "/timeline/", ".dot"]] as const) {
      test(`${name}: no axe violations with a card open`, async ({ page }) => {
        await page.clock.setFixedTime(FIXTURE_NOW);
        await serveLive(page, FIXTURE_NOW, "pictures");
        await page.goto(path, { waitUntil: "networkidle" });
        await page.locator(mark).first().hover();
        await expect(page.locator(".card:visible")).toHaveCount(1);
        const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(results.violations).toEqual([]);
      });
    }

    for (const { name, path } of PAGES) {
      test(`${name}: no axe violations`, async ({ page }) => {
        await page.clock.setFixedTime(FIXTURE_NOW);
        if (path === "/council/") await serveCouncil(page, FIXTURE_NOW, councilSnapshots(FIXTURE_NOW));
        else await serveLive(page, FIXTURE_NOW, "pictures");
        await page.goto(path, { waitUntil: "networkidle" });
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(results.violations).toEqual([]);
      });
    }
  });
}
