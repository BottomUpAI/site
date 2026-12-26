// The weather map (/research/weather-map/): the sheet draws at a phone's, a tablet's and a desktop's width without pushing the page
// sideways; every request stays on this site (the page never asks a weather service); with no feed file it draws the saved day,
// and with one at FEED it draws that; with scripts off the still and the table of stations are there. No picture baselines yet:
// they are rendered in CI's container (pages.ts, visual: false).
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { FEED } from "../../src/research/weather-map/feed";

const PATH = "/research/weather-map/";
const still = JSON.parse(readFileSync(new URL("../../src/research/weather-map/still.json", import.meta.url), "utf8")) as { rows: unknown[] };

for (const width of [390, 820, 1440]) {
  test(`${width}px: the sheet draws, fits, and asks only this site`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
    const errors: string[] = [], outside: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => { if (!r.url().startsWith(baseURL!) && !r.url().startsWith("data:")) outside.push(r.url()); });
    await page.goto(PATH, { waitUntil: "networkidle" });
    await expect(page.locator(".wm")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
    await expect(page.locator(".wm .leaf svg")).toHaveCount(1);
    expect(errors).toEqual([]);
    expect(outside).toEqual([]);
    const { sw, cw, desk } = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
      desk: document.querySelector("#desk")!.getBoundingClientRect().toJSON() as DOMRect,
    }));
    expect(sw).toBeLessThanOrEqual(cw);
    expect(desk.left).toBeGreaterThanOrEqual(0);
    expect(desk.right).toBeLessThanOrEqual(cw + 0.5);
    expect(desk.height).toBeGreaterThan(300);
    // the site's header and footer keep their own look: the sheet's rules stop at .wm
    for (const sel of ["header", "footer"]) {
      const el = page.locator(sel).first();
      if (await el.count()) expect(await el.evaluate((e) => getComputedStyle(e).cursor)).not.toBe("grab");
    }
  });
}

test("with no feed file it draws the saved day; with one at FEED it draws that", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (r) => asked.push(new URL(r.url()).pathname));
  await page.goto(PATH, { waitUntil: "networkidle" });
  await expect(page.locator(".wm")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  expect(asked).toContain(`${FEED}today.json`);
  await expect(page.locator(".wm .leaf text.fresh").first()).toContainText("a saved day");

  // the saved day, served as the feed would serve it: the page reads it from FEED and says when it was read
  const day = JSON.parse(readFileSync(new URL("../../src/research/weather-map/day.json", import.meta.url), "utf8"));
  const last = day.hours.at(-1);
  day.feed = { newestObs: last, lastGoodAt: new Date(Date.parse(last) + 40 * 60e3).toISOString(), failed: [] };
  await page.route(`**${FEED}today.json`, (r) => r.fulfill({ json: day }));
  await page.route(`**${FEED}feed-status.json`, (r) => r.fulfill({ json: { ok: true, checkedAt: day.feed.lastGoodAt } }));
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator(".wm")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await expect(page.locator(".wm .leaf text.fresh").first()).toContainText("last read");
});

test("a sheet turns by its corner, and the arrow keys turn it only from the sheet's own controls", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(PATH, { waitUntil: "networkidle" });
  await expect(page.locator(".wm")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  const k = () => page.locator(".wm .leaf").first().getAttribute("data-k");
  await page.keyboard.press("ArrowLeft");
  expect(await k()).toBe("0");
  await page.locator("#back").click();
  await expect.poll(k).toBe("1");
  await page.locator("#fwd").focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(k).toBe("0");
});

test("scripts off: the still and the table of stations, and no desk", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL: baseURL!, javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(PATH, { waitUntil: "networkidle" });
  const img = page.locator(".wm-still img");
  await expect(img).toBeVisible();
  expect(await img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  expect((await img.getAttribute("alt"))!.length).toBeGreaterThan(200);
  await expect(page.locator("#desk")).toBeHidden();
  await expect(page.locator(".wm-figures tbody tr")).toHaveCount(still.rows.length);
  await context.close();
});

for (const colorScheme of ["light", "dark"] as const) {
  // axe runs as a script, so the scripts-off view is checked by opening the page's <noscript> parts in place
  test(`axe finds nothing, with the sheet and with the still view (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto(PATH, { waitUntil: "networkidle" });
    await expect(page.locator(".wm")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
    const axe = async () => (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
    expect(await axe(), "with the sheet").toEqual([]);
    await page.evaluate(() => {
      document.querySelector("#desk")?.remove();
      for (const n of document.querySelectorAll("noscript")) { const d = document.createElement("div"); d.innerHTML = n.textContent ?? ""; n.replaceWith(d); }
    });
    await expect(page.locator(".wm-still img")).toBeVisible();
    expect(await axe(), "the still view").toEqual([]);
  });
}

// Nathan, Dec 26: "it looks like the lower left corner might not be aligned correctly". It was drawn 260 px to the right of its button.
test("both turned corners are drawn in the corners of the desk, over their own buttons", async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.goto("/research/weather-map/");
  await page.locator("#back").click();
  await expect(page.locator("#fwd")).toBeVisible();
  await page.evaluate(() => (window as unknown as { __wp: { zoomAt(x: number, y: number, s: number): void } }).__wp.zoomAt(400, 300, 2));
  const at = await page.evaluate(() => {
    const box = (q: string) => document.querySelector(q)!.getBoundingClientRect(), d = box("#desk");
    return { left: [box("#fwd").left - d.left, box("#fwd svg").left - d.left], right: [d.right - box("#back").right, d.right - box("#back svg").right] };
  });
  for (const v of [...at.left, ...at.right]) expect(Math.abs(v)).toBeLessThan(2);
});
