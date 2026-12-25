import { expect, test } from "@playwright/test";

// Learning's threads (LOOK=chart): a line per card, one link per subject; with the switch off the page has none.
const CHART = process.env["LOOK"] === "chart";

test("the overview draws a line per card and one link per subject (chart look only)", async ({ page }) => {
  await page.goto("/learning/", { waitUntil: "networkidle" });
  if (!CHART) return expect(page.locator(".th")).toHaveCount(0);
  const subs = page.locator(".th a.th-sub");
  expect(await subs.count()).toBeGreaterThan(1);
  for (const href of await subs.evaluateAll((a) => a.map((e) => e.getAttribute("href")))) expect(href).toMatch(/^\/learning\/[a-z0-9-]+\/$/);
  expect(await page.locator(".th path").count()).toBeGreaterThan(1);
  // a path is a line through points, not a filled shape
  expect(await page.locator(".th path").first().evaluate((e) => getComputedStyle(e).fill)).toBe("none");
});

test("hover or focus on a subject's threads dims the others; nothing moves", async ({ page }) => {
  test.skip(!CHART, "chart look only");
  await page.goto("/learning/", { waitUntil: "networkidle" });
  const subs = page.locator(".th a.th-sub");
  const box = () => page.locator(".th svg").evaluate((e) => { const r = e.getBoundingClientRect(); return [r.width, r.height, r.top + scrollY]; });
  const before = await box();
  await page.keyboard.press("Tab"); // keyboard modality, so :focus-visible applies
  await subs.first().focus();
  expect(await subs.nth(1).evaluate((e) => getComputedStyle(e).opacity)).toBe("0.12");
  expect(await subs.first().evaluate((e) => getComputedStyle(e).opacity)).toBe("1");
  expect(await box()).toEqual(before);
});

test("a subject page has its own threads, unlinked, and the figure fits at 320", async ({ page }) => {
  test.skip(!CHART, "chart look only");
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/learning/", { waitUntil: "networkidle" });
  const first = (await page.locator(".th a.th-sub").first().getAttribute("href"))!;
  await page.goto(first, { waitUntil: "networkidle" });
  await expect(page.locator(".th g.th-sub")).toHaveCount(1);
  // (the notebooks table below is wider than 320 on a subject page, as before; the figure is held to the screen)
  expect(await page.locator(".th svg").evaluate((e) => e.getBoundingClientRect().right <= innerWidth)).toBe(true);
});

test("the threads hold no motion", async ({ page }) => {
  test.skip(!CHART, "chart look only");
  await page.goto("/learning/");
  expect(await page.locator(".th path").first().evaluate((e) => getComputedStyle(e).animationName)).toBe("none");
});
