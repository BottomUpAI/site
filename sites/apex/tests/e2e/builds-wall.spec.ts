import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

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
  // [woken, armed]; set low on the screen, out of the middle band, a thing is asleep until it is tapped
  const state = (a: Locator) => a.evaluate((e) => [e.classList.contains("on"), !!(e as HTMLElement & { wallArmed?: boolean }).wallArmed]);
  const low = (a: Locator) => a.evaluate((e) => e.scrollIntoView({ block: "end" }));
  const opened = async (page: Page) => {
    const went: string[] = [];
    await page.route(/^https:/, (r) => { went.push(r.request().url()); return r.fulfill({ status: 200, contentType: "text/html", body: "<title>opened</title>" }); });
    return went;
  };

  test("the first tap wakes a thing (said out of sight), the second opens it", async ({ page }) => {
    await page.goto("/builds/", { waitUntil: "networkidle" });
    const a = page.locator(".wall .tL a.thing").last();
    const href = (await a.getAttribute("href"))!;
    await page.route(href + "**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<title>opened</title>" }));
    await low(a); await page.waitForTimeout(400);
    expect(await state(a)).toEqual([false, false]);
    await a.tap();
    await expect(page).toHaveURL(/\/builds\/$/);
    expect(await state(a)).toEqual([true, true]);
    const live = page.locator(".wall [aria-live]");
    await expect(live).toHaveText("Tap again to open");
    expect(await live.evaluate((e) => { const r = e.getBoundingClientRect(); return r.width <= 1 && r.height <= 1; })).toBe(true);
    await a.tap();
    await expect(page).toHaveURL(href);
  });

  test("an armed thing sleeps when it is scrolled away or the page is left; a single tap on return only wakes it", async ({ page }) => {
    await page.goto("/builds/", { waitUntil: "networkidle" });
    const went = await opened(page);
    const a = page.locator(".wall .tL a.thing").last();
    await low(a); await page.waitForTimeout(300);
    await a.tap();
    expect(await state(a)).toEqual([true, true]);
    await page.evaluate(() => scrollBy(0, 2500)); await page.waitForTimeout(300);
    expect(await state(a)).toEqual([false, false]);
    await low(a); await page.waitForTimeout(300);
    await a.tap(); await page.waitForTimeout(200);
    expect(went).toEqual([]);
    await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide")));
    expect(await state(a)).toEqual([false, false]);
    await a.tap(); await page.waitForTimeout(200);
    expect(went).toEqual([]);
    // the opening tap clears the arming (with the navigation held back)
    await a.evaluate((e) => e.addEventListener("click", (ev) => ev.preventDefault()));
    await a.tap(); await page.waitForTimeout(200);
    expect(await state(a)).toEqual([true, false]);
  });

  test("a screen reader's activation opens at once: a tap on the thing that had focus, or a click with no pointer", async ({ page }) => {
    await page.goto("/builds/", { waitUntil: "networkidle" });
    const went = await opened(page);
    const a = page.locator(".wall .tL a.thing").last(), b = page.locator(".wall .tL a.thing").nth(1);
    await a.focus(); await low(a); await page.waitForTimeout(200);
    await a.tap();
    await expect.poll(() => went.length).toBe(1);
    await page.waitForURL(/^https:/);
    await page.goto("/builds/", { waitUntil: "networkidle" });
    await b.evaluate((e) => (e as HTMLElement).click());
    await expect.poll(() => went.length).toBe(2);
  });
});

test("a drawer: shut, nothing in it is a tab stop; by the mouse its front holds still and its tray comes after it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/builds/", { waitUntil: "networkidle" });
  const drawer = page.locator("details.drawer").first(), pull = drawer.locator("summary");
  expect(await drawer.locator(".tray").evaluate((e) => getComputedStyle(e).display)).toBe("none");
  const n = await page.evaluate(() => document.querySelectorAll(".wall .thing, .wall .pull").length);
  const stops: string[] = [];
  // from the first thing on the wall, Tab past every thing and front there is
  await page.locator(".wall .thing").first().focus();
  for (let i = 0; i < n + 4; i++) {
    await page.keyboard.press("Tab");
    stops.push(await page.evaluate(() => (document.activeElement?.closest("details.drawer:not([open]) .tray") ? "SHUT" : document.activeElement?.closest(".pull") ? "pull" : "")));
  }
  expect(stops.filter((s) => s === "SHUT")).toEqual([]);
  expect(stops.filter((s) => s === "pull").length).toBe(await page.locator(".wall .pull").count());
  await pull.scrollIntoViewIfNeeded();
  const r0 = (await pull.boundingBox())!, x = r0.x + r0.width / 2, y = r0.y + r0.height / 2;
  await page.mouse.click(x, y); await page.waitForTimeout(1000);
  await expect(drawer).toHaveAttribute("open", "");
  const r1 = (await pull.boundingBox())!;
  expect(Math.abs(r1.y - r0.y)).toBeLessThan(10);
  const g = await page.evaluate(([x, y]) => {
    const e = document.elementFromPoint(x!, y!), b = document.querySelector("details.drawer .pull")!.getBoundingClientRect(), c = document.querySelector("details.drawer[open] .tray .obj")!.getBoundingClientRect();
    return { under: !!e?.closest(".pull"), below: c.top >= b.bottom - 8 };
  }, [x, y]);
  expect(g).toEqual({ under: true, below: true });
  await pull.focus(); await page.keyboard.press("Tab");
  expect(await page.evaluate(() => !!document.activeElement?.closest("details.drawer[open] .tray"))).toBe(true);
  await page.mouse.click(x, y); await page.waitForTimeout(500);
  await expect(drawer).not.toHaveAttribute("open", "");
});

test("on a 390 screen every shelf plate, risen as its book wakes, stays on the screen; the lamp is only its pool of light", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/builds/", { waitUntil: "networkidle" });
  const out = await page.evaluate(() => {
    const st = document.head.appendChild(document.createElement("style")); st.textContent = ".wall .tS .plate{transition:none!important}";
    const W = document.documentElement.clientWidth, bad: (string | number)[][] = [];
    const all = [...document.querySelectorAll<HTMLElement>(".wall .tS .thing")];
    for (const a of all) { a.focus(); const r = a.querySelector("svg.plate")!.getBoundingClientRect(); if (r.left < 0 || r.right > W) bad.push([a.closest(".obj")!.getAttribute("data-id")!, Math.round(r.left), Math.round(r.right)]); }
    st.remove(); return { n: all.length, bad };
  });
  expect(out.n).toBeGreaterThan(0);
  expect(out.bad).toEqual([]);
  const lamp = await page.evaluate(() => ({ h: document.querySelector(".wall .lamp")!.getBoundingClientRect().height, full: document.querySelector(".wall .counter")!.getBoundingClientRect().height + 900 }));
  expect(Math.abs(lamp.h - .8 * lamp.full)).toBeLessThan(2);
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
  // a book tips out and a key's tag turns over at once (its children too); a drawer opens with nothing moving
  for (const sel of [".wall .tS .thing", ".wall .tM[data-kind=key] .thing"]) if (await page.locator(sel).count()) await page.locator(sel).first().focus();
  await page.locator(".wall .pull").first().focus(); await page.keyboard.press("Enter");
  expect(await page.evaluate(() => document.getAnimations().filter((a) => {
    const t = (a.effect as KeyframeEffect | null)?.target; return t instanceof Element && !!t.closest(".ky-h, .ky-turn, .ky-f, .ky-f1, .ky-f2, .bk-tip, .bk-hd, .tray, .pull .front");
  }).length)).toBe(0);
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
