// The model room (/research/ and each study, src/rooms/model-room.css): every study a small model stage on a shelf in a dark damask
// room, its words on cream paper with dark ink in both schemes. Contrast here is measured on the pixels the browser paints (the wall
// is a picture under two gradients, which axe does not measure), with the words made transparent so only the ground is read.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { researchStudies } from "./pages";

const STUDIES = researchStudies();
const INDEX = "/research/";
const ONE = "/research/longer-prompts/";

type Rgb = [number, number, number];
const lum = ([r, g, b]: Rgb) => { const f = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const ratio = (a: Rgb, b: Rgb) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number]; return (x + 0.05) / (y + 0.05); };
const rgb = (s: string): Rgb => {
  const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/.exec(s); if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  const c = /color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/.exec(s); if (c) return [Number(c[1]) * 255, Number(c[2]) * 255, Number(c[3]) * 255];
  throw new Error(`not rgb: ${s}`);
};

/** The colours of every pixel of a box of the viewport, as [r,g,b] (decoded in the page: a screenshot drawn into a canvas). */
async function pixels(page: Page, box: { x: number; y: number; width: number; height: number }): Promise<Rgb[]> {
  const vp = page.viewportSize()!;
  const clip = { x: Math.max(0, box.x), y: Math.max(0, box.y), width: Math.min(box.width, vp.width - Math.max(0, box.x)), height: Math.min(box.height, vp.height - Math.max(0, box.y)) };
  const png = (await page.screenshot({ clip })).toString("base64");
  return page.evaluate(async (b64) => {
    const bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const bmp = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext("2d")!;
    g.drawImage(bmp, 0, 0);
    // the distinct colours only (a box of a few thousand pixels has far fewer colours)
    const d = g.getImageData(0, 0, bmp.width, bmp.height).data, seen = new Set<number>();
    for (let i = 0; i < d.length; i += 4) seen.add((d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!);
    return [...seen].map((v) => [v >> 16, (v >> 8) & 255, v & 255] as [number, number, number]);
  }, png);
}

/** Hide the words of `sel` (and every word inside it) so a screenshot shows only the ground behind them. Returns the undo. */
const hideWords = (page: Page, sel: string) => page.evaluate((sel) => {
  const s = new CSSStyleSheet();
  s.replaceSync(`${sel}, ${sel} * { color: transparent !important; text-shadow: none !important; text-decoration-color: transparent !important; -webkit-text-stroke: 0 !important; -webkit-text-fill-color: transparent !important; }`);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, s];
  (window as unknown as { __hid: CSSStyleSheet })["__hid"] = s;
}, sel);
const showWords = (page: Page) => page.evaluate(() => { const s = (window as unknown as { __hid: CSSStyleSheet })["__hid"]; document.adoptedStyleSheets = document.adoptedStyleSheets.filter((x) => x !== s); });

/** The worst contrast of each matching element's text colour against every pixel of the ground behind its box. */
async function groundContrast(page: Page, sel: string): Promise<{ sel: string; text: string; worst: number }[]> {
  const out: { sel: string; text: string; worst: number }[] = [];
  const els = await page.locator(sel).all();
  for (const el of els) {
    if (!(await el.isVisible())) continue;
    await el.scrollIntoViewIfNeeded();
    const colour = rgb(await el.evaluate((e) => getComputedStyle(e).color));
    // 2 px in from the edge: a label's rounded corner or its shadow is not behind any word
    const box = (await el.evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x + 2, y: r.y + 2, width: r.width - 4, height: r.height - 4 }; }));
    await hideWords(page, sel);
    const px = await pixels(page, box);
    await showWords(page);
    out.push({ sel, text: (await el.innerText()).slice(0, 40), worst: px.reduce((m, p) => Math.min(m, ratio(colour, p)), 99) });
  }
  return out;
}

