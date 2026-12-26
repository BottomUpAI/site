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

// The fade is a mask, and a mask cuts everything outside the box: the focus ring (2px, 2px off the box) with it. A focused box
// drops its fade, so the ring is painted all round, the right edge (where the fade is) included: read from the page's own pixels.
test("notebook-outputs: a wide box with the keyboard's focus shows its whole focus ring", async ({ page }) => {
  await page.goto("/basics/01-outputs/", { waitUntil: "networkidle" });
  const wide = page.locator("pre.output").filter({ hasText: "wide wide" });
  await wide.scrollIntoViewIfNeeded();
  await wide.evaluate((e) => e.scrollTo({ left: 0 }));
  await wide.focus();
  expect(await wide.evaluate((e) => e.matches(":focus-visible"))).toBe(true);
  const ring = await wide.evaluate((e) => {
    const s = getComputedStyle(e);
    return { mask: s.maskImage, style: s.outlineStyle, width: parseFloat(s.outlineWidth), offset: parseFloat(s.outlineOffset), color: s.outlineColor };
  });
  expect(ring.style).toBe("solid");
  expect(ring.width).toBeGreaterThanOrEqual(2);
  expect(ring.offset).toBeGreaterThanOrEqual(0);
  expect(ring.mask).toBe("none");
  const box = (await wide.boundingBox())!;
  // a strip across the ring on each side, just outside the box
  const d = ring.offset + ring.width / 2;
  const spots = [
    { x: box.x + box.width + d, y: box.y + box.height / 2 },
    { x: box.x - d, y: box.y + box.height / 2 },
    { x: box.x + box.width / 2, y: box.y - d },
    { x: box.x + box.width - 8, y: box.y + box.height + d },
  ];
  const png = (await page.screenshot()).toString("base64");
  const px = await page.evaluate(async ({ png, spots }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext("2d")!;
    g.drawImage(img, 0, 0);
    const k = img.width / window.innerWidth;
    return spots.map(({ x, y }) => [...g.getImageData(Math.floor(x * k), Math.floor(y * k), 1, 1).data.slice(0, 3)]);
  }, { png, spots });
  const want = ring.color.match(/\d+(\.\d+)?/g)!.slice(0, 3).map(Number);
  for (const [i, p] of px.entries()) expect(Math.max(...p.map((v, j) => Math.abs(v - want[j]!))), `side ${i}: ${p} vs ${want}`).toBeLessThan(40);
});
