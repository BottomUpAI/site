import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { loadPublicThings } from "@bottomuplabs/site-tools/public-things.mjs";
import { readStudies, wallFrom, type Wall } from "../../src/lib/wall-things";
import { colsFor, rowsFor } from "../../src/wall/logic.js";
import { renderWall } from "../../src/wall/render.js";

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
  expect(await page.locator(".hang").evaluate((e) => getComputedStyle(e).animationName)).toBe("none");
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

// ---- the old Builds page's facts, the wall's honesty about bytes, and its layout on the production's counts (Dec 25 review)

test("every build keeps the old Builds page's facts in its slip and its name: access, built date, host, line, note; its picture is served", async ({ browser }) => {
  for (const js of [false, true]) {
    const ctx = await browser.newContext({ javaScriptEnabled: js });
    const page = await ctx.newPage();
    await page.goto("/builds/");
    const games = page.locator(".wall .tL[data-kind=game]");
    const n = await games.count();
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) {
      const a = games.nth(i).locator("a.thing"), slip = a.locator(".slip"), label = (await a.getAttribute("aria-label"))!;
      const host = new URL((await a.getAttribute("href"))!).host;
      const access = (await slip.locator(".access").textContent())!;
      expect(access).toMatch(/^(Open to anyone|Invitation only)$/);
      expect(await slip.locator(".log").textContent()).toMatch(/^Built \d{1,2} [A-Z][a-z]{2} \d{4}$/);
      expect(await slip.locator(".log time").getAttribute("datetime")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(await slip.locator(".host").textContent()).toBe(host);
      expect(await slip.locator(".line").textContent()).toMatch(/\S/);
      if (access === "Invitation only") await expect(slip.locator(".note")).toHaveText("Sign in with Bluesky, by invitation.");
      for (const s of [access, host, (await slip.locator(".log").textContent())!, (await slip.locator(".line").textContent())!]) expect(label).toContain(s);
      // a build with no drawing hangs its own screenshot (lazy, sized as the old page had it), and the file is served
      const pic = games.nth(i).locator("img.pic");
      if (await pic.count()) {
        await expect(pic).toHaveAttribute("loading", "lazy");
        await expect(pic).toHaveAttribute("width", "640");
        await expect(pic).toHaveAttribute("height", "336");
        expect((await page.request.get((await pic.getAttribute("src"))!)).status()).toBe(200);
      }
    }
    await ctx.close();
  }
});

test("one h1 (Builds); the sign is a painted picture and not read, the plate letters the heading; a drawer front shows a cue", async ({ page }) => {
  await page.goto("/builds/");
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("h1")).toHaveText("Builds");
  expect(await page.locator(".nameplate > svg").getAttribute("aria-hidden")).toBe("true");
  await expect(page.locator(".wall .pull .front svg.cue").first()).toBeVisible();
});

test("on a phone at 3x the first screen fetches under about 450 KB of pictures, none of the boards below it, and the live drawings wait for the page's load", async ({ browser }) => {
  // (a phone's screen is its own size: with the desktop device's 1920px screen, Chromium's preload scanner picks for that)
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const pics: { url: string; bytes: number }[] = [];
  page.on("requestfinished", async (r) => { if (r.resourceType() === "image") pics.push({ url: r.url(), bytes: (await r.sizes()).responseBodySize }); });
  await page.goto("/builds/", { waitUntil: "load" });
  await page.waitForLoadState("networkidle"); await page.waitForTimeout(2500);
  const total = pics.reduce((a, p) => a + p.bytes, 0);
  expect(total, pics.map((p) => `${p.url.replace(/^.*\//, "")} ${p.bytes}`).join("\n")).toBeLessThan(450 * 1024);
  expect(pics.some((p) => /sign-s\./.test(p.url)), "the sign, small").toBe(true);
  expect(pics.filter((p) => /frame-1200|sign-l\./.test(p.url)).map((p) => p.url)).toEqual([]);
  // (the cloth is the case's lining as well as the drawers': the browser draws the case once it is about a screen away, so a phone may fetch it, and the case frame, with the rest; both are in the total above)
  for (const board of ["rail", "plank", "slab", "drawer"]) expect(pics.some((p) => new RegExp(`/${board}\\.`).test(p.url)), board).toBe(false);
  // the live chunks (if any loaded) began after the load event
  const t = await page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
    return { load: nav.loadEventStart, live: performance.getEntriesByType("resource").filter((e) => /\/(live|art-)[^/]*\.js$/.test(e.name)).map((e) => e.startTime) };
  });
  for (const s of t.live) expect(s).toBeGreaterThanOrEqual(t.load);
  await ctx.close();
});

