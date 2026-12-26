import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// /builds/, the wall (src/wall, docs/builds-wall.md): every thing a link with no script, no sideways scroll, axe clean in both
// schemes, the touch rule (first tap wakes, second opens), the live drawings loaded only near the screen, never ticking under
// reduced motion, and no layout shift. The pictures are visual.spec.ts's (its baselines only match in CI's container).
const thingsIn = (page: Page) => page.locator(".wall a.thing");

test("with JavaScript off, every thing is a link, the drawers open, and the build's line is in the text", async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto("/builds/");
  await expect(page.locator("h1")).toHaveText("Builds");
  const n = await thingsIn(page).count();
  expect(n).toBeGreaterThan(5);
  for (const href of await thingsIn(page).evaluateAll((as) => as.map((a) => a.getAttribute("href")))) expect(href).toMatch(/^https:\/\//);
  // the things in a shut drawer are reached by opening it, from the keyboard
  const drawer = page.locator("details.drawer").first();
  await drawer.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(drawer).toHaveAttribute("open", "");
  await expect(drawer.locator("a.thing").first()).toBeVisible();
  await expect(page.locator(".wall .slip .line").first()).toHaveText(/\S/);
  await ctx.close();
});

for (const width of [390, 820, 1440]) {
  test(`no sideways scroll at ${width}, nothing from another origin, no console error`, async ({ page }) => {
    const remote: string[] = [], errors: string[] = [];
    page.on("request", (r) => { if (!r.url().startsWith("http://localhost")) remote.push(r.url()); });
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/builds/", { waitUntil: "networkidle" });
    for (let y = 0; y < 6000; y += 500) await page.evaluate((y) => scrollTo(0, y), y);
    await page.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(remote).toEqual([]);
    expect(errors).toEqual([]);
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`no axe violations, ${colorScheme}, with the drawers open`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/builds/", { waitUntil: "networkidle" });
    await page.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(r.violations).toEqual([]);
  });
}

test("a thing wakes on hover and on focus, and its slip shows", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/builds/", { waitUntil: "networkidle" });
  const a = page.locator(".wall a.thing:has(.slip)").first();
  await a.hover();
  await expect(a).toHaveClass(/\bon\b/);
  await expect(a.locator(".slip")).toHaveCSS("opacity", "1");
  await page.mouse.move(0, 0);
  await expect(a).not.toHaveClass(/\bon\b/);
  await a.focus();
  await expect(a).toHaveClass(/\bon\b/);
});

test.describe("by touch", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 800 } });
  test("the first tap wakes a thing, the second opens it", async ({ page }) => {
    await page.goto("/builds/", { waitUntil: "networkidle" });
    const a = page.locator(".wall .tL a.thing").first();
    const href = (await a.getAttribute("href"))!;
    await page.route(href + "**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<title>opened</title>" }));
    await a.scrollIntoViewIfNeeded();
    await a.tap();
    await expect(page).toHaveURL(/\/builds\/$/);
    await expect(a).toHaveClass(/\bon\b/);
    await a.tap();
    await expect(page).toHaveURL(href);
  });
});

test("the live drawings load only near the screen; under reduced motion nothing ticks", async ({ page }) => {
  const loaded: string[] = [];
  page.on("request", (r) => { if (/\/_astro\/(live|art-)[^/]*\.js$/.test(r.url())) loaded.push(r.url()); });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/builds/", { waitUntil: "networkidle" });
  // the gauge is the first large thing: drawn again with the browser's time once its file has loaded
  await expect.poll(() => loaded.some((u) => /live\./.test(u))).toBe(true);
  expect(await page.locator(".signboard").evaluate((e) => getComputedStyle(e).animationName)).toBe("none");
  expect(await page.locator(".wall .lamp").evaluate((e) => getComputedStyle(e).animationName)).toBe("none");
  // no animation frame is asked for once the page is still
  const frames = await page.evaluate(() => new Promise<number>((done) => {
    let n = 0; const orig = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => { n++; return orig(cb); };
    setTimeout(() => done(n), 1500);
  }));
  expect(frames).toBe(0);
});

test("the page does not shift as it loads and wakes (CLS under 0.02)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.addInitScript(() => {
    (window as unknown as { cls: number }).cls = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) (window as unknown as { cls: number }).cls += e.value; }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("/builds/", { waitUntil: "networkidle" });
  for (let y = 0; y < 4000; y += 400) { await page.evaluate((y) => scrollTo(0, y), y); await page.waitForTimeout(50); }
  expect(await page.evaluate(() => (window as unknown as { cls: number }).cls)).toBeLessThan(0.02);
});
