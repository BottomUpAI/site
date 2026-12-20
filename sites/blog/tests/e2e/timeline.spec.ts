import { expect, test } from "@playwright/test";

// The timeline's filter is radio buttons and CSS: no script runs.
const PATH = "/2025/12/31/timeline/";

test("choosing a kind shows only its entries, and the eras that have them", async ({ page }) => {
  await page.goto(PATH, { waitUntil: "networkidle" });
  const entries = page.locator(".tl li.k");
  const total = await entries.count();
  expect(total).toBeGreaterThan(10);
  await expect(entries.filter({ visible: true })).toHaveCount(total);

  // Writing: three entries, all in the last era.
  await page.getByRole("radio", { name: /^Writing/ }).check();
  await expect(entries.filter({ visible: true })).toHaveCount(3);
  await expect(page.locator(".tl .era").filter({ visible: true })).toHaveCount(1);
  await expect(page.locator(".tl li.k-writing").first()).toBeVisible();

  await page.getByRole("radio", { name: /^All/ }).check();
  await expect(entries.filter({ visible: true })).toHaveCount(total);
});

test("the filter works from the keyboard", async ({ page }) => {
  await page.goto(PATH, { waitUntil: "networkidle" });
  await page.getByRole("radio", { name: /^All/ }).focus();
  await page.keyboard.press("ArrowRight");
  const checked = page.locator(".tl .filter input:checked");
  await expect(checked).toHaveValue("cards");
  for (const entry of await page.locator(".tl li.k").filter({ visible: true }).all()) {
    await expect(entry).toHaveClass(/k-cards/);
  }
});

test("the summary is a table with a caption, and a region the keyboard can scroll", async ({ page }) => {
  await page.goto(PATH, { waitUntil: "networkidle" });
  await expect(page.getByRole("table", { name: /Entries by kind and half-year/ })).toBeVisible();
  await expect(page.getByRole("region", { name: /Entries by kind and half-year/ })).toHaveAttribute("tabindex", "0");
  await expect(page.getByRole("columnheader", { name: "2026", exact: true })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "July to December 2026" })).toBeVisible();
  // The French decks are dated only to 2020: an outline across the year, not a dot.
  await expect(page.locator(".tl tr.k-cards td.yo")).toHaveCount(2);
});
