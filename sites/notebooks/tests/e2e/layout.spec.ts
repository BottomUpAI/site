import { expect, test } from "@playwright/test";
import { PAGES } from "./pages";

test.use({ viewport: { width: 320, height: 640 } });

for (const { name, path } of PAGES) {
  test(`${name}: no horizontal scroll at 320px`, async ({ page }) => {
    await page.goto(path, { waitUntil: "networkidle" });
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  });
}

// Titles, descriptions and prose come from notebooks, some of them other
// people's, so they may hold tokens the fixtures don't: URLs, email addresses,
// long compound words. Inject them into every text element and check the page
// still fits. (Code and outputs scroll inside their own boxes.)
const LONG_TOKENS =
  " https://arxiv.org/abs/2507.01413v2/supplementary/collusion-double-auction-traces " +
  "nathan.douglas.longer.address@bottomuplabs.ai " +
  "Rechtsschutzversicherungsgesellschaftenzusammenschluss ";

for (const { name, path } of PAGES) {
  test(`${name}: long URLs, emails and words wrap at 320px`, async ({ page }) => {
    await page.goto(path, { waitUntil: "networkidle" });
    const { scrollWidth, clientWidth } = await page.evaluate((tokens) => {
      for (const el of document.querySelectorAll("h1, h2, h3, p, li, td, th, summary, main a, .notebook-list span")) {
        if (el.closest("pre") === null) el.append(document.createTextNode(tokens));
      }
      return {
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      };
    }, LONG_TOKENS);
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  });
}

// A wide line scrolls inside its box: the box can take the keyboard's focus, and its edge fades where more lies beyond
// (a scroll-driven fade), and not at all on a box that fits.
test("notebook-outputs: a box with a wider line fades at the edge where it scrolls on", async ({ page }) => {
  await page.goto("/basics/01-outputs/", { waitUntil: "networkidle" });
  const boxes = await page.locator("pre.output, pre.astro-code").evaluateAll((els) =>
    els.map((e) => ({ wide: e.scrollWidth > e.clientWidth, focusable: e.tabIndex === 0, right: getComputedStyle(e).getPropertyValue("--fade-r") })),
  );
  expect(boxes.some((b) => b.wide)).toBe(true);
  for (const b of boxes) {
    expect(b.focusable).toBe(true);
    expect(b.right === "0px").toBe(!b.wide);
  }
  const wide = page.locator("pre.output").filter({ hasText: "wide wide" });
  await wide.evaluate((e) => e.scrollTo({ left: e.scrollWidth }));
  await expect.poll(() => wide.evaluate((e) => getComputedStyle(e).getPropertyValue("--fade-r"))).toBe("0px");
});
