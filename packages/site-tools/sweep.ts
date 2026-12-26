// The sweep: every hover card on a page opened and measured, and every piece of text checked against its neighbours.
// The in-page functions are plain code (no imports, no closures) because Playwright sends them into the page as text.
// Used by each site's tests/e2e/sweep.spec.ts. A card's rules are cards.css's and WCAG 1.4.13's; see docs/hover-sweep.md.
import { expect, type Page, test } from "@playwright/test";

type Mark = { i: number; kind: string; group: string; x: number; y: number; link: boolean; focusable: boolean };
export type Counts = { marks: number; walked: number; skipped: number; unshown: number; cards: number; links: number };

/** Puts `window.__sweep` into the page: find the marks, place one, check its open card. */
function install() {
  // The drawings' own marks: a climb's flag and a ring's arc show a text (not a .card) inside themselves while hovered or focused. The slim climb on a post (.rail) shows none, by design.
  const MARK = "[aria-describedby], .turn > .rail, .check-mark, .said-inline, .climb:not(.rail) svg a.cl-flag, svg .rg-arc";
  const CARD = ".card, [role=tooltip]";
  const w = window as any;
  const rect = (e: Element) => e.getBoundingClientRect();
  const shown = (e: Element) => e.checkVisibility({ checkVisibilityCSS: true } as any) && rect(e).width > 0 && rect(e).height > 0;
  // A mark's card: the element it points at, else the card beside it; the check mark's card is its ::after.
  const cardOf = (m: Element): Element | null => {
    const id = m.getAttribute("aria-describedby");
    const by = id ? document.getElementById(id) : null;
    if (by) return by; // a card, or a readout the mark fills
    const near = m.matches(".rail") ? m.parentElement?.querySelector(":scope > .card") : m.nextElementSibling?.matches(".card") ? m.nextElementSibling : null;
    return near ?? m.querySelector(":scope > .cl-tip, :scope > .rg-say");
  };
  const marks = () => [...document.querySelectorAll(MARK)].filter((m) => cardOf(m) || m.matches(".check-mark"));
  w.__sweep = {
    collect() {
      const all = marks();
      const claimed = new Set(all.map(cardOf));
      const orphans = [...document.querySelectorAll(CARD)].filter((c) => !claimed.has(c)).map((c) => `${c.tagName.toLowerCase()}.${c.getAttribute("class")} "${(c.textContent ?? "").slice(0, 30)}"`);
      return {
        orphans,
        found: all.length,
        marks: all.flatMap((m, i) => {
          if (!shown(m)) return [];
          const r = rect(m);
          const key = `${m.tagName.toLowerCase()}.${m.getAttribute("class")}`;
          return [{ i, kind: key, group: `${key}@${m.parentElement?.id || m.parentElement?.getAttribute("class")}`, x: r.left + scrollX, y: r.top + scrollY, link: m.matches("a[href]"), focusable: m.matches("a[href], button, [tabindex]:not([tabindex='-1'])") }];
        }),
      };
    },
    /** Scrolls mark `i` to the middle of the window and gives the point to point at. */
    place(i: number) {
      const m = marks()[i]!;
      (document.activeElement as HTMLElement | null)?.blur();
      m.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
      // A drawing's mark is hit on one part of it: a flag's hit box, the middle of a ring's arc.
      const hit = m.querySelector(".cl-hit");
      if (hit) {
        const r = hit.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }
      const arc = m.matches(".rg-arc") ? m.querySelector("path") : null;
      if (arc) {
        // The middle of the arc, or the nearest point to it that the arc is painted at (a dashed arc has gaps the pointer falls through).
        let p = { x: 0, y: 0 };
        for (const f of [0.5, 0.47, 0.53, 0.44, 0.56, 0.4, 0.6, 0.3, 0.7]) {
          const at = arc.getPointAtLength(arc.getTotalLength() * f);
          const q = new DOMPoint(at.x, at.y).matrixTransform(arc.getScreenCTM()!);
          p = { x: q.x, y: q.y };
          if (document.elementsFromPoint(p.x, p.y).includes(arc)) break;
        }
        return p;
      }
      const rs = [...m.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
      // The widest line of a mark that wraps: the quotation marks at the ends of an inline quote are separate boxes the pointer does not count as the quote.
      let r = rs.sort((a, b) => b.width - a.width)[0] ?? rect(m);
      // A mark taller than a third of the window (a turn's rail) has its card at the top: go to the top, with the top at mid-window.
      if (r.height > innerHeight / 3) {
        scrollBy({ top: r.top - innerHeight / 2, behavior: "instant" });
        r = [...m.getClientRects()][0]!;
        return { x: r.left + r.width / 2, y: r.top + 8 };
      }
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    },
    focus(i: number) {
      (marks()[i] as HTMLElement).focus({ preventScroll: true });
    },
    /** What is wrong with mark `i`'s card, now it is open. */
    check(i: number): string[] {
      const m = marks()[i]!;
      const card = cardOf(m);
      const out: string[] = [];
      const pseudo = card === null;
      const label = pseudo ? getComputedStyle(m, "::after") : null;
      // The card's box: the element's, or the check mark's ::after worked out from the mark (cards.ts shifts it by --card-left).
      let b: { left: number; top: number; right: number; bottom: number };
      if (pseudo) {
        const r = rect(m);
        const [wd, ht] = [parseFloat(label!.width), parseFloat(label!.height)];
        const left = r.left + parseFloat((m as HTMLElement).style.getPropertyValue("--card-left") || "0");
        const top = m.hasAttribute("data-above") ? r.top - ht : r.bottom;
        b = { left, top, right: left + wd, bottom: top + ht };
        if (label!.display === "none") return ["card is not shown"];
        if (!wd || !ht) out.push("card has no size");
        if (/^(none|normal|""|'')$/.test(label!.content)) out.push("card holds no text");
      } else {
        const r = rect(card);
        b = r;
        const s = getComputedStyle(card);
        if (s.display === "none" || s.visibility !== "visible" || +s.opacity < 0.05 || !r.width || !r.height) return ["card is not shown"];
        if (!(card.textContent ?? "").trim()) out.push("card holds no text");
        // Clipped: an ancestor that cuts what overflows it (an absolute card is cut only from its containing block up).
        let from = card.parentElement;
        if (s.position === "absolute") from = (card as HTMLElement).offsetParent as HTMLElement | null;
        for (let a = from; a && a !== document.documentElement; a = a.parentElement) {
          const o = getComputedStyle(a);
          if (!/(hidden|clip|auto|scroll)/.test(o.overflowX + o.overflowY)) continue;
          const c = rect(a);
          if (r.left < c.left - 1 || r.right > c.right + 1 || r.top < c.top - 1 || r.bottom > c.bottom + 1) out.push(`card is clipped by ${a.tagName.toLowerCase()}.${a.getAttribute("class")}`);
        }
      }
      // A text drawn inside its own mark, in a drawing: it has no box of its own to be hit or to cover, only to show whole.
      const drawn = !pseudo && m.contains(card) && !!card.closest("svg");
      const [vw, vh] = [document.documentElement.clientWidth, innerHeight];
      if (b.left < -0.5 || b.top < -0.5 || b.right > vw + 0.5 || b.bottom > vh + 0.5) out.push(`card is not wholly in the window: ${[b.left, b.top, b.right, b.bottom].map(Math.round)} in ${vw}x${vh}`);
      // Topmost at the corners (a few px in) and the centre. For the ::after card the mark itself is what is hit.
      if (drawn) return out;
      const mid = { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 };
      const pts = [[b.left + 3, b.top + 3], [b.right - 3, b.top + 3], [b.left + 3, b.bottom - 3], [b.right - 3, b.bottom - 3], [mid.x, mid.y]];
      for (const [x, y] of pts as [number, number][]) {
        if (x < 0 || y < 0 || x >= vw || y >= vh) continue;
        const top = document.elementsFromPoint(x, y)[0];
        if (!top || !(pseudo ? m.contains(top) : card!.contains(top))) out.push(`something covers the card at ${Math.round(x)},${Math.round(y)}: ${top?.tagName.toLowerCase()}.${top?.getAttribute("class")}`);
      }
      // Not on its mark: no line of the mark meets the card.
      for (const r of m.getClientRects())
        if (r.width && r.height && !(b.left >= r.right || b.right <= r.left || b.top >= r.bottom || b.bottom <= r.top)) out.push(`card covers its mark: mark ${[r.left, r.top, r.right, r.bottom].map(Math.round)} card ${[b.left, b.top, b.right, b.bottom].map(Math.round)}`);
      return out;
    },
    /** Hover and tap need the mark under the point; says what is there if it is not the mark. */
    under(i: number, x: number, y: number): string {
      const m = marks()[i]!;
      const top = document.elementsFromPoint(x, y)[0];
      return top && !m.contains(top) && !top.contains(m) ? `${top.tagName.toLowerCase()}.${top.getAttribute("class")}` : "";
    },
    /** A bare spot of the page to tap, to close a card. */
    bare() {
      for (let y = innerHeight - 4; y > 4; y -= 8)
        for (let x = 4; x < innerWidth; x += 8) {
          const e = document.elementFromPoint(x, y);
          if (e === document.body || e === document.documentElement || e?.tagName === "MAIN") return { x, y };
        }
      // A page with no margin (the builds wall fills the window): any ground that is not a control, a mark or a card.
      for (let y = innerHeight - 4; y > 4; y -= 8)
        for (let x = 4; x < innerWidth; x += 8) {
          const e = document.elementFromPoint(x, y);
          if (e && !e.closest(`a, button, input, select, textarea, summary, label, [tabindex], ${CARD}, ${MARK}`)) return { x, y };
        }
      return null;
    },
    open() {
      return [...document.querySelectorAll(CARD)].filter((c) => getComputedStyle(c).display !== "none" && getComputedStyle(c).visibility === "visible").length +
        [...document.querySelectorAll(".check-mark")].filter((c) => getComputedStyle(c, "::after").display !== "none").length;
    },
  };
}

/** The marks to walk: a long run of like marks gives its first and last, the extremes each way, and a fixed sample. */
export function sample(group: Mark[], most = 8): Mark[] {
  if (group.length <= most) return group;
  const pick = new Set<Mark>([group[0]!, group.at(-1)!]);
  for (const f of [(m: Mark) => m.x, (m: Mark) => -m.x, (m: Mark) => m.y, (m: Mark) => -m.y]) pick.add(group.reduce((a, b) => (f(b) < f(a) ? b : a)));
  for (let k = 1; k <= 4; k++) pick.add(group[Math.round((k * (group.length - 1)) / 5)]!);
  return [...pick];
}

/** Opens every mark (a sample of long runs) by hover and focus, or by tap, and returns the faults and the counts. */
export async function walkCards(page: Page, touch: boolean): Promise<{ faults: string[]; counts: Counts }> {
  await page.evaluate(install);
  const found = await page.evaluate(() => (window as any).__sweep.collect() as { orphans: string[]; found: number; marks: Mark[] });
  const groups = new Map<string, Mark[]>();
  for (const m of found.marks) groups.set(m.group, [...(groups.get(m.group) ?? []), m]);
  const faults = found.orphans.map((o) => `a card nothing opens: ${o}`);
  const s = <T>(f: string, ...a: unknown[]) => page.evaluate(`window.__sweep.${f}(${a.map((x) => JSON.stringify(x)).join(",")})`) as Promise<T>;
  let walked = 0;
  for (const [group, all] of groups) {
    for (const m of sample(all)) {
      const at = `${group} #${m.i}`;
      const p = await s<{ x: number; y: number }>("place", m.i);
      const settle = async () => ((await s<number>("open")) ? "" : page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));
      const judge = async (how: string) => {
        await settle();
        for (const f of await s<string[]>("check", m.i)) faults.push(`${at} (${how}): ${f}`);
      };
      if (touch && m.link) continue; // a tap follows a link
      walked++;
      const cover = await s<string>("under", m.i, p.x, p.y);
      if (cover && !touch) faults.push(`${at}: the mark is covered by ${cover} where the pointer goes`);
      if (touch) {
        await page.touchscreen.tap(p.x, p.y);
        await judge("tap");
        const bare = await s<{ x: number; y: number } | null>("bare");
        if (!bare) faults.push(`${at} (tap): no bare spot in the window to tap, to close the card`);
        else {
          await page.touchscreen.tap(bare.x, bare.y);
          await settle();
          if ((await s<number>("open")) > 0) faults.push(`${at} (tap): a tap elsewhere left a card open`);
        }
      } else {
        await page.mouse.move(p.x, p.y);
        await judge("hover");
        await page.mouse.move(1, 1);
        if (m.focusable) {
          await s("focus", m.i);
          await judge("focus");
        }
      }
    }
  }
  const total = found.marks.length;
  return { faults, counts: { marks: found.found, walked, skipped: total - walked, unshown: found.found - total, cards: found.found + found.orphans.length, links: touch ? found.marks.filter((m) => m.link).length : 0 } };
}