// what a page logs or fails to fetch: any of these fails the test
function watch(page: Page) {
  const bad: string[] = [];
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") bad.push(`${m.type()}: ${m.text()}`); });
  page.on("pageerror", (e) => bad.push(`pageerror: ${e.message}`));
  page.on("requestfailed", (r) => bad.push(`failed: ${r.url()} ${r.failure()?.errorText}`));
  page.on("response", (r) => { if (r.status() >= 400 && r.request().resourceType() !== "document") bad.push(`${r.status()}: ${r.url()}`); });
  return bad;
}
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
// every <use> in a model names a symbol that is in the same document, and the drawing has a size
const unresolved = (page: Page) => page.evaluate(() => [...document.querySelectorAll(".rm-model use")].filter((u) => {
  const id = (u.getAttribute("href") ?? "").replace(/^#/, ""); const s = document.getElementById(id);
  const r = u.closest("svg")!.getBoundingClientRect();
  return !s || s.tagName.toLowerCase() !== "symbol" || !s.closest(".rm-defs") || r.width < 10 || r.height < 10;
}).map((u) => u.getAttribute("href")));

test.describe("1. every study shows its model", () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test("the index: one model per study, drawn from the sprite; the weather map's picture loads", async ({ page }) => {
    const bad = watch(page);
    await page.goto(INDEX, { waitUntil: "networkidle" });
    const cards = page.locator(".rs-group .rs-sheet");
    await expect(cards).toHaveCount(STUDIES.length);
    expect(STUDIES.length).toBe(12);
    for (const s of STUDIES) {
      const card = page.locator(".rs-group .rs-sheet", { has: page.locator(`a[href="/research/${s.slug}/"]`) });
      await expect(card.locator(`.rm-model svg.rm-art use[href="#rm-${s.slug}"]`), s.slug).toHaveCount(1);
      await expect(page.locator(`.rm-defs symbol#rm-${s.slug}`), s.slug).toHaveCount(1);
    }
    expect(await unresolved(page)).toEqual([]);
    const pic = page.locator('.rs-piece:has(a[href="/research/weather-map/"]) img.rm-pic');
    await pic.scrollIntoViewIfNeeded();
    await expect.poll(() => pic.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBeGreaterThan(0);
    expect(bad).toEqual([]);
  });

  for (const s of STUDIES) {
    test(`/research/${s.slug}/ shows its own model, its sprite in the page`, async ({ page }) => {
      const bad = watch(page);
      await page.goto(`/research/${s.slug}/`, { waitUntil: "networkidle" });
      await expect(page.locator(`.rm-head .rm-study-model use[href="#rm-${s.slug}"]`)).toHaveCount(1);
      await expect(page.locator(`.rm-defs symbol#rm-${s.slug}`)).toHaveCount(1);
      expect(await unresolved(page)).toEqual([]);
      expect(bad).toEqual([]);
    });
  }
});

// A study's model stands beside the reading column when there is room (main's content is at most 61rem), inside the head otherwise;
// it never covers the title or the sheet, and never pushes the page sideways.
for (const [width, beside] of [[1920, true], [1440, true], [1180, true], [1000, false], [820, false], [390, false]] as const) {
  test(`1. ${width}px: a study's model ${beside ? "beside the column" : "in the head"}, over nothing`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ONE, { waitUntil: "networkidle" });
    const r = await page.evaluate(() => {
      const t = document.querySelector(".rm-head h1")!.getBoundingClientRect(), m = document.querySelector(".rm-study-model")!.getBoundingClientRect(), s = document.querySelector(".rs-study-sheet")!.getBoundingClientRect();
      const over = (a: DOMRect, b: DOMRect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      return { besides: m.left >= s.right, title: over(m, t), sheet: over(m, s), inView: m.left >= 0 && m.right <= innerWidth, sw: document.documentElement.scrollWidth - innerWidth };
    });
    expect(r).toEqual({ besides: beside, title: false, sheet: false, inView: true, sw: 0 });
  });
}

