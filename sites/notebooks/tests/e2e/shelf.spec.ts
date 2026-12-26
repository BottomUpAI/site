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

// Nathan, Dec 26: "looks like the binding titles have disappeared from the books". Short books had been left blank.
test("every book has its whole title lettered on its spine, none blank and none cut", async ({ page }) => {
  if (!CHART) return;
  for (const width of [1180, 390]) {
    await page.setViewportSize({ width, height: 820 });
    for (const path of ["/", "/basics/", "/basics/01-outputs/"]) {
      await page.goto(path, { waitUntil: "networkidle" });
      const bad = await page.locator(".shelf li").evaluateAll((els) => els.flatMap((li) => {
        const t = li.querySelector<HTMLElement>(".bk-t")!, r = document.createRange(); r.selectNodeContents(t);
        const book = li.querySelector("a")!.getBoundingClientRect(), leans = getComputedStyle(li.querySelector("a")!).transform !== "none";
        const lines = [...r.getClientRects()], seen = t.clientWidth > 8 && t.clientHeight > 20 && lines.length > 0;
        const cut = t.scrollHeight > t.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1 || (!leans && lines.some((l) => l.left < book.left || l.right > book.right || l.bottom > book.bottom));
        return seen && !cut ? [] : [`${t.textContent}: ${seen ? "cut" : "blank"}`];
      }));
      expect(bad, `${path} at ${width}`).toEqual([]);
      await expect(page.locator(".shelf a").first()).toHaveAccessibleName(/^\w.*·/);
    }
  }
});

test("the shelf card is no taller than its books need, and stands clear of what follows", async ({ page }) => {
  if (!CHART) return;
  await page.goto("/borrowed/", { waitUntil: "networkidle" });
  const tallest = Math.max(...(await page.locator(".shelf a").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))));
  expect((await page.locator(".shelf").boundingBox())!.height).toBeLessThan(tallest + 130);
  const gap = async (below: string) => (await page.locator(below).first().boundingBox())!.y - ((await page.locator(".shelf").boundingBox())!.y + (await page.locator(".shelf").boundingBox())!.height);
  expect(await gap("main h2, main h3, .notebook-list")).toBeGreaterThanOrEqual(16);
  await page.goto("/basics/01-outputs/", { waitUntil: "networkidle" });
  expect(await gap(".neighbours")).toBeGreaterThanOrEqual(16);
});