test("at 390 a woken build's slip stays in its own frame, clear of the next one", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/builds/", { waitUntil: "networkidle" });
  const lis = page.locator(".wall .tier.big li.obj");
  const n = await lis.count();
  for (let i = 0; i < n - 1; i++) {
    const a = lis.nth(i).locator(".thing");
    if (!(await a.locator(".slip").count())) continue;
    await a.focus(); await expect(a.locator(".slip")).toHaveCSS("opacity", "1");
    const slip = (await a.locator(".slip").boundingBox())!, next = (await lis.nth(i + 1).boundingBox())!;
    expect(slip.y + slip.height, `slip ${i}`).toBeLessThanOrEqual(next.y);
  }
});

test("a finger's tap whose click says 'mouse' (as real WebKit's does) still wakes first and opens second", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/builds/", { waitUntil: "networkidle" });
  const went: string[] = [];
  await page.route(/^https:/, (r) => { went.push(r.request().url()); return r.fulfill({ status: 200, contentType: "text/html", body: "<title>opened</title>" }); });
  const a = page.locator(".wall .tL a.thing").last();
  await a.evaluate((e) => e.scrollIntoView({ block: "end" }));
  const tap = () => a.evaluate((e) => {
    e.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", bubbles: true, isPrimary: true }));
    e.dispatchEvent(new PointerEvent("click", { pointerType: "mouse", bubbles: true, cancelable: true, detail: 1 }));
  });
  await tap(); await page.waitForTimeout(300);
  expect(went).toEqual([]);
  await expect(page).toHaveURL(/\/builds\/$/);
  expect(await a.evaluate((e) => e.classList.contains("on"))).toBe(true);
  await tap();
  await expect.poll(() => went.length).toBe(1);
});

test("with scripts off, every slip shows (a touch screen could not wake one)", async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false, hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto("/builds/");
  const slips = page.locator(".wall .slip");
  expect(await slips.count()).toBeGreaterThan(0);
  for (const o of await slips.evaluateAll((ss) => ss.map((s) => getComputedStyle(s).opacity))) expect(o).toBe("1");
  await ctx.close();
});

test.describe("the tide gauge by touch", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 800 } });
  test("a tap only wakes it: nothing armed, nothing said", async ({ page }) => {
    await page.goto("/builds/", { waitUntil: "networkidle" });
    const g = page.locator('.wall [data-id="tide"] > .thing');
    await g.evaluate((e) => e.scrollIntoView({ block: "end" })); await page.waitForTimeout(400);
    await g.tap(); await page.waitForTimeout(300);
    expect(await g.evaluate((e) => [e.classList.contains("on"), !!(e as HTMLElement & { wallArmed?: boolean }).wallArmed])).toEqual([true, false]);
    await expect(page.locator(".wall [aria-live]")).toHaveText("");
    await expect(page.locator('.wall [data-id="tide"] .slip')).toHaveCSS("opacity", "1");
  });
});