for (const width of [390, 1440]) {
  test.describe(`2. ${width}px`, () => {
    test.use({ viewport: { width, height: 844 } });
    test("every card's stamp, every group's name and note: visible, inside the viewport, not clipped or covered by the model", async ({ page }) => {
      await page.goto(INDEX, { waitUntil: "networkidle" });
      const n = await page.locator(".rs-group .rs-sheet").count();
      await expect(page.locator(".rs-group .rs-sheet .rs-stamp")).toHaveCount(n);
      await expect(page.locator(".rs-gh")).toHaveCount(3);
      await expect(page.locator(".rs-gnote")).toHaveCount(3);
      for (const el of await page.locator(".rs-stamp, .rs-gh, .rs-gnote").all()) {
        await el.scrollIntoViewIfNeeded();
        await expect(el).toBeVisible();
        const r = await el.evaluate((e) => {
          const b = e.getBoundingClientRect(), cx = b.x + b.width / 2, cy = b.y + b.height / 2, hit = document.elementFromPoint(cx, cy);
          const card = e.closest(".rs-sheet"), model = card?.querySelector(".rm-model")?.getBoundingClientRect();
          // an ancestor that clips: the box must lie inside every ancestor whose overflow is not visible
          const clipped = [] as string[];
          for (let a = e.parentElement; a; a = a.parentElement) { const c = getComputedStyle(a); if (c.overflowX !== "visible" || c.overflowY !== "visible") { const ab = a.getBoundingClientRect(); if (b.left < ab.left - 0.5 || b.right > ab.right + 0.5 || b.top < ab.top - 0.5 || b.bottom > ab.bottom + 0.5) clipped.push(a.className || a.tagName); } }
          const c = getComputedStyle(e);
          return { left: b.left, right: b.right, w: b.width, h: b.height, vw: document.documentElement.clientWidth, clipped, opacity: c.opacity, visibility: c.visibility,
            // what is on top at its centre: itself, or the card's link (whose ::after makes the whole card the link); never the model
            hitOk: !!hit && (e.contains(hit) || hit === card?.querySelector(".rs-q a")),
            overModel: !!model && b.top < model.bottom && b.bottom > model.top && b.left < model.right && b.right > model.left, text: e.textContent };
        });
        expect(r.w * r.h, r.text!).toBeGreaterThan(0);
        expect(r.left, r.text!).toBeGreaterThanOrEqual(0);
        expect(r.right, r.text!).toBeLessThanOrEqual(r.vw);
        expect(r.clipped, r.text!).toEqual([]);
        expect([r.opacity, r.visibility], r.text!).toEqual(["1", "visible"]);
        expect(r.hitOk, `${r.text} is on top at its centre`).toBe(true);
        expect(r.overModel, `${r.text} overlaps the model`).toBe(false);
      }
    });
  });
}

test.describe("3. nothing moves in the CSS", () => {
  for (const path of [INDEX, ONE]) {
    test(`${path}: no animation runs at rest, no keyframes or transitions in the room's own CSS, none running after load`, async ({ page }) => {
      await page.goto(path, { waitUntil: "networkidle" });
      const r = await page.evaluate(() => {
        const rules: string[] = [];
        for (const sh of document.styleSheets) {
          let list: CSSRuleList; try { list = sh.cssRules; } catch { continue; }
          const walk = (l: CSSRuleList) => { for (const x of l) { if (x instanceof CSSKeyframesRule) rules.push(`@keyframes ${x.name} (${sh.href})`); else if ("cssRules" in x) walk((x as CSSGroupingRule).cssRules); } };
          walk(list);
        }
        const animated = [...document.querySelectorAll("*")].filter((e) => getComputedStyle(e).animationName !== "none").map((e) => e.className);
        const transitions = [...document.querySelectorAll("*")].filter((e) => parseFloat(getComputedStyle(e).transitionDuration) > 0).map((e) => `${e.tagName}.${e.className}:${getComputedStyle(e).transitionProperty}`);
        return { keyframes: rules, animated, transitions, running: document.getAnimations().length };
      });
      expect(r.running).toBe(0);
      expect(r.animated).toEqual([]);
      // keyframes and transitions anywhere on the page are reported (some are the site's own, e.g. a hover or the nav); in the room's CSS there must be none
      console.log(`${path}: keyframes ${JSON.stringify(r.keyframes)}; transitions on ${r.transitions.length} elements ${JSON.stringify([...new Set(r.transitions)].slice(0, 8))}`);
      expect(r.keyframes.filter((k) => /study-models|research/.test(k))).toEqual([]);
    });
  }
});