/** Text over text, and text cut off by its box. */
export function textProblems(): string[] {
  const out: string[] = [];
  const boxes: { el: Element; r: DOMRect; t: string }[] = [];
  const y0 = scrollY;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  // Chrome says an SVG <text> inside a display:none <g> is visible; look up the tree.
  const noBox = (el: Element) => !!el.closest("svg") && [...(function* () { for (let a: Element | null = el; a; a = a.parentElement) yield a; })()].some((a) => getComputedStyle(a).display === "none");
  const clip = (r: DOMRect, el: Element, scrollers: boolean) => {
    // The part of r left after the ancestors that cut (and, if asked, the ones that scroll): null when none of it shows.
    let c = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    for (let a: Element | null = el; a && a !== document.documentElement; a = a.parentElement) {
      const o = getComputedStyle(a);
      if (!(scrollers ? /(hidden|clip|auto|scroll)/ : /(hidden|clip)/).test(o.overflowX + o.overflowY)) continue;
      const p = a.getBoundingClientRect();
      if (p.width < 2 || p.height < 2) return null; // a box of a pixel: the visually hidden
      c = { left: Math.max(c.left, p.left), top: Math.max(c.top, p.top), right: Math.min(c.right, p.right), bottom: Math.min(c.bottom, p.bottom) };
    }
    if (c.right <= c.left || c.bottom <= c.top) return "gone"; // wholly outside what clips it
    return c.right - c.left >= 2 && c.bottom - c.top >= 2 ? c : null; // under 2px: the visually hidden
  };
  // One text hides the other under a sticky or fixed header of its own (cells that scroll under a sticky column): not text over text.
  // Any other text that covers a text hides it from the reader, and is a fault.
  // A solid label over a surface the reader drags (data-lid: the weather map's date over the map) is a lid of the same kind: what
  // slides under it comes out with a drag. Only while its ground is opaque, so nothing shows through its words.
  const solid = (s: CSSStyleDeclaration) => {
    const alpha = s.backgroundColor.match(/[\d.]+/g);
    return s.backgroundImage !== "none" || (!!alpha && (alpha.length < 4 || +alpha[3]! > 0.9));
  };
  const lidded = (a: { el: Element }, b: { el: Element }) => {
    const lid = a.el.closest("[data-lid]") ?? b.el.closest("[data-lid]");
    return !!lid && lid.contains(a.el) !== lid.contains(b.el) && solid(getComputedStyle(lid));
  };
  const occluded = (a: { el: Element }, b: { el: Element }, x: number, y: number) => {
    if (lidded(a, b)) return true;
    // elementsFromPoint sees only the window: bring the spot into it (the boxes were measured at the first scroll).
    const top = y + y0;
    if (top - scrollY < 0 || top - scrollY >= innerHeight) scrollTo({ top: top - innerHeight / 2, behavior: "instant" });
    y = top - scrollY;
    const stack = document.elementsFromPoint(x, y);
    const [ia, ib] = [stack.indexOf(a.el), stack.indexOf(b.el)];
    if (ia < 0 || ib < 0) return false;
    const upper = stack[Math.min(ia, ib)]!;
    const s = getComputedStyle(upper);
    return /sticky|fixed/.test(s.position) && solid(s);
  };
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    const t = (n.textContent ?? "").trim();
    if (!el || !t || el.closest("script, style, noscript, template, [hidden]") || !el.checkVisibility({ checkVisibilityCSS: true, opacityProperty: true } as any) || noBox(el)) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) {
      if (r.width < 2 || r.height < 2 || r.right <= 0 || r.bottom + scrollY <= 0) continue; // the visually hidden, or parked off the left or top edge of the page (a skip link): no scroll brings it in
      const c = clip(r, el, true);
      const cut = clip(r, el, false);
      if (!c || !cut) continue;
      const lost = cut === "gone" ? Infinity : Math.max(0, r.right - cut.right, cut.left - r.left, r.bottom - cut.bottom, cut.top - r.top);
      if (c === "gone" && cut !== "gone") continue; // only a scroller hides it: it scrolls into view
      // Cut off by its box: more than a letter's width of it lies outside what clips it, and no ancestor truncates by design.
      const designed = (e: Element | null): boolean => !!e && (getComputedStyle(e).textOverflow === "ellipsis" || ((getComputedStyle(e) as any).webkitLineClamp ?? "none") !== "none" || designed(e.parentElement));
      if (lost > 3 && !designed(el)) out.push(`text cut off by its box (${lost === Infinity ? "wholly" : Math.round(lost) + "px"}): ${el.tagName.toLowerCase()}.${el.getAttribute("class")} "${t.slice(0, 30)}"`);
      // A glyph's box holds its leading and the space for tall and low letters: the middle three fifths is where the ink is.
      if (c === "gone") continue;
      const trim = (c.bottom - c.top) * 0.2;
      boxes.push({ el, r: new DOMRect(c.left, c.top + trim, c.right - c.left, c.bottom - c.top - 2 * trim), t });
    }
  }
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const [a, b] = [boxes[i]!, boxes[j]!];
      if (a.el === b.el) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w < 2 || h < 2) continue;
      const small = Math.min(a.r.width * a.r.height, b.r.width * b.r.height);
      if ((w * h) / small > 0.15 && !occluded(a, b, Math.max(a.r.left, b.r.left) + w / 2, Math.max(a.r.top, b.r.top) + h / 2)) out.push(`text over text (${Math.round(w)}x${Math.round(h)}px): ${a.el.tagName.toLowerCase()}.${a.el.getAttribute("class")} "${a.t.slice(0, 24)}" and ${b.el.tagName.toLowerCase()}.${b.el.getAttribute("class")} "${b.t.slice(0, 24)}"`);
    }
  scrollTo({ top: y0, behavior: "instant" });
  return out;
}