// The production's counts (6 large, the research case, 13 on hooks, 15 books), hung on the fixtures' page from the site's own data and the
// page's own script, so the layout rules are tested on what ships.
const prodLike = () => {
  const things = loadPublicThings(new URL("../../../../content/public-things.json", import.meta.url).pathname);
  const feed = JSON.parse(readFileSync(new URL("../../src/data/learning/feed.json", import.meta.url), "utf8"));
  const pieces = [{ slug: "weather-map", title: "Weather map: today's weather as the Signal Service printed it", line: "A drawn page.", date: "2026-12-25", picture: "/builds/sky-played.jpg" }];
  const real = wallFrom({ things, studies: readStudies(new URL("../../src/content/research/", import.meta.url).pathname), pieces, feed });
  const to = (list: Wall["things"], n: number) => Array.from({ length: n }, (_, i) => ({ ...list[i % list.length]!, id: `${list[i % list.length]!.id}${i >= list.length ? `-x${i}` : ""}` }));
  const of = (k: string) => real.things.filter((t) => t.kind === k && !t.drawer);
  return { ...real, things: [...to(of("game"), 4), ...of("piece"), ...real.things.filter((t) => t.kind === "paper"), ...of("tool").filter((t) => t.id === "tide"), ...to([...of("key"), ...of("tool").filter((t) => t.id !== "tide")], 13), ...to(of("book"), 15), ...real.things.filter((t) => t.drawer)] };
};
async function hangProdLike(page: Page) {
  const pics = await page.evaluate(() => {
    const p = (i: Element) => ({ src: i.getAttribute("src")!, srcset: i.getAttribute("srcset")!, sizes: i.getAttribute("sizes")!, w: +i.getAttribute("width")!, h: +i.getAttribute("height")! });
    return { frame: p(document.querySelector(".wall img.frimg")!), sign: p(document.querySelector(".signpic")!) };
  });
  const out = renderWall(prodLike(), { pics, now: Date.UTC(2026, 11, 25, 12) });
  await page.evaluate(async (o) => {
    document.querySelector(".wall-defs")!.outerHTML = o.defs;
    document.querySelector(".wall .turn .said")!.innerHTML = o.upper;
    document.querySelectorAll(".wall-in > section").forEach((e) => e.remove());
    document.querySelector(".wall-in")!.insertAdjacentHTML("beforeend", o.lower);
    const src = [...document.querySelectorAll<HTMLScriptElement>("script[src]")].find((s) => /index\.astro_astro_type_script/.test(s.src))!.src;
    await import(src + "?again");
  }, { defs: out.defs, upper: out.upper, lower: out.lower });
  await page.waitForTimeout(300);
}
// the rows a list's items stand in (by their tops), counted
const rowsOf = (page: Page, sel: string) => page.evaluate((sel) => {
  const tops = [...document.querySelectorAll(sel)].map((e) => Math.round(e.getBoundingClientRect().top));
  const m = new Map<number, number>(); for (const t of tops) m.set(t, (m.get(t) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([, n]) => n);
}, sel);

for (const width of [320, 390, 744, 820, 1440]) {
  test(`the production's counts at ${width}: frame columns, even hook rows on a rail as wide as the first, even shelf rows, and no plate or focus ring clipped`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/builds/", { waitUntil: "networkidle" });
    await hangProdLike(page);
    await page.evaluate(() => document.querySelectorAll(".wall section").forEach((s) => s.scrollIntoView()));
    expect(await page.locator(".wall .tL").count()).toBe(6); // the tide gauge, four builds, one drawn page: no study has a frame
    expect(await page.locator(".wall .tM").count()).toBe(13);
    expect(await page.locator(".wall .tS").count()).toBe(15);
    // the frames: as many columns as colsFor gives the list's width
    const big = await page.locator(".wall .tier.big ul").evaluate((u) => u.clientWidth - 12);
    expect((await rowsOf(page, ".wall .tL"))[0]).toBe(colsFor(6, big));
    // the hooks: rowsFor's even rows, the rail as wide as the first row
    // the section's content width (its padding reaches past the column, so a plate or ring is never clipped)
    const hooksW = await page.locator(".wall .tier.hooks").evaluate((s) => { const c = getComputedStyle(s); return s.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight); });
    const want = rowsFor(13, 88, Math.min(17, Math.floor(hooksW / 88)) * 88);
    if (width === 390) expect(want).toEqual([4, 3, 3, 3]);
    if (width === 820) expect(want).toEqual([7, 6]);
    expect(await rowsOf(page, ".wall .tM")).toEqual(want);
    expect(await page.locator(".wall .tier.hooks ul").evaluate((u) => Math.round(u.getBoundingClientRect().width))).toBe(want[0]! * 88);
    // the shelf: never a book alone on its plank, rows within two books of each other
    const shelf = await rowsOf(page, ".wall .tS");
    if (shelf.length > 1) { expect(Math.min(...shelf), String(shelf)).toBeGreaterThan(1); expect(Math.max(...shelf) - Math.min(...shelf)).toBeLessThanOrEqual(3); }
    // every woken thing's plate and focus ring is inside the window and inside every ancestor that clips its paint
    const bad = await page.evaluate(() => {
      const st = document.head.appendChild(document.createElement("style")); st.textContent = ".wall .plate{transition:none!important}";
      const W = document.documentElement.clientWidth, out: string[] = [];
      const clips = (e: Element) => { const c = getComputedStyle(e); return c.overflowX !== "visible" || c.overflowY !== "visible" || c.contentVisibility === "auto" || /paint|strict|content/.test(c.contain); };
      for (const a of document.querySelectorAll<HTMLElement>(".wall .tS .thing, .wall .tL .thing, .wall .tM .thing")) {
        a.focus();
        const id = a.closest(".obj")!.getAttribute("data-id"), p = a.querySelector("svg.plate"), r = a.getBoundingClientRect(), ring = { left: r.left - 5, right: r.right + 5, top: r.top - 5, bottom: r.bottom + 5 };
        const boxes: [string, { left: number; right: number; top: number; bottom: number }][] = [["ring", ring]];
        if (p && getComputedStyle(p).opacity !== "0") boxes.push(["plate", p.getBoundingClientRect()]);
        for (const [what, b] of boxes) {
          if (b.left < -0.5 || b.right > W + 0.5) out.push(`${id} ${what} off the window`);
          for (let e = a.parentElement; e && e !== document.body; e = e.parentElement) if (clips(e)) {
            const c = e.getBoundingClientRect();
            if (b.left < c.left - 0.5 || b.right > c.right + 0.5 || b.top < c.top - 0.5 || b.bottom > c.bottom + 0.5) out.push(`${id} ${what} clipped by ${e.className}`);
          }
        }
        if (p) { const pr = p.getBoundingClientRect(); if (Math.abs(pr.width - Number(p.getAttribute("width"))) > 1) out.push(`${id} plate scaled`); }
      }
      st.remove(); return out;
    });
    expect(bad).toEqual([]);
  });
}

