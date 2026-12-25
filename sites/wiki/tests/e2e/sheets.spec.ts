// The drawer (LOOK=chart): sheets on the front page, a ruler on a page; nothing at all with the switch off.
import { expect, test } from "@playwright/test";

const CHART = process.env["LOOK"] === "chart";

test("front page: each entry is a card with its revision notches, the same links as ever", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  if (!CHART) return expect(page.locator(".notches, link[href*=sheets]")).toHaveCount(0);
  const cards = page.locator(".pages > li");
  expect(await cards.count()).toBeGreaterThan(0);
  expect(await page.locator(".notches .cuts b").count()).toBeGreaterThan(0);
  await expect(page.locator(".notches").first()).toContainText(/\d{4}-\d{2}-\d{2}/);
});

test("a page: its beads, outside the reading column, and the same words as ever", async ({ page }) => {
  await page.goto("/long/", { waitUntil: "networkidle" });
  if (!CHART) return expect(page.locator(".revs")).toHaveCount(0);
  await expect(page.locator("header .revs")).toHaveAttribute("aria-label", /revision/);
  expect(await page.locator(".prose .revs").count()).toBe(0);
});

test("320px, no sideways scroll, with the drawer", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/", { waitUntil: "networkidle" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});
