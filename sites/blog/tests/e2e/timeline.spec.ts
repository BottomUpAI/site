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

test("the list runs newest first, eras and entries alike", async ({ page }) => {
  await page.goto(PATH, { waitUntil: "networkidle" });
  const years = await page.locator(".tl .era h3 .era-years").allTextContents();
  expect(years[0]).toBe("2026");
  expect(years.at(-1)).toBe("2019 to 2022");
  const dates = await page.locator(".tl li.k time").evaluateAll((els) => els.map((el) => el.getAttribute("datetime")!));
  // Each entry starts no later than the one above it (comparing as far as both are precise).
  for (let i = 1; i < dates.length; i++) {
    const n = Math.min(dates[i - 1]!.length, dates[i]!.length);
    expect(dates[i]!.slice(0, n) <= dates[i - 1]!.slice(0, n), `${dates[i]} after ${dates[i - 1]}`).toBe(true);
  }
});

test("on a phone the timeline keeps the page's right margin, and a year scrolled under the kinds' names is hidden, not cut", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto(PATH, { waitUntil: "networkidle" });
  await page.locator(".tl .summary").scrollIntoViewIfNeeded();
  const fit = await page.evaluate(() => {
    const tl = document.querySelector(".tl")!.getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(document.documentElement).fontSize) * 1.5; // --page-pad-end, 1.5rem
    const corner = document.querySelector(".tl .years td")!.getBoundingClientRect();
    const hit = document.elementFromPoint(corner.left + 4, corner.top + corner.height / 2);
    const summary = document.querySelector(".tl .summary")!;
    return { gap: innerWidth - tl.right, pad, scrolls: summary.scrollWidth > summary.clientWidth, hit: hit?.tagName };
  });
  expect(fit.gap).toBeGreaterThanOrEqual(fit.pad - 1);
  expect(fit.scrolls).toBe(true);
  expect(fit.hit).toBe("TD");
  // scrolled sideways (on the narrowest phone, where the years run well past the box; it reads right to left, so it opens on the
  // newest and scrolls left to the oldest), the heads' corner stays at the box's left edge, over the years that pass under it
  await page.setViewportSize({ width: 320, height: 900 });
  const moved = await page.evaluate(async () => {
    const summary = document.querySelector<HTMLElement>(".tl .summary")!;
    const corner = document.querySelector(".tl .years td")!;
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const range = summary.scrollWidth - summary.clientWidth;
    const at = [];
    for (const left of [-range, -range / 2, 0]) {
      summary.scrollTo({ left, behavior: "instant" });
      await frame();
      const c = corner.getBoundingClientRect();
      const hit = document.elementFromPoint(c.left + 4, c.top + c.height / 2);
      at.push({ left: summary.scrollLeft, x: c.left - summary.getBoundingClientRect().left - summary.clientLeft, hit: hit === corner });
    }
    return { range, at };
  });
  expect(moved.range).toBeGreaterThan(100);
  expect(Math.abs(moved.at[0]!.left - moved.at[2]!.left)).toBeGreaterThan(100);
  for (const a of moved.at) {
    expect(Math.abs(a.x), JSON.stringify(a)).toBeLessThan(1);
    expect(a.hit, JSON.stringify(a)).toBe(true);
  }
});
