// The shelf (LOOK=chart): spines on the front page, a subject's page and a notebook's footer; nothing with the switch off.
import { expect, test } from "@playwright/test";

const CHART = process.env["LOOK"] === "chart";

test("front page: a linked spine for each notebook, inside the width, the name only on focus", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  if (!CHART) return expect(page.locator(".shelf, link[href*=shelf]")).toHaveCount(0);
  const spines = page.locator(".shelf a");
  expect(await spines.count()).toBeGreaterThan(1);
  const first = spines.first();
  expect(await first.getAttribute("href")).toMatch(/^\/[a-z0-9-]+\/[a-z0-9-]+\/$/);
  expect(await first.textContent()).toMatch(/cells\s*$/);
  await expect(page.locator(".tips > :nth-child(1)")).toBeHidden();
  await first.focus();
  await expect(page.locator(".tips > :nth-child(1)")).toBeVisible();
  const box = await page.locator(".shelf").boundingBox();
  expect(box!.width).toBeLessThanOrEqual((await page.viewportSize())!.width);
});

test("a notebook: its spine is drawn out, the shelf is after the cells, and there is no script", async ({ page }) => {
  await page.goto("/basics/01-outputs/", { waitUntil: "networkidle" });
  if (!CHART) return expect(page.locator(".shelf")).toHaveCount(0);
  await expect(page.locator(".shelf li.out")).toHaveCount(1);
  await expect(page.locator(".shelf li.out a")).toHaveAttribute("aria-current", "page");
  expect(await page.locator("article > .shelf, .notebook-footer .shelf").count()).toBe(1);
  expect(await page.locator("script").count()).toBe(0);
});

test("320px: no sideways scroll with the shelf; reduced motion draws no transition", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/", { waitUntil: "networkidle" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  if (CHART) expect(await page.locator(".shelf a").first().evaluate((e) => getComputedStyle(e).transitionDuration)).toBe("0s");
});

test("a spine letters a title only whole, never cut short", async ({ page }) => {
  if (!CHART) return;
  for (const path of ["/", "/basics/", "/basics/01-outputs/"]) {
    await page.goto(path, { waitUntil: "networkidle" });
    const cut = await page.locator(".shelf .bk-t:not(.sr)").evaluateAll((els) => els.filter((e) => e.scrollHeight > e.clientHeight + 1).map((e) => e.textContent));
    expect(cut, path).toEqual([]);
    // A spine's link still carries its title.
    await expect(page.locator(".shelf a").first()).toHaveAccessibleName(/^\w.*·/);
  }
});

test("the shelf card is no taller than its books need, and stands clear of what follows", async ({ page }) => {
  if (!CHART) return;
  await page.goto("/borrowed/", { waitUntil: "networkidle" });
  expect((await page.locator(".shelf").boundingBox())!.height).toBeLessThan(150);
  const gap = async (below: string) => (await page.locator(below).first().boundingBox())!.y - ((await page.locator(".shelf").boundingBox())!.y + (await page.locator(".shelf").boundingBox())!.height);
  expect(await gap("main h2, main h3, .notebook-list")).toBeGreaterThanOrEqual(16);
  await page.goto("/basics/01-outputs/", { waitUntil: "networkidle" });
  expect(await gap(".neighbours")).toBeGreaterThanOrEqual(16);
});
