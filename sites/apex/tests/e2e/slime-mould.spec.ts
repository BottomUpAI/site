// The slime mould (/wardian-case/slime-mould/): the model runs on the processor and is painted live; flakes are buttons; the page asks nothing of any other
// host; with no script, with reduced motion or with no graphics chip it is still worth looking at. The physics is tests/unit/wardian-mould.test.ts.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const PAGE = "/wardian-case/slime-mould/";
type WM = { m: { ticks: number; lamp: number }; flakes: { x: number; y: number }[]; step(n: number): void; draw(): void; painter: string };
declare global { interface Window { __wm: WM } }
const flakeBtns = (page: Page) => page.locator(".wm-flake");

test("the mould grows in the dish, and only this site is asked for anything", async ({ page }) => {
  const hosts = new Set<string>(); const errors: string[] = [];
  page.on("request", (r) => hosts.add(new URL(r.url()).host)); page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(PAGE + "?wctest");
  await expect(page.locator("canvas.wc-canvas")).toBeVisible();
  const before = await page.locator("canvas.wc-canvas").screenshot();
  await expect.poll(async () => +(await page.locator("[data-tray]").getAttribute("data-ticks") ?? 0), { timeout: 60_000 }).toBeGreaterThan(30);
  expect((await page.locator("canvas.wc-canvas").screenshot()).equals(before)).toBe(false);
  expect(await page.evaluate(() => window.__wm.painter)).toBe("gl");
  expect([...hosts]).toEqual([new URL(page.url()).host]); expect(errors).toEqual([]);
});

test("a flake can be put down, moved and lifted out with the keyboard alone, and is named", async ({ page }) => {
  await page.goto(PAGE + "?wctest&hold");
  await expect(flakeBtns(page)).toHaveCount(3);
  await expect(flakeBtns(page).first()).toHaveAttribute("aria-label", /^Oat flake 1, the .* of the dish$/);
  await page.getByRole("button", { name: "Put down a flake" }).focus(); await page.keyboard.press("Enter");
  await expect(flakeBtns(page)).toHaveCount(4);
  const fourth = flakeBtns(page).nth(3); await expect(fourth).toBeFocused(); await expect(fourth).toHaveAttribute("aria-label", /^Oat flake 4, /);
  const x0 = (await page.evaluate(() => window.__wm.flakes[3]!.x));
  await page.keyboard.press("ArrowRight"); await page.keyboard.press("Shift+ArrowRight");
  expect(await page.evaluate(() => window.__wm.flakes[3]!.x)).toBeGreaterThan(x0 + 20);
  await expect(page.locator("[data-live]")).toContainText("Oat flake 4");
  await page.keyboard.press("Delete");
  await expect(flakeBtns(page)).toHaveCount(3); await expect(page.locator("[data-live]")).toContainText("lifted out");
  for (let i = 0; i < 5; i++) await page.getByRole("button", { name: "Put down a flake" }).click();
  await expect(flakeBtns(page)).toHaveCount(8); await expect(page.getByRole("button", { name: "Put down a flake" })).toBeDisabled();
});

test("a pointer drags a flake, a tap on the agar puts one down, and a flake dragged off the dish is lifted out", async ({ page }) => {
  await page.goto(PAGE + "?wctest&hold");
  const canvas = (await page.locator("canvas.wc-canvas").boundingBox())!, f = flakeBtns(page).first(), b = (await f.boundingBox())!;
  const before = await page.evaluate(() => ({ ...window.__wm.flakes[0]! }));
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(canvas.x + canvas.width * 0.5, canvas.y + canvas.height * 0.62, { steps: 5 }); await page.mouse.up();
  const after = await page.evaluate(() => ({ ...window.__wm.flakes[0]! }));
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(30);
  await page.locator("canvas.wc-canvas").click({ position: { x: canvas.width * 0.78, y: canvas.height * 0.25 } });
  await expect(flakeBtns(page)).toHaveCount(4);
  const g = (await flakeBtns(page).nth(1).boundingBox())!;
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await page.mouse.down(); await page.mouse.move(canvas.x + 2, canvas.y + canvas.height / 2, { steps: 5 }); await page.mouse.up();
  await expect(flakeBtns(page)).toHaveCount(3);
});