test.describe("4. schemes, contrast, keyboard, no scripts, forced colours, print", () => {
  test.describe.configure({ timeout: 240_000 });
  test.use({ viewport: { width: 1440, height: 900 } });
  for (const colorScheme of ["light", "dark"] as const) {
    test(`${colorScheme}: the sheets are cream with dark ink; words on the sheets and on the wall reach 4.5:1 against every pixel behind them`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      for (const path of [INDEX, ONE]) {
        await page.goto(path, { waitUntil: "networkidle" });
        // computed: the paper's ground and its ink
        const paper = await page.evaluate(() => {
          const out: { sel: string; bg: string; fg: string }[] = [];
          for (const e of document.querySelectorAll(".rs-sheet")) out.push({ sel: "card", bg: getComputedStyle(e, "::after").backgroundColor, fg: getComputedStyle(e).color });
          for (const e of document.querySelectorAll(".paper")) out.push({ sel: e.className, bg: getComputedStyle(e).backgroundColor, fg: getComputedStyle(e).color });
          for (const e of document.querySelectorAll(".rs-ans, .rs-q a, .rs-tab, .rs-study-sheet p, .rs-study-sheet h2, .rs-study-sheet li")) out.push({ sel: e.className || e.tagName, bg: "", fg: getComputedStyle(e).color });
          return out;
        });
        expect(paper.length).toBeGreaterThan(5);
        for (const p of paper) {
          if (p.bg) expect(lum(rgb(p.bg)), `${path} ${p.sel} ground ${p.bg}`).toBeGreaterThan(0.75);
          expect(lum(rgb(p.fg)), `${path} ${p.sel} ink ${p.fg}`).toBeLessThan(0.08);
        }
        // pixels: the ink on the paper, and the words hung on the wall
        const sels = path === INDEX
          ? [".rs-intro p", ".rs-ans", ".rs-q a", ".rs-tab", ".rs-stamp", ".rs-dropped", ".rs-pages-intro", "h1.rs-title", ".rs-gh", ".rs-gnote", ".rs-pages-title", ".turn .label", ".site-nav li a", ".site-foot a", ".site-foot h2"]
          : [".rs-back", ".rs-back a", "h1.rs-title", ".rs-study-sheet .rs-lead", ".rs-study-sheet h2", ".rs-study-sheet p", ".rs-study-sheet summary", ".turn .label", ".site-nav li a", ".site-foot a"];
        const low: string[] = [];
        for (const sel of sels) {
          const r = await groundContrast(page, sel);
          expect(r.length, `${path} ${sel} found`).toBeGreaterThan(0);
          const worst = r.reduce((a, b) => (b.worst < a.worst ? b : a));
          console.log(`${colorScheme} ${path} ${sel}: ${r.length} elements, worst ${worst.worst.toFixed(2)} ("${worst.text}")`);
          for (const x of r) if (x.worst < 4.5) low.push(`${sel} "${x.text}" ${x.worst.toFixed(2)}`);
        }
        expect(low, `${colorScheme} ${path}`).toEqual([]);
      }
    });
  }

  test("keyboard: the skip link first, then every card's link with a ring that is not clipped and reaches 3:1 against what is behind it", async ({ page }) => {
    await page.goto(INDEX, { waitUntil: "networkidle" });
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement?.className)).toContain("skip-link");
    await expect(page.locator(".skip-link")).toBeInViewport();
    const cards = await page.locator(".rs-sheet .rs-q a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    expect(cards.length).toBe(STUDIES.length + 1);
    const seen = new Set<string>(), report: string[] = [];
    for (let i = 0; i < 120 && seen.size < cards.length; i++) {
      await page.keyboard.press("Tab");
      const href = await page.evaluate(() => (document.activeElement?.closest(".rs-q") ? document.activeElement.getAttribute("href") : null));
      if (!href) continue;
      seen.add(href);
      const a = page.locator(`.rs-q a[href="${href}"]`);
      // the ring is drawn by the link's ::after, round the whole card (its containing block)
      const ring = await a.evaluate((e) => {
        const c = getComputedStyle(e, "::after"), card = e.closest(".rs-sheet")!; card.scrollIntoView({ block: "center" });
        const b = card.getBoundingClientRect(), off = parseFloat(c.outlineOffset), w = parseFloat(c.outlineWidth);
        const clipped: string[] = [];
        for (let p = card.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (s.overflowX !== "visible" || s.overflowY !== "visible") { const pb = p.getBoundingClientRect(); if (b.left - off - w < pb.left || b.right + off + w > pb.right || b.top - off - w < pb.top) clipped.push(p.className || p.tagName); } }
        return { style: c.outlineStyle, w, off, colour: c.outlineColor, box: { x: b.x, y: b.y, width: b.width, height: b.height }, clipped };
      });
      expect(ring.style, href).toBe("solid");
      expect(ring.w, href).toBeGreaterThanOrEqual(2);
      expect(ring.clipped, href).toEqual([]);
      // the band where the ring is drawn: a strip along the card's left side, between offset and offset + width, mid-height
      const band = { x: Math.round(ring.box.x - ring.off - ring.w) + 1, y: Math.round(ring.box.y + ring.box.height / 2) - 20, width: Math.max(1, Math.floor(ring.w) - 1), height: 40 };
      const on = await pixels(page, band);
      await page.evaluate(() => (document.activeElement as HTMLElement).blur());
      const off = await pixels(page, band);
      const col = rgb(ring.colour);
      const painted = on.filter((p) => ratio(p, col) < 1.2).length / on.length;
      const worst = off.reduce((m, p) => Math.min(m, ratio(col, p)), 99);
      report.push(`${href}: ${ring.colour} ring painted on ${(painted * 100).toFixed(0)}% of its band, worst 3:1 check ${worst.toFixed(2)}`);
      expect(painted, `${href}: the ring is painted (not clipped)`).toBeGreaterThan(0.9);
      expect(worst, `${href}: ring against the ground behind it`).toBeGreaterThanOrEqual(3);
      await a.focus(); // back where the Tab order was
    }
    console.log(report.join("\n"));
    expect([...seen].sort()).toEqual([...cards].sort());
  });

  test("on a study's sheet the disclosures' blue ring reaches 3:1 on the cream", async ({ page }) => {
    await page.goto(ONE, { waitUntil: "networkidle" });
    for (const label of ["Show the answer", "The same figures, as a table"]) {
      const s = page.locator("summary", { hasText: label });
      await s.focus();
      await page.keyboard.press("Shift+Tab"); await page.keyboard.press("Tab"); // focus by keyboard, for :focus-visible
      const r = await s.evaluate((e) => { const c = getComputedStyle(e); e.scrollIntoView({ block: "center" }); const b = e.getBoundingClientRect(); return { style: c.outlineStyle, colour: c.outlineColor, w: parseFloat(c.outlineWidth), off: parseFloat(c.outlineOffset), box: { x: b.x, y: b.y, width: b.width, height: b.height } }; });
      expect(r.style).toBe("solid");
      const band = { x: Math.round(r.box.x - r.off - r.w) + 1, y: Math.round(r.box.y + 2), width: Math.max(1, Math.floor(r.w) - 1), height: Math.max(4, Math.floor(r.box.height) - 4) };
      const off = await (async () => { await page.evaluate(() => (document.activeElement as HTMLElement).blur()); return pixels(page, band); })();
      const worst = off.reduce((m, p) => Math.min(m, ratio(rgb(r.colour), p)), 99);
      console.log(`${label}: ${r.colour}, worst ${worst.toFixed(2)}`);
      expect(worst).toBeGreaterThanOrEqual(3);
    }
  });

  test.describe("scripts off (reader mode)", () => {
    test.use({ javaScriptEnabled: false });
    test("every study, every link and every model is there", async ({ page }) => {
      await page.goto(INDEX);
      await expect(page.locator(".rs-group .rs-sheet")).toHaveCount(STUDIES.length);
      for (const s of STUDIES) await expect(page.locator(`.rs-q a[href="/research/${s.slug}/"]`)).toBeVisible();
      await expect(page.locator('.rs-q a[href="/research/weather-map/"]')).toBeVisible();
      await expect(page.locator(".rs-group .rm-model svg use")).toHaveCount(STUDIES.length);
      await expect(page.locator(".rs-stamp")).toHaveCount(STUDIES.length);
      expect(await unresolved(page)).toEqual([]);
      await page.goto(ONE);
      await expect(page.locator(".rs-study-sheet h2")).not.toHaveCount(0);
      await expect(page.locator('.rs-back a[href="/research/"]')).toBeVisible();
      expect(await unresolved(page)).toEqual([]);
    });
    test("the same links as with scripts on", async ({ browser }) => {
      const hrefs = async (b: Browser, js: boolean) => { const c = await b.newContext({ javaScriptEnabled: js }); const p = await c.newPage(); await p.goto(`http://localhost:${process.env["PORT"] ?? 4321}${INDEX}`); const h = await p.locator("main a").evaluateAll((as) => as.map((a) => a.getAttribute("href"))); await c.close(); return h; };
      expect(await hrefs(browser, false)).toEqual(await hrefs(browser, true));
    });
  });

  test("forced colours: the words keep the system's contrast and the stamp keeps its border", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
    for (const path of [INDEX, ONE]) {
      await page.goto(path, { waitUntil: "networkidle" });
      // Under forced colours the words cannot be hidden (their colour is forced), so: the text colour against Canvas reaches 4.5:1,
      // and every pixel in the text's box is a blend of the text colour and Canvas, so no picture (the damask, a stage) shows behind
      // a word (Chromium paints a Canvas backplate behind text over a background picture).
      const canvas = rgb(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor));
      const low: string[] = [];
      for (const sel of path === INDEX ? ["h1.rs-title", ".rs-gh", ".rs-gnote", ".rs-q a", ".rs-ans", ".rs-stamp", ".rs-intro p", ".turn .label"] : ["h1.rs-title", ".rs-back a", ".rs-study-sheet p", ".rs-study-sheet h2", ".turn .label"]) {
        for (const el of await page.locator(sel).all()) {
          if (!(await el.isVisible())) continue;
          await el.scrollIntoViewIfNeeded();
          const fg = rgb(await el.evaluate((e) => getComputedStyle(e).color));
          if (ratio(fg, canvas) < 4.5) low.push(`${path} ${sel}: ${fg} on Canvas ${ratio(fg, canvas).toFixed(2)}`);
          const box = await el.evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x + 1, y: r.y + 1, width: r.width - 2, height: r.height - 2 }; });
          const px = await pixels(page, box);
          const off = px.filter((p) => { const t = p.map((c, i) => (canvas[i]! === fg[i]! ? NaN : (c - fg[i]!) / (canvas[i]! - fg[i]!))).filter((x) => !Number.isNaN(x)); const k = t.reduce((a, b) => a + b, 0) / t.length; return p.some((c, i) => Math.abs(c - (fg[i]! + k * (canvas[i]! - fg[i]!))) > 24); });
          if (off.length > px.length * 0.02) low.push(`${path} ${sel} "${(await el.innerText()).slice(0, 30)}": ${off.length} of ${px.length} colours behind the words are not Canvas or ink`);
        }
      }
      expect(low).toEqual([]);
      if (path === INDEX) {
        const stamps = await page.locator(".rs-stamp").evaluateAll((es) => es.map((e) => { const c = getComputedStyle(e); return { bw: parseFloat(c.borderTopWidth), bs: c.borderTopStyle, fg: c.color, bc: c.borderTopColor }; }));
        for (const s of stamps) { expect(s.bw).toBeGreaterThan(0); expect(s.bs).not.toBe("none"); }
      }
    }
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`print (${colorScheme}): plain white paper, dark ink, no wall`, async ({ page }) => {
      await page.emulateMedia({ media: "print", colorScheme });
      for (const path of [INDEX, ONE]) {
        await page.goto(path, { waitUntil: "networkidle" });
        const r = await page.evaluate(() => {
          const h = getComputedStyle(document.documentElement), b = getComputedStyle(document.body);
          const inks = [...document.querySelectorAll("main *")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && (e as HTMLElement).offsetParent !== null).map((e) => ({ t: e.textContent!.trim().slice(0, 30), c: getComputedStyle(e).color, cls: e.className }));
          const grounds = [...document.querySelectorAll("main, main *")].map((e) => ({ cls: e.className, bg: getComputedStyle(e).backgroundColor, img: getComputedStyle(e).backgroundImage })).filter((x) => x.img.includes("url(") && !/rm-model/.test(String(x.cls)));
          const sheets = [...document.querySelectorAll(".rs-sheet, .rs-slip, .rs-fig, .rs-study")].map((e) => getComputedStyle(e).backgroundColor);
          return { sheets, htmlImg: h.backgroundImage, htmlBg: h.backgroundColor, bodyBg: b.backgroundColor, bodyImg: b.backgroundImage, inks, grounds };
        });
        // no wall: no picture on the page's ground (the site's own faint chart grid, gradients at 7-9%, is allowed: it is every page's print)
        expect(r.htmlImg, path).not.toContain("url(");
        expect(r.bodyImg, path).not.toContain("url(");
        await expect(page.locator(".rm-model, .rm-study-model").first()).toBeHidden();
        for (const bg of [r.htmlBg, r.bodyBg]) expect(bg === "rgba(0, 0, 0, 0)" || lum(rgb(bg)) > 0.9, `${path} ground ${bg}`).toBe(true);
        expect(r.grounds, path).toEqual([]);
        for (const bg of r.sheets) expect(bg === "rgba(0, 0, 0, 0)" || lum(rgb(bg)) > 0.8, `${path} a sheet's ground in print ${bg}`).toBe(true);
        const light = r.inks.filter((x) => lum(rgb(x.c)) > 0.2).map((x) => `${x.cls} "${x.t}" ${x.c}`);
        expect(light, `${path}: light ink in print`).toEqual([]);
      }
    });
  }
});