// One centre line (Postern's Dec 26 list): the sign, the plate, the frames, the keys, the shelf and the drawers all stand on the
// middle of the window; the authorship mark is a plate in the corner and takes no room; the wall starts right under the header.
for (const width of [390, 820, 1180, 1440]) {
  test(`at ${width} the sign, the frames, the keys, the shelf and the drawers share one centre line, and the wall starts under the header`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/builds/");
    await hangProdLike(page); // the production's counts: the key rail, the whole shelf
    const r = await page.evaluate(() => {
      const mid = (e: Element | null) => { const b = e!.getBoundingClientRect(); return (b.left + b.right) / 2; };
      // the span of what a row actually holds (its first and last thing), not its box
      const span = (sel: string) => { const bs = [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect()); return (Math.min(...bs.map((b) => b.left)) + Math.max(...bs.map((b) => b.right))) / 2; };
      const header = document.querySelector("header")!.getBoundingClientRect().bottom;
      return {
        vw: document.documentElement.clientWidth, sign: mid(document.querySelector(".signpic")), plate: mid(document.querySelector(".nameplate")),
        frames: span(".wall .tier.big .thing"), shelf: span(".wall .tier.shelf .thing"), drawers: span(".wall .drawers .pull"),
        said: document.querySelector(".wall .turn > .said")!.getBoundingClientRect().left - document.querySelector(".wall-in")!.getBoundingClientRect().left,
        gap: document.querySelector(".wall")!.getBoundingClientRect().top - header,
      };
    });
    const c = r.vw / 2;
    for (const k of ["sign", "plate", "shelf", "drawers"] as const) expect(Math.abs(r[k] - c), k).toBeLessThanOrEqual(1.5);
    // a row of frames is centred in its rows (the last row's columns are centred, the first may be wider): the whole block's span
    expect(Math.abs(r.frames - c), "frames").toBeLessThanOrEqual(1.5);
    expect(r.said, "the mark takes no room beside the things").toBeLessThanOrEqual(1);
    expect(Math.abs(r.gap), "no band between the header and the wall").toBeLessThanOrEqual(1);
    if (width >= 700) { // the key rail, on the same line (a phone stacks the keys in rows)
      const keys = await page.evaluate(() => { const bs = [...document.querySelectorAll(".wall .tier.hooks .thing")].map((e) => e.getBoundingClientRect()); return (Math.min(...bs.map((b) => b.left)) + Math.max(...bs.map((b) => b.right))) / 2; });
      expect(Math.abs(keys - c), "keys").toBeLessThanOrEqual(1.5);
    }
  });
}

