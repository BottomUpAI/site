import { expect, test, type Locator, type Page } from "@playwright/test";

// The builds wall's plates, tooltips and stillness (docs/builds-wall.md, "Names and tooltips"):
//  - a plate or a tag is a name on one line, at every width;
//  - every thing's tooltip is the one card: inside the screen's edges, clear of the thing, readable at twice the text size, by hover and by keyboard;
//  - nothing on the wall moves under a pointer, and a pointer resting on an edge sees no flicker.
// (What is alive inside a drawing is the drawing's own and is not tested here; the Booth Six frames are compared by hand, see PR.md.)
const WIDTHS = [390, 744, 820, 1180, 1440];
const kinds = ".wall .obj .thing";

const openDrawers = (page: Page) => page.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
const settle = async (page: Page) => { await page.goto("/builds/", { waitUntil: "networkidle" }); await openDrawers(page); };
/** One thing of each kind of hanging that the page has: a frame, a bare frame, a key, a book, a card, a door, a study (the fixtures have no keys or doors). */
const ALL = [".tL:not(:has(.fr.bare)) .thing", ".tL:has(.fr.bare) .thing", ".tM .thing", ".tS .thing", ".tC .thing", ".tF .thing", ".tK .thing"];
const sample = async (page: Page) => { const out: string[] = []; for (const s of ALL) if (await page.locator(`.wall ${s}`).count()) out.push(s); expect(out.length, "kinds on the page").toBeGreaterThanOrEqual(4); return out; };

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme}`, () => {
    test.use({ colorScheme });

    for (const width of WIDTHS) {
      test(`at ${width} every plate and every study's tag is its name on one line`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await settle(page);
        const bad = await page.evaluate(() => {
          const out: string[] = [];
          for (const p of document.querySelectorAll<SVGElement>(".wall .obj svg.plate")) {
            const id = p.closest(".obj")!.getAttribute("data-id"), r = p.getBoundingClientRect(), fs = Number(p.getAttribute("data-fs"));
            if (p.hasAttribute("data-lines") || p.querySelectorAll(":scope > g").length !== 1) out.push(`${id}: plate has more than one run of letters`);
            if (Math.abs(r.height - (Math.round(fs + 10))) > 1) out.push(`${id}: plate ${Math.round(r.height)} high, one line is ${Math.round(fs + 10)}`);
            if (r.width > document.documentElement.clientWidth) out.push(`${id}: plate wider than the window`);
          }
          for (const t of document.querySelectorAll<HTMLElement>(".wall .specs .tt")) {
            const rg = document.createRange(); rg.selectNodeContents(t);
            const lines = new Set([...rg.getClientRects()].map((q) => Math.round(q.top)));
            if (lines.size !== 1) out.push(`${t.closest(".obj")!.getAttribute("data-id")}: tag "${t.textContent}" wraps onto ${lines.size} lines`);
          }
          return out;
        });
        expect(bad).toEqual([]);
      });
    }

    for (const [width, text] of [[390, 100], [744, 100], [1180, 100], [390, 200], [320, 200]] as const) {
      test(`at ${width} with ${text}% text every card is inside the screen and clear of its thing, by keyboard`, async ({ page }) => {
        await page.setViewportSize({ width, height: width < 500 ? 844 : 900 });
        await settle(page);
        if (text !== 100) await page.addStyleTag({ content: `html { font-size: ${text}% !important }` });
        const card = page.locator(".wall .tipcard");
        expect(await card.evaluate((e) => getComputedStyle(e).pointerEvents)).toBe("none");
        const things = page.locator(kinds), n = await things.count();
        expect(n).toBeGreaterThan(15);
        const bad: string[] = [];
        for (let i = 0; i < n; i++) {
          const a = things.nth(i);
          await a.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
          await a.focus({ timeout: 2000 }).catch(() => undefined);
          if (!(await a.evaluate((e) => e === document.activeElement))) continue;      // a thing in a drawer that is shut
          const id = await a.evaluate((e) => e.closest(".obj")!.getAttribute("data-id"));
          const m = await page.evaluate(() => {
            const c = document.querySelector(".wall .tipcard")!, r = c.getBoundingClientRect(), t = document.activeElement!.getBoundingClientRect();
            return { on: c.hasAttribute("data-on"), card: [r.left, r.top, r.right, r.bottom], thing: [t.left, t.top, t.right, t.bottom], W: document.documentElement.clientWidth, H: innerHeight, said: c.textContent };
          });
          if (!m.on) { bad.push(`${id}: no card`); continue; }
          const [l, t, r, b] = m.card as [number, number, number, number], [tl, tt, tr, tb] = m.thing as [number, number, number, number];
          if (l < -0.5 || r > m.W + 0.5 || t < -0.5 || b > m.H + 0.5) bad.push(`${id}: card [${[l, t, r, b].map(Math.round)}] cut off by a ${m.W}x${m.H} screen`);
          const over = Math.min(r, tr) - Math.max(l, tl) > 1 && Math.min(b, tb) - Math.max(t, tt) > 1;
          const room = Math.max(tt - 18, m.H - tb - 18);                                  // the most room above or below the thing
          if (over && b - t <= room) bad.push(`${id}: card covers its thing though there was room`);
          if (!m.said) bad.push(`${id}: empty card`);
        }
        expect(bad).toEqual([]);
      });
    }

    test("a card is the same object for every kind: one element, one look", async ({ page }) => {
      await page.setViewportSize({ width: 1180, height: 900 });
      await settle(page);
      expect(await page.locator(".wall .tipcard").count()).toBe(1);
      const looks = new Set<string>();
      for (const sel of await sample(page)) {
        const a = page.locator(`.wall ${sel}`).first();
        await a.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
        await a.hover(); await expect(page.locator(".wall .tipcard")).toHaveCSS("opacity", "1");
        looks.add(await page.locator(".wall .tipcard").evaluate((c) => { const s = getComputedStyle(c); return [s.backgroundImage, s.boxShadow, s.fontFamily, s.fontSize, s.color, s.borderRadius].join("|"); }));
        expect(await page.locator(".wall .tipcard .tn").textContent()).toBe(await a.locator(".tip .tn").textContent());
      }
      expect(looks.size).toBe(1);
    });

    // Nathan, Dec 27: "a weird movement effect when mousing over the images". Under the pointer no frame lifts, no drawing turns, no
    // shadow shifts, and a pointer resting on an edge sees no flicker.
    test("under a pointer nothing on the wall moves: boxes, transforms, filters and shadows are as they were", async ({ page }) => {
      await page.setViewportSize({ width: 1180, height: 900 });
      await settle(page);
      const look = (a: Locator) => a.evaluate((e) => [e, ...e.querySelectorAll("*")].filter((x) => !x.closest("svg.art") || x.matches("svg.art")).filter((x) => !x.closest(".tip")).map((x) => {
        const r = x.getBoundingClientRect(), c = getComputedStyle(x);
        return [x.tagName + (x.classList.contains("fr") ? ".fr" : x.classList.contains("plate") ? ".plate" : ""), Math.round(r.x * 10), Math.round((r.y + scrollY) * 10), Math.round(r.width * 10), Math.round(r.height * 10), c.transform, c.boxShadow, c.top, c.left].join("|");
      }));
      for (const sel of await sample(page)) {
        const a = page.locator(`.wall ${sel}`).first();
        await a.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
        await page.mouse.move(2, 2); await page.waitForTimeout(500);
        const before = await look(a);
        await a.hover(); await page.waitForTimeout(900);
        expect(await look(a), sel).toEqual(before);
        // and not one drawing's hang-on transform: what a key, a book, a card or a flat thing did on hover is gone
        expect(await a.evaluate((e) => [...e.querySelectorAll<HTMLElement>(".ky-h, .ky-turn, .ky-f, .bk-tip, .cd-c, [data-k='bd']")].map((x) => getComputedStyle(x).transform).filter((t) => t !== "none" && !/^matrix\(1, 0, 0, 1, 0, 0\)$/.test(t))), sel).toEqual([]);
      }
    });

    test("a pointer resting a pixel inside an edge or corner of a thing sees one enter and no leave-and-return", async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: 1180, height: 900 });
      await settle(page);
      for (const sel of await sample(page)) {
        const a = page.locator(`.wall ${sel}`).first();
        await a.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
        await page.waitForTimeout(300);
        await a.evaluate((e) => { const w = window as unknown as { ev: string[] }; w.ev = []; for (const t of ["pointerenter", "pointerleave"]) e.addEventListener(t, () => w.ev.push(t)); });
        const b = (await a.boundingBox())!;
        // each edge's middle and each corner, a pixel inside
        const spots: [number, number][] = [[b.x + b.width / 2, b.y + 1], [b.x + b.width / 2, b.y + b.height - 1.5], [b.x + 1, b.y + b.height / 2], [b.x + b.width - 1.5, b.y + b.height / 2],
          [b.x + 1, b.y + 1], [b.x + b.width - 1.5, b.y + b.height - 1.5]];
        for (const [x, y] of spots) {
          await page.mouse.move(2, 2); await page.waitForTimeout(100);
          await page.evaluate(() => { (window as unknown as { ev: string[] }).ev = []; });
          await page.mouse.move(x, y); await page.waitForTimeout(600);       // longer than the card's fade and any of the old lifts (.5s)
          const ev = await page.evaluate(() => (window as unknown as { ev: string[] }).ev);
          expect(ev, `${sel} at ${Math.round(x)},${Math.round(y)}`).toEqual(ev.length ? ["pointerenter"] : []);
        }
      }
    });
  });
}

test("the card does not come between the pointer and the page: a click through it reaches what is under it", async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 900 });
  await settle(page);
  const a = page.locator(".wall .tS .thing").first();
  await a.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
  await a.focus();
  const c = (await page.locator(".wall .tipcard").boundingBox())!;
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.closest(".tipcard") ?? null, [c.x + c.width / 2, c.y + c.height / 2])).toBeNull();
});
