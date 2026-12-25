import { expect, test } from "@playwright/test";

// The timeline's growth rings (LOOK=chart); with the switch off the page is the grid alone.
const CHART = process.env["LOOK"] === "chart";

test("rings: an arc for every entry, hidden from assistive technology, the grid still whole", async ({ page }) => {
  await page.goto("/timeline/", { waitUntil: "networkidle" });
  if (!CHART) return expect(page.locator(".rg")).toHaveCount(0);
  await expect(page.locator(".rg")).toHaveAttribute("aria-hidden", "true");
  const dots = await page.locator(".dot").count();
  expect(dots).toBeGreaterThan(0);
  // an entry across New Year has two arcs, so there are at least as many arcs as dots
  expect(await page.locator(".rg .rg-arc").count()).toBeGreaterThanOrEqual(dots);
  // the only words showing are the years (the date and title appear on focus)
  const shown = await page.locator(".rg text").evaluateAll((all) => all.filter((t) => !t.closest(".rg-say")).map((t) => t.textContent));
  expect(shown.length).toBeGreaterThan(0);
  for (const t of shown) expect(t).toMatch(/^\d{4}$/);
});

test("rings: touch or pointer focus on an arc reads its date and title; the layout holds", async ({ page }) => {
  test.skip(!CHART, "chart look only");
  await page.goto("/timeline/", { waitUntil: "networkidle" });
  const arc = page.locator(".rg .rg-arc").first();
  const top = () => page.locator(".tl-grid").evaluate((e) => e.getBoundingClientRect().top + scrollY);
  const before = await top();
  await expect(arc.locator(".rg-say")).toBeHidden();
  await arc.evaluate((e) => (e as unknown as HTMLElement).focus());
  await expect(arc.locator(".rg-say")).toBeVisible();
  expect(await top()).toBe(before);
  expect((await arc.locator(".rg-say text").first().textContent())!.length).toBeGreaterThan(3);
  // not in the tab order: Tab goes to the grid's dots, not through every arc
  expect(await arc.getAttribute("tabindex")).toBe("-1");
});

test("rings: no sideways scroll at 320 and none of it prints", async ({ page }) => {
  test.skip(!CHART, "chart look only");
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/timeline/", { waitUntil: "networkidle" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".rg")).toBeHidden();
});

test("rings: one plate holds the rings, the month letters and the grid, whose rows carry their years", async ({ page }) => {
  test.skip(!CHART, "chart look only");
  await page.goto("/timeline/", { waitUntil: "networkidle" });
  const plate = page.locator(".rg-plate");
  await expect(plate.locator(".rg")).toHaveCount(1);
  await expect(plate.locator(".tl-grid")).toHaveCount(1);
  await expect(plate.locator(".rg-months i")).toHaveCount(14);
  expect(await plate.locator(".yr").first().evaluate((e) => getComputedStyle(e, "::before").content)).toMatch(/^"\d{4}"$/);
});