/** One test for each page of a site: its text at four widths and its cards at two. `open` loads the page (the apex serves its live
 *  feeds first); `hasCards` names pages that must hold cards, so a sweep that finds none there fails instead of passing quietly.
 *  Two loads a page: a phone's width and a desktop's, each resized to the width between; the card walk comes last, as it opens cards. */
export function sweepSpec(pages: { name: string; path: string }[], open: (page: Page, path: string) => Promise<void>, hasCards: string[] = []): void {
  for (const { name, path } of pages) {
    test(`${name}: every card opens whole, and no text is over text or cut off`, async ({ page, hasTouch }) => {
      test.setTimeout(90_000);   // home has 52 cards to open at two widths: a limit for a stuck page, not for a busy machine
      const found: string[] = [];
      // [load width, the width after resizing]; a touch device keeps its own window.
      const plan = hasTouch ? [[page.viewportSize()!.width, 0]] : [[390, 320], [1280, 820]];
      for (const [width, narrower] of plan as [number, number][]) {
        await page.setViewportSize({ width, height: hasTouch ? page.viewportSize()!.height : width < 800 ? 844 : 800 });
        await open(page, path);
        const text = async (w: number) => found.push(...(await page.evaluate(textProblems)).map((f) => `${w}px: ${f}`));
        await text(width);
        if (narrower) {
          await page.setViewportSize({ width: narrower, height: 800 });
          await text(narrower);
          await page.setViewportSize({ width, height: width < 800 ? 844 : 800 });
        }
        await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
        const { faults, counts } = await walkCards(page, hasTouch);
        console.log(`sweep ${test.info().project.name} ${name} ${width}px: ${JSON.stringify(counts)}`);
        if (hasCards.includes(name) || counts.cards > 0) expect(counts.walked + counts.links, `${name} has cards but the sweep found no mark to open`).toBeGreaterThan(0);
        found.push(...faults.map((f) => `${width}px: ${f}`));
      }
      expect(found).toEqual([]);
    });
  }
}
