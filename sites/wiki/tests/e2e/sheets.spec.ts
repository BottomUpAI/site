// The drawer (LOOK=chart): sheets on the front page, a ruler on a page; nothing at all with the switch off.
import { expect, test } from "@playwright/test";

const CHART = process.env["LOOK"] === "chart";

test("front page: a sheet for each page, linked, inside the width", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  if (!CHART) return expect(page.locator(".sheets, link[href*=sheets]")).toHaveCount(0);
  const links = page.locator(".sheets a");
  expect(await links.count()).toBeGreaterThan(0);
  expect(await page.locator(".sheets").boundingBox().then((b) => b!.width)).toBeLessThanOrEqual((await page.viewportSize())!.width);
  for (const a of await links.all()) expect(await a.getAttribute("href")).toMatch(/^\/[a-z0-9-]+\/$/);
});

test("a page: its beads, outside the reading column, and the same words as ever", async ({ page }) => {
  await page.goto("/long/", { waitUntil: "networkidle" });
  if (!CHART) return expect(page.locator(".ruler")).toHaveCount(0);
  await expect(page.locator("header .ruler svg")).toHaveAttribute("aria-label", /revision/);
  expect(await page.locator(".prose .ruler, .prose .sheets").count()).toBe(0);
  expect(await page.locator(".ruler .sh-this").count()).toBeGreaterThan(0);
  // critique A20/B25: a lone dot sat centred under the ruler's axis for no reason a reader could see; the card draws nothing but its ruler
  expect(await page.locator(".ruler").evaluate((r) => getComputedStyle(r, "::after").content)).toBe("none");
});

test("history is drawn only where there is some: a page with one revision has no ruler and no count", async ({ page }) => {
  await page.goto("/short/", { waitUntil: "networkidle" });
  await expect(page.locator(".ruler")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(/\d+ revisions?/);
  // `long` has six in the fixtures (more than five), so the front's drawer and its ruler are there.
  if (CHART) {
    await page.goto("/long/", { waitUntil: "networkidle" });
    await expect(page.locator("header .ruler svg")).toHaveAttribute("aria-label", /^6 revisions/);
  }
});

test("320px, no sideways scroll, with the drawer", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/", { waitUntil: "networkidle" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});
