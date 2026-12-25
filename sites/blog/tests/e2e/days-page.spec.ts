// The days page's week lanes, and the caption of a day's tide: shapes measured, at a phone's width and a wide one.
import { expect, test } from "@playwright/test";

const CHART = process.env["LOOK"] === "chart";

for (const width of [390, 1440]) {
  test(`${width}px: each kind's name sits on the row of its own bars, and the month ticks start under the bars`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/days/", { waitUntil: "networkidle" });
    const rows = await page.locator("figure.lanes .lane").evaluateAll((lanes) =>
      lanes.map((lane) => {
        const name = lane.querySelector("span")!.getBoundingClientRect();
        const bars = lane.querySelector("svg")!.getBoundingClientRect();
        return { nameRight: name.right, barsLeft: bars.left, nameMid: (name.top + name.bottom) / 2, barsTop: bars.top, barsBottom: bars.bottom };
      }),
    );
    expect(rows).toHaveLength(7);
    for (const r of rows) {
      expect(r.barsLeft).toBeGreaterThanOrEqual(r.nameRight);
      expect(r.nameMid).toBeGreaterThan(r.barsTop - 1);
      expect(r.nameMid).toBeLessThan(r.barsBottom + 1);
    }
    const ticks = await page.locator("figure.lanes .ticks span").evaluateAll((spans) => spans.map((s) => [Math.round(s.getBoundingClientRect().left), s.textContent]));
    expect(ticks[0]![0]).toBe(Math.round(rows[0]!.barsLeft));
    expect(ticks.map((t) => t[1])).toEqual(["D2025", "J2026"]);
  });
}

for (const width of [390, 820, 1440]) {
  test(`${width}px: the tide's caption breaks, if at all, after its dot, never before it`, async ({ page }) => {
    test.skip(!CHART, "chart look only");
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/2025/12/20/", { waitUntil: "networkidle" });
    const lines = await page.locator(".daytide figcaption > span").evaluateAll((spans) => spans.map((s) => ({ text: s.textContent, lines: s.getClientRects().length })));
    expect(lines.map((l) => l.lines)).toEqual([1, 1]);
    expect(lines[0]!.text).toMatch(/·$/);
  });
}