test("the workshop mark: a brass plate that still names its author to a screen reader, with its card; the sign is the stage's painted picture", async ({ page }) => {
  await page.goto("/builds/");
  const rail = page.locator(".wall .turn > .rail");
  await expect(rail).toContainText(/THE WORKSHOP/i);
  const bg = await rail.locator(".label").evaluate((e) => getComputedStyle(e).backgroundImage);
  expect(bg).toContain("gradient");
  await expect(rail).toHaveAttribute("aria-describedby", /builds-card/);
  await expect(page.locator("#builds-card")).toHaveText(/the Workshop/);
  await rail.focus();
  await expect(page.locator("#builds-card")).toBeVisible();
  expect(await page.locator(".signpic").evaluate((i: HTMLImageElement) => i.currentSrc)).toMatch(/sign-[ls]\./);
  await expect(page.locator(".door-plate, .room-plate")).toHaveCount(0);
});

test("the wall meets the footer, and a build's host reads as a link and breaks only between its labels", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/builds/");
  const gap = await page.evaluate(() => document.querySelector(".site-foot")!.getBoundingClientRect().top - document.querySelector(".wall")!.getBoundingClientRect().bottom);
  expect(Math.abs(gap)).toBeLessThanOrEqual(1);
  const hosts = page.locator(".wall .slip .host");
  expect(await hosts.count()).toBeGreaterThan(0);
  for (const h of await hosts.all()) {
    expect(await h.evaluate((e) => getComputedStyle(e).textDecorationLine)).toContain("underline");
    expect(await h.evaluate((e) => e.textContent)).toMatch(/^[a-z0-9.-]+$/);
    expect(await h.evaluate((e) => [...e.children].map((c) => c.nodeName))).toContain("WBR");
  }
});

// The research case: every study in one painted case, whatever their number (the 60-study wall is wall-render.test.ts's).
const RESEARCH = /^https:\/\/[^/]+\/research\/$/;
test("the research case: each study is a link to its own page whose tag holds its whole title, the plate and the frame open Research, and no game or page sits in a drawer", async ({ page }) => {
  await page.goto("/builds/", { waitUntil: "networkidle" });
  const studies = readStudies(new URL("../../src/content/research/", import.meta.url).pathname);
  const links = page.locator(".wall .tier.case .specs a.thing:not(.more a)");
  expect(await links.count()).toBeGreaterThanOrEqual(Math.min(studies.length, 3));
  for (const a of await links.all()) {
    expect(await a.getAttribute("href")).toMatch(/^https:\/\/[^/]+\/research\/[a-z0-9-]+\/$/);
    const title = (await a.locator(".tt").textContent())!;
    expect(title.length).toBeGreaterThan(8);
    expect(await a.getAttribute("aria-label")).toContain(title);
    expect(await a.getAttribute("aria-label")).toContain((await a.locator(".tn").textContent())!);
    expect(await a.locator(".tag").evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); const t = r.getBoundingClientRect(), b = e.getBoundingClientRect(); return t.right <= b.right + 1 && t.bottom <= b.bottom + 1 && b.width > 60; })).toBe(true);
  }
  const plate = page.locator(".wall .casename");
  expect(await plate.getAttribute("href")).toMatch(RESEARCH);
  // a click on the case's bare frame goes to Research too (the plate's link is stretched over everything that is not a study)
  await page.locator(".wall .specase").scrollIntoViewIfNeeded();
  const box = (await page.locator(".wall .specase").boundingBox())!;
  await page.route(RESEARCH, (r) => r.fulfill({ body: "<html><body>research</body></html>", contentType: "text/html" }));
  await page.mouse.click(box.x + 6, box.y + box.height / 2);
  await page.waitForURL(RESEARCH);
  await page.goBack();
  // nothing the case holds is also in a drawer, and no build or drawn page is in the attic
  expect(await page.locator(".wall .drawer .thing[href*='/research/']").count()).toBe(0);
  expect(await page.locator('.wall .drawer[id^="dr-attic"]').count()).toBe(0);
});

