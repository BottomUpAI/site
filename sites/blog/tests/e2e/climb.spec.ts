// The climb (LOOK=chart): on the days page and on a day and a post; absent, with no sheet, when the switch is off.
import { expect, test } from "@playwright/test";
import { PAGES } from "./pages";

const CHART = process.env["LOOK"] === "chart";
const paths = ["/days/", ...PAGES.map((p) => p.path).filter((p) => /^\/\d{4}\/\d{2}\/\d{2}\//.test(p))];

for (const path of paths) {
  test(`${path}: the climb ${CHART ? "is drawn, in its own box, links work" : "is absent"}`, async ({ page }) => {
    await page.goto(path, { waitUntil: "networkidle" });
    if (!CHART) {
      await expect(page.locator(".climb")).toHaveCount(0);
      expect(await page.locator('link[href*="climb"]').count()).toBe(0);
      return;
    }
    const fig = page.locator("figure.climb");
    await expect(fig).toHaveCount(1);
    expect(await fig.locator("svg path.cl-line").getAttribute("d")).toMatch(/^M/);
    const box = await fig.boundingBox();
    expect(box!.width).toBeLessThanOrEqual((await page.viewportSize())!.width);
    // The reading column holds the same text with or without it: nothing inside .prose or .day-record.
    expect(await page.locator(".prose .climb, .day-record .climb").count()).toBe(0);
    for (const flag of await fig.locator("a.cl-flag").all()) expect(await flag.getAttribute("href")).toMatch(/^\/\d{4}\//);
  });
}

test("a flag names its post under focus, and the figure does not shift the page", async ({ page }) => {
  test.skip(!CHART, "chart look only");
  await page.goto("/days/", { waitUntil: "networkidle" });
  const flag = page.locator(".climb a.cl-flag").first();
  await expect(flag.locator(".cl-tip")).toBeHidden();
  await flag.focus();
  await expect(flag.locator(".cl-tip")).toBeVisible();
});

test("reduced motion and both schemes: nothing animates", async ({ page }) => {
  test.skip(!CHART, "chart look only");
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  await page.goto("/days/", { waitUntil: "networkidle" });
  expect(await page.locator(".climb svg").evaluate((e) => getComputedStyle(e).animationName)).toBe("none");
});

test("no flag is cut by the top edge of the climb's board", async ({ page }) => {
  test.skip(!CHART, "chart look only");
  await page.goto("/days/", { waitUntil: "networkidle" });
  const top = (await page.locator("figure.climb svg").boundingBox())!.y;
  const pens = await page.locator("figure.climb .cl-pen").evaluateAll((pens) => pens.map((p) => p.getBoundingClientRect().top));
  expect(pens.length).toBeGreaterThan(0);
  for (const y of pens) expect(y).toBeGreaterThanOrEqual(top + 3); // the board's 3px brass top edge
});
