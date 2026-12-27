// The crystals (/wardian-case/crystals/): the specimen is computed live and painted, the lever and the drawers work from the keyboard,
// the page asks nothing of any other host, and with no script or with reduced motion it is a complete still.
import { expect, test } from "@playwright/test";

const PAGE = "/wardian-case/crystals/";

test("a crystal grows in the tray, and only this site is asked for anything", async ({ page }) => {
  const hosts = new Set<string>(); const errors: string[] = [];
  page.on("request", (r) => hosts.add(new URL(r.url()).host)); page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(PAGE + "?drawer=copper&wctest&L=96");
  await expect(page.locator("canvas.wc-canvas")).toBeVisible();
  const before = await page.locator("canvas.wc-canvas").screenshot();
  await expect.poll(async () => +(await page.locator("[data-tray]").getAttribute("data-progress") ?? 0), { timeout: 60_000 }).toBeGreaterThan(0);
  expect((await page.locator("canvas.wc-canvas").screenshot()).equals(before)).toBe(false);
  expect([...hosts]).toEqual([new URL(page.url()).host]);
  expect(errors).toEqual([]);
});

test("the drawers change the specimen, and the lever can be moved with the keyboard", async ({ page }) => {
  await page.goto(PAGE + "?wctest&hold");   // the clock held: this test is about the controls
  await page.getByRole("button", { name: "Copper" }).click();
  await expect(page.getByRole("button", { name: "Copper" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-tray]")).toHaveAttribute("data-mineral", "copper");
  await expect(page.locator("[data-card]")).toContainText("Put in:");
  const lever = page.getByRole("slider");
  await lever.focus(); await page.keyboard.press("End");
  expect(await lever.inputValue()).toBe("1000");
  await expect(lever).toHaveAttribute("aria-valuetext", /fast, a fern/);
  await page.keyboard.press("Home");
  await expect(lever).toHaveAttribute("aria-valuetext", /slow, a stub/);
});

test("left alone the lever rises by itself as the crystal grows", async ({ page }) => {
  await page.goto(PAGE + "?drawer=copper&wctest&L=96");
  const first = +(await page.getByRole("slider").inputValue());
  await expect.poll(async () => +(await page.getByRole("slider").inputValue()), { timeout: 90_000 }).toBeGreaterThan(first);
});

test("nothing is computed while the tray is off the screen", async ({ page }) => {
  test.setTimeout(90_000);   // software drawing is slow
  await page.goto(PAGE + "?drawer=copper&wctest&L=96");
  await expect.poll(async () => +(await page.locator("[data-tray]").getAttribute("data-progress") ?? 0), { timeout: 60_000 }).toBeGreaterThan(0);
  await page.evaluate(() => window.scrollTo(0, 99999)); await page.locator("[data-tray]").evaluate((e) => { (e as HTMLElement).style.marginBottom = "4000px"; }); await page.evaluate(() => window.scrollTo(0, 99999));
  await page.waitForTimeout(800);
  await page.waitForTimeout(3000); const a = await page.locator("[data-tray]").getAttribute("data-progress"); await page.waitForTimeout(6000);
  expect(await page.locator("[data-tray]").getAttribute("data-progress")).toBe(a);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("a complete still, and no canvas", async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(page.locator("[data-tray] img")).toBeVisible();
    await expect(page.getByRole("slider")).toBeHidden();
    await page.getByRole("button", { name: "Bismuth" }).click();
    await expect(page.locator("[data-tray] img")).toHaveAttribute("alt", /bismuth/i);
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

test("on a 390-pixel phone the specimen and the lever are on the first screen together", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });   // an iPhone's Safari with its bars up
  await page.goto(PAGE + "?wctest&hold");
  const tray = (await page.locator("[data-tray]").boundingBox())!, lever = (await page.getByRole("slider").boundingBox())!;
  expect(tray.y + tray.height).toBeLessThanOrEqual(664); expect(lever.y + lever.height).toBeLessThanOrEqual(664);
  expect(tray.height).toBeGreaterThan(230);
});

test("the case and its crystals are on the phone's width without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const p of ["/wardian-case/", PAGE]) { await page.goto(p); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); }
});

test("with no WebGL2 the first round's painter takes over, and offers only the drawers it has (no quartz)", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, t: string, ...a: unknown[]) { return t === "webgl2" ? null : (g as (...x: unknown[]) => unknown).call(this, t, ...a); } as typeof g; });
  await page.goto(PAGE);
  await expect(page.getByRole("button", { name: "Quartz" })).toHaveCount(0);
  await page.getByRole("button", { name: "Copper" }).click();
  await expect(page.getByRole("button", { name: "Copper" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("canvas.wc-canvas")).toBeVisible();
  expect(errors).toEqual([]);
});