for (const width of [390, 820, 1180, 1440]) {
  test(`the research case at ${width}: inside the page, tags readable, each group in study order, the builds above it`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/builds/", { waitUntil: "networkidle" });
    const c = page.locator(".wall .specase");
    await c.scrollIntoViewIfNeeded();
    const [cb, wb] = [(await c.boundingBox())!, (await page.locator(".wall-in").boundingBox())!];
    expect(cb.x).toBeGreaterThanOrEqual(0); expect(cb.x + cb.width).toBeLessThanOrEqual(width + 0.5); expect(cb.x + cb.width).toBeLessThanOrEqual(wb.x + wb.width + 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect(await page.locator(".specs .tt").evaluateAll((es) => Math.min(...es.map((e) => parseFloat(getComputedStyle(e).fontSize))))).toBeGreaterThanOrEqual(13);
    // every pocket's tag and picture stay inside it
    expect(await page.locator(".specs .thing").evaluateAll((as) => as.filter((a) => { const r = a.getBoundingClientRect(); return [...a.children].some((k) => { const q = k.getBoundingClientRect(); return q.right > r.right + 1 || q.left < r.left - 1 || q.bottom > r.bottom + 1; }); }).length)).toBe(0);
    for (const sel of [".specs > li.wide .tn", ".specs > li:not(.wide) .tn"]) {
      const ns = (await page.locator(sel).allTextContents()).map((t) => Number(/Study (\d+)/.exec(t)?.[1] ?? NaN)).filter((n) => !Number.isNaN(n));
      expect(ns, sel).toEqual([...ns].sort((a, b) => a - b)); // each group in study order
    }
    const above = await page.locator(".wall .tier.big").boundingBox();
    expect(above!.y + above!.height).toBeLessThanOrEqual(cb.y + (await page.evaluate(() => scrollY)) + 1);
  });
}

// Nathan, Dec 26: "a bit of twitchiness on the research board ... when we mouseover and away".
test("under a pointer a study's label brightens and nothing else on the board changes", async ({ page }) => {
  await page.goto("/builds/", { waitUntil: "networkidle" });
  const look = () => page.locator(".wall .specs a.thing").evaluateAll((as) => as.slice(0, 6).flatMap((a) => [a, ...a.querySelectorAll<Element>(".fr, svg.art, .tag, .tn, .tt")].map((e) => {
    const r = e.getBoundingClientRect(), c = getComputedStyle(e);
    return [r.x, r.y + scrollY, r.width, r.height, c.transform, c.textDecorationLine, c.boxShadow, c.filter].join("|");
  })));
  const links = page.locator(".wall .specs a.thing"), paper = () => links.nth(4).locator(".tag").evaluate((e) => getComputedStyle(e).backgroundColor);
  await links.nth(4).scrollIntoViewIfNeeded();
  await page.mouse.move(1, 1);
  const before = await look(), rest = await paper();
  await links.nth(4).hover();
  await expect.poll(paper).not.toBe(rest);
  await page.waitForTimeout(500);
  expect(await look()).toEqual(before);
});

test("a tap on a study in the case opens it at once (the two-tap wake is for things that have a slip)", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto("/builds/", { waitUntil: "networkidle" });
  const a = page.locator(".wall .specs a.thing").first();
  await a.scrollIntoViewIfNeeded();
  const href = (await a.getAttribute("href"))!;
  await page.route("**/research/**", (r) => r.fulfill({ body: "<html><body>ok</body></html>", contentType: "text/html" }));
  await Promise.all([page.waitForURL(href), a.tap()]);
  await ctx.close();
});