test("the lamp is a button that says whether it is on, and the mould's light follows it", async ({ page }) => {
  await page.goto(PAGE + "?wctest&hold");
  const lamp = page.getByRole("button", { name: "Lamp" });
  await expect(lamp).toHaveAttribute("aria-pressed", "false"); await lamp.click(); await expect(lamp).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-live]")).toContainText("lamp is on"); await lamp.click(); await expect(page.locator("[data-live]")).toContainText("lamp is off");
});

test("Pause stops the mould, and Carry on lets it go again; Start again begins a new one", async ({ page }) => {
  await page.goto(PAGE + "?wctest");
  const at = async () => +(await page.locator("[data-tray]").getAttribute("data-ticks") ?? 0);
  await expect.poll(at, { timeout: 60_000 }).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Pause" }).click(); await page.waitForTimeout(500); const a = await at(); await page.waitForTimeout(2500);
  expect(await at()).toBe(a);
  await page.getByRole("button", { name: "Carry on" }).click(); await expect.poll(at, { timeout: 60_000 }).toBeGreaterThan(a);
  await page.getByRole("button", { name: "Start again" }).click(); await expect(page.locator("[data-live]")).toContainText("Started again");
  await expect.poll(async () => (await page.evaluate(() => window.__wm.m.ticks)) < a, { timeout: 20_000 }).toBe(true);
});

test("nothing is computed while the tray is off the screen", async ({ page }) => {
  await page.goto(PAGE + "?wctest");
  await expect.poll(async () => +(await page.locator("[data-tray]").getAttribute("data-ticks") ?? 0), { timeout: 60_000 }).toBeGreaterThan(0);
  await page.locator("[data-tray]").evaluate((e) => { (e as HTMLElement).style.marginBottom = "4000px"; }); await page.evaluate(() => window.scrollTo(0, 99999));
  await page.waitForTimeout(1500); const a = await page.locator("[data-tray]").getAttribute("data-ticks"); await page.waitForTimeout(4000);
  expect(await page.locator("[data-tray]").getAttribute("data-ticks")).toBe(a);
});

test("a finger on the tray's edge scrolls the page: only a flake takes the touch, and none sits near the edge", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(PAGE + "?wctest&hold");
  const touch = (sel: string) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).touchAction);
  expect(await touch("[data-tray]")).toMatch(/pan-y/); expect(await touch(".wm-flake")).toBe("none");
  const tray = (await page.locator("canvas.wc-canvas").boundingBox())!;
  for (const b of await flakeBtns(page).all()) { const r = (await b.boundingBox())!; expect(Math.min(r.x - tray.x, r.y - tray.y, tray.x + tray.width - r.x - r.width, tray.y + tray.height - r.y - r.height)).toBeGreaterThan(12); }
  // the corners of the tray, which are not the dish, belong to the canvas, so the page scrolls from there
  for (const [fx, fy] of [[0.02, 0.02], [0.98, 0.02], [0.02, 0.98], [0.98, 0.98], [0.5, 0.01]] as const) {
    expect(await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.tagName, [tray.x + tray.width * fx, tray.y + tray.height * fy])).toBe("CANVAS");
  }
});

test("on a 390-pixel phone the dish and its buttons are on the first screen together, with no sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto(PAGE + "?wctest&hold");
  const tray = (await page.locator("[data-tray]").boundingBox())!, last = (await page.getByRole("button", { name: "Pause" }).boundingBox())!;
  expect(tray.height).toBeGreaterThan(230); expect(last.y + last.height).toBeLessThanOrEqual(664);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  for (const b of await page.locator(".wm-hands button").all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(40);
});

