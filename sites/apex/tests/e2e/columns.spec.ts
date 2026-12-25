import { expect, test } from "@playwright/test";
import { EXCEPTIONS, faults, snapshot, WIDTHS } from "@bottomuplabs/site-tools/columns.mjs";
import { TEMPLATES } from "./templates";
import { councilSnapshots, FIXTURE_NOW, serveCouncil, serveLive } from "./live-fixtures";

// Every page template, at the tablet and laptop widths: the header, the page and the footer share one column (docs/whole-site.md,
// packages/site-tools/columns.mjs says what is checked and what is let off). The pages are in templates.ts.

// Pages are independent: with more than one worker they run side by side.
test.describe.configure({ mode: "parallel" });

for (const { name, path } of TEMPLATES) {
  test(`${name}: on the column at every width`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.clock.setFixedTime(FIXTURE_NOW);
    if (path === "/council/") await serveCouncil(page, FIXTURE_NOW, councilSnapshots(FIXTURE_NOW));
    else await serveLive(page, FIXTURE_NOW, "pictures");
    await page.setViewportSize({ width: WIDTHS[0]!, height: 1000 });
    await page.goto(path, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    const found: string[] = [];
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 1000 });
      // the council page packs its marks again shortly after a resize
      if (path === "/council/") await page.waitForTimeout(150);
      const shot = await page.evaluate(snapshot, EXCEPTIONS);
      found.push(...faults(shot).map((m) => `${width}px: ${m}`));
    }
    expect(found, found.join("\n")).toEqual([]);
  });
}
