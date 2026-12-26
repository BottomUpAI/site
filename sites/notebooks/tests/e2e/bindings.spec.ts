// The bindings (Dec 26, 2026): what a reader can check on the books themselves. LOOK=chart only.
import { expect, test } from "@playwright/test";
import { measure } from "./contrast";
import { linesOf } from "../../src/lib/shelf.ts";

const CHART = process.env["LOOK"] === "chart";
const PAGES = ["/", "/basics/", "/basics/01-outputs/"];
// Three times the pixels, so a letter has a body to measure.
test.use({ deviceScaleFactor: 3 });
test.describe.configure({ mode: "parallel" });

// One test for each page, width and scheme, so that they can run side by side.
for (const scheme of ["light", "dark"] as const) for (const width of [1180, 390]) for (const path of PAGES)
  test(`gilt on its ground reads at 4.5 to 1 or better, on the pixels, ${scheme}, ${width}px, ${path}`, async ({ page }) => {
    test.skip(!CHART);
    test.setTimeout(120_000);   // four pictures of the page at three times the pixels, every binding
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width, height: 900 });
    await page.goto(path, { waitUntil: "networkidle" });
    // Every binding there is, not only the three the fixtures use: a copy of the second book in each design.
    await page.evaluate(() => {
      const ul = document.querySelector(".shelf ul")!, from = ul.querySelectorAll("li")[1] ?? ul.querySelector("li")!;
      for (let d = 0; d < 14; d++) { const c = from.cloneNode(true) as HTMLElement; c.className = c.className.replace(/\bd\d+\b/, `d${d}`).replace(/\blean\b|\bout\b|\blit\b/g, ""); ul.append(c); }
    });
    const rows = await measure(page);
    expect(rows.length).toBeGreaterThan(14);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.filter((r) => r.n <= 20).map((r) => r.title), "books whose letters were not found").toEqual([]);
    expect(rows.map((r, i) => ({ ...r, i })).filter((r) => r.min < 4.5).map((r) => `${r.title}${r.i >= rows.length - 14 ? ` (design ${r.i - (rows.length - 14)})` : ""}: ${r.min.toFixed(2)}`), `${path} at ${width}, ${scheme}`).toEqual([]);
  });

test("a subject keeps one binding, and the subjects differ", async ({ page }) => {
  test.skip(!CHART);
  await page.goto("/", { waitUntil: "networkidle" });
  const rows = await page.locator(".shelf li").evaluateAll((els) => els.map((li) => ({ href: li.querySelector("a")!.getAttribute("href")!, design: [...li.classList].find((c) => /^d\d+$/.test(c))! })));
  const bySubject = new Map<string, Set<string>>();
  for (const r of rows) bySubject.set(r.href.split("/")[1]!, (bySubject.get(r.href.split("/")[1]!) ?? new Set()).add(r.design));
  for (const [subject, designs] of bySubject) expect(designs.size, subject).toBe(1);
  expect(new Set([...bySubject.values()].map((s) => [...s][0])).size).toBeGreaterThan(1);
});

test("nothing moves at rest; the gold takes one slow pass on a book drawn out, and not under reduced motion", async ({ page }) => {
  test.skip(!CHART);
  await page.goto("/", { waitUntil: "networkidle" });
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  expect(await page.locator("script").count()).toBe(0);
  const sheen = (i: number) => page.locator(".shelf li").nth(i).locator(".bk-t span").evaluate((e) => getComputedStyle(e).backgroundPosition);
  const rest = await sheen(0);
  await page.locator(".shelf li a").first().hover();
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => document.getAnimations().some((a) => /background-position/.test(String((a as CSSTransition).transitionProperty))))).toBe(true);
  expect(await page.evaluate(() => Math.max(...document.getAnimations().map((a) => Number(a.effect?.getTiming().duration ?? 0))))).toBeGreaterThanOrEqual(1500);
  await page.mouse.move(0, 0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/", { waitUntil: "networkidle" });
  await page.locator(".shelf li a").first().hover();
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await page.waitForTimeout(2300);
  expect(await sheen(0), "the gold stays where it was").toBe(rest);
});

