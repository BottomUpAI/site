// The crystals (/wardian-case/crystals/): the specimen is computed live and painted, the lever and the drawers work from the keyboard,
// the page asks nothing of any other host, and with no script or with reduced motion it is a complete still.
import { expect, test } from "@playwright/test";

const PAGE = "/wardian-case/crystals/";
const painted = (page: import("@playwright/test").Page) => page.evaluate(() => {
  const c = document.querySelector<HTMLCanvasElement>("canvas.wc-canvas"); if (!c) return -1;
  const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] === 255) n++; return n;
});

test("a crystal grows in the tray, and only this site is asked for anything", async ({ page }) => {
  const hosts = new Set<string>(); const errors: string[] = [];
  page.on("request", (r) => hosts.add(new URL(r.url()).host)); page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(PAGE);
  await expect(page.locator("canvas.wc-canvas")).toBeVisible();
  const a = await painted(page); await page.waitForTimeout(2500); const b = await painted(page);
  expect(b).toBeGreaterThan(a);
  expect(await page.locator("[data-tray]").getAttribute("data-progress")).not.toBe("0");
  expect([...hosts]).toEqual([new URL(page.url()).host]);
  expect(errors).toEqual([]);
});

test("the drawers change the specimen, and the lever can be moved with the keyboard", async ({ page }) => {
  await page.goto(PAGE);
  await page.getByRole("button", { name: "Copper" }).click();
  await expect(page.getByRole("button", { name: "Copper" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-tray]")).toHaveAttribute("data-mineral", "copper");
  await expect(page.locator("[data-card]")).toContainText("Put in:");
  const lever = page.getByRole("slider");
  await lever.focus(); await page.keyboard.press("End");
  expect(await lever.inputValue()).toBe("1000");
  await expect(lever).toHaveAttribute("aria-valuetext", /fast, branches/);
  await page.keyboard.press("Home");
  await expect(lever).toHaveAttribute("aria-valuetext", /slow, flat faces/);
});

test("left alone the lever rises by itself as the crystal grows", async ({ page }) => {
  await page.goto(PAGE + "?drawer=bismuth");
  const first = +(await page.getByRole("slider").inputValue());
  await page.waitForTimeout(6000);
  expect(+(await page.getByRole("slider").inputValue())).toBeGreaterThan(first);
});

test("nothing is computed while the tray is off the screen", async ({ page }) => {
  await page.goto(PAGE + "?drawer=bismuth");
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.scrollTo(0, 99999)); await page.locator("[data-tray]").evaluate((e) => { (e as HTMLElement).style.marginBottom = "4000px"; }); await page.evaluate(() => window.scrollTo(0, 99999));
  await page.waitForTimeout(800);
  const a = await page.locator("[data-tray]").getAttribute("data-progress"); await page.waitForTimeout(2500);
  expect(await page.locator("[data-tray]").getAttribute("data-progress")).toBe(a);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("a complete still, and no canvas", async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(page.locator("[data-tray] img")).toBeVisible();
    await expect(page.getByRole("slider")).toBeHidden();
    await page.getByRole("button", { name: "Quartz" }).click();
    await expect(page.locator("[data-tray] img")).toHaveAttribute("alt", /quartz/i);
  });
});

test.describe("no scripts", () => {
  test.use({ javaScriptEnabled: false });
  test("the stills of all four drawers, with alt text", async ({ page }) => {
    await page.goto(PAGE);
    const imgs = page.locator(".wc img");
    await expect(imgs).toHaveCount(4);
    for (const img of await imgs.all()) expect((await img.getAttribute("alt"))!.length).toBeGreaterThan(40);
    await expect(page.getByRole("slider")).toHaveCount(0);
  });
});

test("the case and its crystals are on the phone's width without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const p of ["/wardian-case/", PAGE]) { await page.goto(p); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); }
});
