import { expect, test } from "@playwright/test";
import { EXCEPTIONS, faults, snapshot, WIDTHS } from "@bottomuplabs/site-tools/columns.mjs";
import { PAGES } from "./pages";

// Every page template at the tablet and laptop widths: the header, the page and the footer share one column
// (packages/site-tools/columns.mjs says what is checked and lists the deliberate exceptions). The pages of pages.ts are the templates.
// Pages are independent: with more than one worker they run side by side.
test.describe.configure({ mode: "parallel" });

for (const { name, path } of PAGES) {
  test(`${name}: on the column at every width`, async ({ page }) => {
    await page.setViewportSize({ width: WIDTHS[0]!, height: 1000 });
    await page.goto(path, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    const found: string[] = [];
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 1000 });
      found.push(...faults(await page.evaluate(snapshot, EXCEPTIONS)).map((m) => `${width}px: ${m}`));
    }
    expect(found, found.join("\n")).toEqual([]);
  });
}