test("a leaning book touches its neighbour, never covers its title, and has a neighbour on its row", async ({ page }) => {
  test.skip(!CHART);
  for (const width of [1180, 820, 600, 540, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/", { waitUntil: "networkidle" });
    const found = await page.locator(".shelf li.lean").evaluateAll((lis) => lis.map((li) => {
      const next = li.nextElementSibling;
      if (!next) return "last";
      const a = li.querySelector("a")!, m = new DOMMatrixReadOnly(getComputedStyle(a).transform), h = a.offsetHeight;
      const foot = a.getBoundingClientRect(), pivot = { x: li.getBoundingClientRect().right, y: foot.bottom };
      const corner = { x: pivot.x + m.c * -h, y: pivot.y + m.d * -h };   // the head's right corner, turned about the foot's right corner
      const n = next.getBoundingClientRect(), t = next.querySelector(".bk-t")!.getBoundingClientRect();
      if (Math.abs(n.bottom - li.getBoundingClientRect().bottom) > 2) return "row end";
      if (corner.x > n.left + 1.5 && corner.y > t.top && corner.y < t.bottom) return "covers the title";
      return Math.abs(corner.x - n.left) <= 2 ? "touches" : `gap ${Math.round(n.left - corner.x)}px`;
    }));
    if (width < 530) {   // a row can end on it there: it stands
      expect(await page.locator(".shelf li.lean a").evaluateAll((as) => as.map((a) => getComputedStyle(a).transform)), `${width}: stands`).toEqual(expect.arrayContaining(["none"]));
      continue;
    }
    expect(found.length, `${width}: a leaning book`).toBeGreaterThan(0);
    for (const f of found) expect(f, `${width}`).toBe("touches");
  }
});

test("forced colours: the title is still lettered, in the system's own colour", async ({ page }) => {
  test.skip(!CHART);
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/basics/", { waitUntil: "networkidle" });
  const colours = await page.locator(".shelf .bk-t span").evaluateAll((els) => els.map((e) => [getComputedStyle(e).webkitTextFillColor, getComputedStyle(e).backgroundImage]));
  for (const [fill, image] of colours) { expect(fill).not.toBe("rgba(0, 0, 0, 0)"); expect(image).toBe("none"); }
  // a finished book and an unfinished one still differ (the ragged head is not drawn in forced colours: a dashed head stands for it)
  const heads = await page.locator(".shelf li").evaluateAll((els) => els.map((li) => [li.classList.contains("done"), getComputedStyle(li.querySelector(".bk")!).borderTopStyle]));
  expect(new Set(heads.filter(([d]) => d).map(([, s]) => s))).toEqual(new Set(["solid"]));
  expect(new Set(heads.filter(([d]) => !d).map(([, s]) => s))).toEqual(new Set(["dashed"]));
});

test("text at 200%: every title is still whole", async ({ page }) => {
  test.skip(!CHART);
  for (const width of [1180, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/basics/", { waitUntil: "networkidle" });
    await page.addStyleTag({ content: "html{font-size:200%}" });
    // (the page's masthead overflows at 200% on 390 whether or not the shelf is there; the shelf must not)
    const box = (await page.locator(".shelf").boundingBox())!;
    expect(box.x + box.width, `${width}: the shelf stays inside the window`).toBeLessThanOrEqual(width + 0.5);
    const cut = await page.locator(".shelf li").evaluateAll((els) => els.flatMap((li) => { const t = li.querySelector<HTMLElement>(".bk-t")!; return t.scrollHeight > t.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1 ? [t.textContent] : []; }));
    expect(cut, `${width}`).toEqual([]);
  }
});

test("every book has a head and a foot compartment worth tooling, and its title whole in its piece", async ({ page }) => {
  test.skip(!CHART);
  for (const width of [390, 820, 1180]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ["/", "/basics/"]) {
      await page.goto(path, { waitUntil: "networkidle" });
      const rows = await page.locator(".shelf li").evaluateAll((els) => els.map((li) => {
        const h = (q: string) => li.querySelector(q)!.getBoundingClientRect().height;
        const pn = li.querySelector<HTMLElement>(".pn")!, span = li.querySelector(".bk-t span")!.getBoundingClientRect(), p = pn.getBoundingClientRect();
        return { title: li.querySelector(".bk-t span")!.textContent, head: h(".cp.t:not(.x)"), foot: h(".cp.b:not(.x)"), bk: h(".bk"), whole: span.top >= p.top - 0.5 && span.bottom <= p.bottom + 0.5 && span.left >= p.left - 0.5 && span.right <= p.right + 0.5 };
      }));
      expect(rows.filter((r) => r.head < 38 || r.foot < 38).map((r) => `${r.title}: ${r.head}/${r.foot}`), `${path} at ${width}: compartments`).toEqual([]);
      expect(Math.min(...rows.map((r) => r.bk)), "the shortest book").toBeGreaterThanOrEqual(230);
      expect(rows.filter((r) => !r.whole).map((r) => r.title), `${path} at ${width}: titles inside their pieces`).toEqual([]);
    }
  }
});

test("the legend's swatches are each a piece of its binding and differ; every book carries a mark that it opens", async ({ page }) => {
  test.skip(!CHART);
  await page.goto("/", { waitUntil: "networkidle" });
  const sw = await page.locator(".shelf .legend span:not(.hint)").evaluateAll((els) => els.map((e) => getComputedStyle(e, "::before").backgroundImage));
  expect(sw.length).toBeGreaterThan(1);
  expect(new Set(sw).size, "swatches differ").toBe(sw.length);
  const tabs = await page.locator(".shelf li:not(.out) .mk").evaluateAll((els) => els.map((e) => getComputedStyle(e, "::before").clipPath));
  expect(tabs.every((c) => c !== "none")).toBe(true);
  const foot = await page.locator(".shelf .foot").boundingBox(), cap = await page.locator(".shelf .legend").boundingBox(), shelf = await page.locator(".shelf").boundingBox();
  expect(shelf!.y + shelf!.height - (cap!.y + cap!.height), "no empty band under the legend").toBeLessThan(60);
  expect(foot).not.toBeNull();
});

// The fullest title each size of book is built to hold, in every design (the fixtures use three designs, and short titles): whole inside its piece.
// Title Case, as real titles are: capitals are wider than the small capitals lowercase letters become.
const WORDS = ["Modules", "Index", "Sentences", "Pointers", "Arithmetic", "Traversal", "The", "A", "To", "Of", "Write", "Ends", "From", "Two", "Results", "Building", "Trained", "MLP", "WGSL"];
const fullest = (step: number, thick: number, numbered: boolean) => {
  const holds = [0, 1, 2, 2, 3][thick]!;
  let best = "", t = "";
  for (let i = 0; i < 40; i++) { t = (t ? t + " " : "") + WORDS[(i * 5) % WORDS.length]!; if (linesOf(t, step, numbered) <= holds) best = t; else if (best) { t = best; if (i > 30) break; } }
  return best;
};
for (const [zoom, numbered] of [["100%", false], ["200%", false], ["100%", true], ["200%", true]] as const)
  test(`the fullest title each size of book is built to hold stays whole in its piece, in every design, text at ${zoom}${numbered ? ", numbered" : ""}`, async ({ page }) => {
    test.skip(!CHART);
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1180, height: 900 });
    await page.goto(numbered ? "/basics/" : "/", { waitUntil: "networkidle" });
    await page.addStyleTag({ content: `html{font-size:${zoom}}` });
    const cases: { cls: string; title: string }[] = [];
    for (let d = 0; d < 14; d++) for (let w = 1; w <= 4; w++) for (const h of [1, 5, 10]) cases.push({ cls: `d${d} r0 done h${h} w${w}`, title: fullest(h, w, numbered) });
    const bad = await page.evaluate((cases) => {
      const ul = document.querySelector(".shelf ul")!, from = ul.querySelector("li")!;
      ul.innerHTML = "";
      const out: string[] = [];
      for (const c of cases) { const li = from.cloneNode(true) as HTMLElement; li.className = c.cls; li.querySelector(".bk-t span")!.textContent = c.title; ul.append(li); }
      for (const li of ul.querySelectorAll("li")) {
        const sp = li.querySelector(".bk-t span")!.getBoundingClientRect(), pn = li.querySelector(".pn")!.getBoundingClientRect(), pad = 8.5 * parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
        if (sp.top < pn.top + pad || sp.bottom > pn.bottom - pad || sp.left < pn.left - 0.5 || sp.right > pn.right + 0.5) out.push(`${li.className}: ${li.querySelector(".bk-t span")!.textContent}`);
      }
      return out;
    }, cases);
    expect(bad).toEqual([]);
  });