test("at 390, 744, 820, 1180 and 1440 the dish is whole on the screen, not small and never wider than the page, dark and light", async ({ page }) => {
  for (const scheme of ["dark", "light"] as const) for (const w of [390, 744, 820, 1180, 1440]) {
    await page.emulateMedia({ colorScheme: scheme }); await page.setViewportSize({ width: w, height: 900 }); await page.goto(PAGE + "?wctest&hold");
    const t = (await page.locator("canvas.wc-canvas").boundingBox())!;
    expect(Math.min(t.width, t.height), `${w} ${scheme}`).toBeGreaterThan(230); expect(t.x).toBeGreaterThanOrEqual(0); expect(t.x + t.width).toBeLessThanOrEqual(w);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w} ${scheme}`).toBe(true);
  }
});

test.describe("no scripts", () => {
  test.use({ javaScriptEnabled: false });
  test("one still with alt text, and no controls", async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator(".wc img")).toHaveCount(1); expect((await page.locator(".wc img").getAttribute("alt"))!.length).toBeGreaterThan(60);
    await expect(page.getByRole("button")).toHaveCount(0); await expect(page.locator("[data-card]")).toContainText("Put in:"); await expect(page.locator("[data-card]")).toContainText("Came out:");
  });
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("a complete still, and no canvas, flake or button", async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator("canvas")).toHaveCount(0); await expect(page.locator(".wc img")).toBeVisible(); await expect(page.locator(".wm-flake")).toHaveCount(0); await expect(page.getByRole("button")).toHaveCount(0);
  });
});

test("with no WebGL2 the 2D painter draws the same mould, live", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, t: string, ...a: unknown[]) { return t === "webgl2" ? null : (g as (...x: unknown[]) => unknown).call(this, t, ...a); } as typeof g; });
  await page.goto(PAGE + "?wctest");
  await expect(page.locator("canvas.wc-canvas")).toBeVisible(); expect(await page.evaluate(() => window.__wm.painter)).toBe("flat");
  const a = await page.locator("canvas.wc-canvas").screenshot(); await page.evaluate(() => { window.__wm.step(600); window.__wm.draw(); });
  expect((await page.locator("canvas.wc-canvas").screenshot()).equals(a)).toBe(false);
  expect(errors).toEqual([]);
});

// this browser has no graphics chip, so without ?wctest it is the visitor the painter is for
test("a browser that would draw it on the processor gets the painter, and the page stays usable", async ({ page }) => {
  await page.goto(PAGE);
  await expect(page.locator("canvas.wc-canvas")).toBeVisible(); expect(await page.evaluate(() => (window as unknown as { __wm?: unknown }).__wm)).toBeUndefined();
  const frames = await page.evaluate(() => new Promise<number>((ok) => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t > 2000) ok(n); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
  expect(frames).toBeGreaterThan(30);
});

test("when the graphics chip lets go, the still stands in, and the mould is drawn again when it returns", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(PAGE + "?wctest&hold");
  await page.evaluate(() => { const c = document.querySelector("canvas.wc-canvas") as HTMLCanvasElement; const w = window as unknown as { lose: WEBGL_lose_context }; w.lose = (c.getContext("webgl2") as WebGL2RenderingContext).getExtension("WEBGL_lose_context")!; w.lose.loseContext(); });
  await expect(page.locator("[data-tray] img")).toBeVisible(); await expect(page.locator("canvas.wc-canvas")).toBeHidden();
  await page.evaluate(() => (window as unknown as { lose: WEBGL_lose_context }).lose.restoreContext());
  await expect(page.locator("canvas.wc-canvas")).toBeVisible(); await expect(page.locator("[data-tray] img")).toBeHidden();
  expect(errors).toEqual([]);
});

test("the live page: no axe violations", async ({ page }) => {
  await page.goto(PAGE + "?wctest&hold");
  await expect(page.locator("canvas.wc-canvas")).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations).toEqual([]);
});
