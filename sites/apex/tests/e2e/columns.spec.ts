import { expect, test } from "@playwright/test";
import { EXCEPTIONS, faults, snapshot, WIDTHS } from "@bottomuplabs/site-tools/columns.mjs";
import { PAGES } from "./pages";
import { councilSnapshots, FIXTURE_NOW, serveCouncil, serveLive } from "./live-fixtures";

// Every page template, at the tablet and laptop widths: the header, the page and the footer share one column (docs/whole-site.md,
// packages/site-tools/columns.mjs). The templates are the pages of pages.ts, one agent page of each layout, and the learning pages
// (which pages.ts leaves to learning.spec.ts).
const TEMPLATES = [
  ...PAGES.filter((p) => !p.name.startsWith("agent page") && !p.name.startsWith("research study")),
  { name: "research study", path: PAGES.find((p) => p.name.startsWith("research study"))!.path },
  { name: "agent page (rook)", path: "/agents/rook/" },
  { name: "agent page (lintel)", path: "/agents/lintel/" },
  { name: "learning", path: "/learning/" },
  { name: "learning subject", path: "/learning/widgets/" },
  { name: "learning notebook", path: "/learning/widgets/01-first-widget/" },
  { name: "learning card", path: "/learning/card/1001/" },
  { name: "learning heartbeat", path: "/learning/heartbeat/" },
];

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
      const shot = await page.evaluate(snapshot, EXCEPTIONS);
      found.push(...faults(shot).map((m) => `${width}px: ${m}`));
    }
    expect(found, found.join("\n")).toEqual([]);
  });
}
