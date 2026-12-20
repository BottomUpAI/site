import { expect, test } from "@playwright/test";

// The timeline's filter is radio buttons and CSS: no script runs.
const PATH = "/2025/12/31/timeline/";

test("choosing a kind shows only its entries, and the eras that have them", async ({ page }) => {
  await page.goto(PATH, { waitUntil: "networkidle" });
  const entries = page.locator(".tl li.k");
  const total = await entries.count();
  expect(total).toBeGreaterThan(10);
  await expect(entries.filter({ visible: true })).toHaveCount(total);

  await page.getByRole("radio", { name: /^Degree/ }).check();
  await expect(entries.filter({ visible: true })).toHaveCount(1);
  await expect(page.locator(".tl .era").filter({ visible: true })).toHaveCount(1);
  await expect(page.locator(".tl li.k-degree")).toBeVisible();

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
  await expect(page.getByRole("table", { name: /Entries per year, by kind/ })).toBeVisible();
  await expect(page.getByRole("region", { name: /Entries per year, by kind/ })).toHaveAttribute("tabindex", "0");
  await expect(page.getByRole("columnheader", { name: "2026", exact: true })).toBeVisible();
});