// The house's door plate (packages/ui chart.css .room-plate::after, a rule 3rem wider than the plate) pokes past a narrow window on every
// room (About too), not only here: how much of the page's sideways scroll is that line's (0 when it fits).
const plateOverflow = (page: Page) => page.evaluate(() => {
  const before = document.documentElement.scrollWidth;
  const s = new CSSStyleSheet(); s.replaceSync(".room-plate::after { display: none !important; }");
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, s];
  const after = document.documentElement.scrollWidth;
  document.adoptedStyleSheets = document.adoptedStyleSheets.filter((x) => x !== s);
  return before - after;
});

test.describe("5. 200% text and 200% zoom on a phone", () => {
  // Known failure, not this change's: the door plate's rule makes the page scroll sideways at 200% (17 px on About, 19-39 px here).
  // Marked as failing so it shows up, and turns into an "unexpected pass" when the plate is fixed.
  for (const path of [INDEX, ONE]) {
    test(`${path}: the whole page at 200% text and at 195 px has no sideways scroll (fails: the door plate's rule)`, async ({ browser }) => {
      test.fail();
      for (const [w, dpr, text] of [[390, 1, true], [195, 2, false]] as const) {
        const c = await browser.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: dpr });
        const page = await c.newPage();
        await page.goto(`http://localhost:${process.env["PORT"] ?? 4321}${path}`, { waitUntil: "networkidle" });
        if (text) await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
        const sw = await sideways(page);
        await c.close();
        expect(sw, `${w}px${text ? " at 200% text" : ""}`).toBeLessThanOrEqual(0);
      }
    });
  }
  for (const path of [INDEX, ONE]) {
    test(`${path}: text at 200% (390x844): no sideways scroll, nothing past the edge`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(path, { waitUntil: "networkidle" });
      await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
      expect(await sideways(page), "sideways scroll (see the room plate test below)").toBeLessThanOrEqual(await plateOverflow(page));
      const out = await page.evaluate(() => [...document.querySelectorAll(".rs-sheet, .rs-study-sheet, .rm-head, .rs-fig, .rs-sheet *, .rs-study-sheet *, .rm-head *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 0.5 || r.left < -0.5); }).map((e) => `${e.tagName}.${e.className}`));
      expect(out).toEqual([]);
    });
    test(`${path}: browser zoom 200% (195 px wide at 2x): no sideways scroll`, async ({ browser }) => {
      const c = await browser.newContext({ viewport: { width: 195, height: 422 }, deviceScaleFactor: 2, isMobile: false });
      const page = await c.newPage();
      await page.goto(`http://localhost:${process.env["PORT"] ?? 4321}${path}`, { waitUntil: "networkidle" });
      const sw = await sideways(page) - await plateOverflow(page);
      const out = await page.evaluate(() => [...document.querySelectorAll(".rs-sheet, .rs-study-sheet, .rm-head, .rs-fig")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 0.5 || r.left < -0.5); }).map((e) => `${e.tagName}.${e.className}`));
      await c.close();
      expect(sw).toBeLessThanOrEqual(0);
      expect(out).toEqual([]);
    });
  }
});

