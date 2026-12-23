// A turn's card on a wiki page closes on Escape, and focus stays (WCAG 1.4.13).
import { expect, test } from "@playwright/test";

test("Escape closes a turn's card on a wiki page, and focus stays on its rail", async ({ page }) => {
  await page.goto("/long/", { waitUntil: "networkidle" });
  const rail = page.locator(".turn > .rail").first();
  const card = page.locator(`[id="${await rail.getAttribute("aria-describedby")}"]`);
  await rail.focus();
  await expect(card).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(card).toBeHidden();
  expect(await rail.evaluate((el) => el === document.activeElement)).toBe(true);
});
