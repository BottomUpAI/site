import { expect, test } from "@playwright/test";

test("a printed notebook shows where every external link goes, and hides the nav", async ({ page }) => {
  await page.emulateMedia({ media: "print" });
  await page.goto("/borrowed/tutorial/", { waitUntil: "networkidle" });
  await expect(page.locator(".site-nav")).toBeHidden();
  const afters = await page.locator('main a[href^="https://"]').evaluateAll((links) =>
    links.map((a) => ({ href: a.getAttribute("href"), after: getComputedStyle(a, "::after").content })),
  );
  expect(afters.length).toBeGreaterThan(0);
  for (const { href, after } of afters) {
    expect(after).toContain(href);
  }
});

// Paper does not scroll: a wide box prints whole, without the screen's fade over its last 3rem.
test("a printed notebook's wide boxes have no fade", async ({ page }) => {
  await page.goto("/basics/01-outputs/", { waitUntil: "networkidle" });
  const masks = () => page.locator("pre.output, pre.astro-code").evaluateAll((els) => els.map((e) => getComputedStyle(e).maskImage));
  expect(await masks()).toContainEqual(expect.stringContaining("gradient")); // on screen the fade is there, so the check below says something
  await page.emulateMedia({ media: "print" });
  expect(new Set(await masks())).toEqual(new Set(["none"]));
});