test.describe("6. hours, time zones and states", () => {
  const HOURS = ["03:00", "08:00", "14:00", "21:00"];
  const ZONES = ["Europe/London", "America/New_York", "Pacific/Auckland"];
  const longest = [...STUDIES].sort((a, b) => b.study.title.length - a.study.title.length)[0]!;
  const STATES: { name: string; path: string; act?: (p: Page) => Promise<void>; reduce?: boolean }[] = [
    { name: "index", path: INDEX },
    { name: "index at a group's hash", path: "/research/#rs-g-clean" },
    { name: "index without its slash", path: "/research" },
    { name: "index with a query", path: "/research/?from=test" },
    { name: "study, both disclosures open", path: ONE, act: async (p) => { await p.getByText("Show the answer").click(); await p.getByText("The same figures, as a table").click(); await expect(p.getByRole("table")).toBeVisible(); } },
    { name: "study without its slash", path: "/research/longer-prompts" },
    { name: `the longest title (${longest.slug})`, path: `/research/${longest.slug}/` },
    { name: "study, reduced motion", path: ONE, reduce: true },
    { name: "the weather map", path: "/research/weather-map/" },
  ];
  for (const zone of ZONES) {
    for (const hour of HOURS) {
      test(`${zone} at ${hour}: every state loads clean, fits, and draws its model`, async ({ browser }) => {
        test.setTimeout(120_000);
        const ctx = await browser.newContext({ timezoneId: zone, viewport: { width: 390, height: 844 } });
        const page = await ctx.newPage();
        // the local hour in that zone, today
        const at = await page.evaluate(([h]) => { const d = new Date(); const [hh, mm] = h!.split(":").map(Number); d.setHours(hh!, mm!, 0, 0); return d.getTime(); }, [hour]);
        await page.clock.install({ time: at });
        const bad = watch(page);
        const base = `http://localhost:${process.env["PORT"] ?? 4321}`;
        for (const s of STATES) {
          await page.emulateMedia({ reducedMotion: s.reduce ? "reduce" : "no-preference" });
          await page.goto("about:blank"); // so a hash is a real load, not a scroll in the same page
          const res = await page.goto(base + s.path, { waitUntil: "load" });
          expect(res?.status(), s.name).toBe(200);
          await page.clock.runFor(2000);
          await s.act?.(page);
          expect(await sideways(page), s.name).toBeLessThanOrEqual(0);
          if (s.path.startsWith("/research") && !s.path.includes("weather-map")) {
            expect(await page.locator(".rm-model use").count(), s.name).toBeGreaterThan(0);
            expect(await unresolved(page), s.name).toEqual([]);
          }
          expect(await page.evaluate(() => new Date().getHours())).toBe(Number(hour.slice(0, 2)));
        }
        await ctx.close();
        // the weather map asks for today's feed file and draws its saved day when there is none (as in this build); the browser logs that
        // 404 as an error. Reported, not counted here (Lighthouse counts it: see TESTS.md)
        const feed = (b: string) => /live\/v1\/weather\/today\.json/.test(b);
        const rest = bad.filter((b) => !feed(b));
        expect(rest.filter((b) => !/status of 404/.test(b) || !bad.some(feed))).toEqual([]);
      });
    }
  }

  test("an unknown study is the site's 404 page", async ({ page }) => {
    const bad = watch(page);
    const res = await page.goto("/research/no-such-study/");
    expect(res?.status()).toBe(404);
    const h = await page.locator("h1").innerText();
    await page.goto("/404.html");
    expect(await page.locator("h1").innerText()).toBe(h);
    // the browser's own line for the 404 document itself is expected; nothing else
    expect(bad.filter((b) => !/status of 404/.test(b))).toEqual([]);
    expect(bad.length).toBeLessThanOrEqual(1);
  });

  // a report, not a gate: home and Builds at the four hours (a bug last night was only seen at night)
  for (const path of ["/", "/builds/"]) {
    for (const hour of HOURS) {
      test(`report: ${path} at ${hour}`, async ({ browser }) => {
        test.setTimeout(120_000);
        const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
        const page = await ctx.newPage();
        const at = await page.evaluate(([h]) => { const d = new Date(); d.setHours(Number(h!.slice(0, 2)), 0, 0, 0); return d.getTime(); }, [hour]);
        await page.clock.install({ time: at });
        const bad = watch(page);
        await page.goto(`http://localhost:${process.env["PORT"] ?? 4321}${path}`, { waitUntil: "load" });
        await page.clock.runFor(5000);
        await page.waitForTimeout(1500);
        const sw = await sideways(page);
        const info = await page.evaluate(() => ({ html: document.documentElement.className + " " + JSON.stringify(document.documentElement.dataset), body: JSON.stringify(document.body.dataset) }));
        await page.screenshot({ path: `test-results/hours/${path === "/" ? "home" : "builds"}-${hour.replace(":", "")}.png` });
        console.log(`REPORT ${path} ${hour}: sideways ${sw}; console/requests ${JSON.stringify(bad)}; html ${info.html}; body ${info.body}`);
        await ctx.close();
      });
    }
  }
});
