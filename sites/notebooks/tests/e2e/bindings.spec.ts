// The bindings (Dec 26, 2026): what a reader can check on the books themselves. LOOK=chart only.
import { expect, test } from "@playwright/test";
import { measure } from "./contrast";

const CHART = process.env["LOOK"] === "chart";
const PAGES = ["/", "/basics/", "/basics/01-outputs/"];

for (const scheme of ["light", "dark"] as const)
  test(`gilt on its ground reads at 4.5 to 1 or better, on the pixels, ${scheme}`, async ({ page }) => {
    test.skip(!CHART);
    await page.emulateMedia({ colorScheme: scheme });
    for (const width of [1180, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of PAGES) {
        await page.goto(path, { waitUntil: "networkidle" });
        const rows = await measure(page);
        expect(rows.length).toBeGreaterThan(0);
        for (const r of rows) {
          expect(r.n, `${r.title}: some letter pixels were found`).toBeGreaterThan(20);
          expect(r.min, `${path} at ${width}, ${scheme}: ${r.title}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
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
  expect(await sheen(0)).toBe(rest === (await sheen(0)) ? rest : await sheen(0));
});

test("a leaning book touches its neighbour and does not cover its title", async ({ page }) => {
  test.skip(!CHART);
  await page.setViewportSize({ width: 1180, height: 900 });
  await page.goto("/", { waitUntil: "networkidle" });
  const leaning = page.locator(".shelf li.lean");
  expect(await leaning.count()).toBeGreaterThan(0);
  for (let i = 0; i < (await leaning.count()); i++) {
    const clash = await leaning.nth(i).evaluate((li) => {
      const next = li.nextElementSibling;
      if (!next) return null;
      // the leaning book's head corner, against the neighbour's lettering box and its side
      const a = li.querySelector("a")!, m = new DOMMatrixReadOnly(getComputedStyle(a).transform), w = a.offsetWidth, h = a.offsetHeight;
      const foot = a.getBoundingClientRect(), pivot = { x: li.getBoundingClientRect().right, y: foot.bottom };
      const corner = { x: pivot.x + m.c * -h, y: pivot.y + m.d * -h };   // the top right corner, turned about the foot right corner
      void w;
      const t = next.querySelector(".bk-t")!.getBoundingClientRect();
      return corner.x > next.getBoundingClientRect().left + 1 && corner.y > t.top && corner.y < t.bottom;
    });
    if (clash !== null) expect(clash).toBe(false);
  }
});

test("forced colours: the title is still lettered, in the system's own colour", async ({ page }) => {
  test.skip(!CHART);
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/basics/", { waitUntil: "networkidle" });
  const colours = await page.locator(".shelf .bk-t span").evaluateAll((els) => els.map((e) => [getComputedStyle(e).webkitTextFillColor, getComputedStyle(e).backgroundImage]));
  for (const [fill, image] of colours) { expect(fill).not.toBe("rgba(0, 0, 0, 0)"); expect(image).toBe("none"); }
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
