// One Tab stop per row of marks, arrow keys inside it. Shared by home's live
// slots (render.ts, live.ts) and the council page, so the behaviour exists once.
// (WAI-ARIA Authoring Practices, "roving tabindex": one item of a composite
// has tabindex 0, the others -1, and the keys move the 0.)
//
// A ROW is any element with `data-row`: home marks each live slot (#dots,
// #cards, ..., #incidents; LiveSlots.astro), the council page its rows of marks
// and its list of checked turns. A row is a flat run of marks in document
// order; a mark's card, a spark and any other node between them are not marks.
//
// A MARK is an element matching `MARK`, the one definition of what roves. It
// lists every kind of mark either page draws, by class:
//   .cell        a square of a row (days, hours, counts, incidents; a link too
//                when an incident has a postmortem: `a.cell`)
//   .dot         one of today's items
//   .light       a system's or an agent's light
//   .nb          the notebook in progress
//   .rail        a turn's speaker label (focusable, shows the turn's card)
//   .check-mark  the shape after a turn's text
//   .m           the council page's mark (lanes, strips, chips)
// A new kind of mark is a new entry in `MARK` and nothing else. A class that
// names a mark here must not be used for something else inside a row.
//
// A row's marks are those on screen: one inside `[hidden]`, or one that CSS
// hides (`display: none`, `content-visibility`, `visibility: hidden`: a narrow
// screen drops some), is skipped, so the tab stop is never left on a mark no
// one can reach. `settleRoving` gives the row exactly one tabindex 0: the mark
// that has it if that one is shown, else the first shown mark; every other mark
// gets -1 (so they stay focusable by script and by click). A row with no shown
// mark has no stop. The focused mark takes the stop, so Tab leaves the row, and
// Tab or Shift+Tab back lands on the last mark focused.
//
// Keys, with no modifier: Left/Right and Home/End move along the row; a
// `data-flat` row also takes Up/Down as Left/Right (home's slots are not flat:
// Up/Down scroll the page there). In a row
// inside a `data-grid` that is not flat, Up/Down move to the nearest mark by
// `data-x` (0 to 1) in the next row that has one (the council page's lanes).
// In a right-to-left row Left and Right swap. A row nested in a row keeps its
// own marks. A redraw that replaces a row's marks goes through `keepPosition`.
// The ends of a row do not wrap; a key that goes nowhere is left to the browser.
//
// A turns slot (home's #council-today) is one row of every `.rail` and
// `.check-mark` in it, in document order: rail, its check mark if it has one,
// the next rail, and so on. One Tab stop for the slot; arrows step through them.
//
// Nothing here reads feed text, adds a word or changes a name: only tabindex
// and focus.

/** What counts as a mark (see the header). The single definition. */
export const MARK = ".m, .cell, .dot, .light, .nb, .rail, .check-mark";
const KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"];

const shown = (el: HTMLElement) =>
  !el.closest("[hidden]") && (typeof el.checkVisibility !== "function" || el.checkVisibility({ visibilityProperty: true } as CheckVisibilityOptions));
/** The marks that belong to `row` itself: a row nested in it keeps its own. */
const ownMarks = (row: Element) => [...row.querySelectorAll<HTMLElement>(MARK)].filter((m) => m.closest("[data-row]") === row);
const marksOf = (row: Element) => ownMarks(row).filter(shown);
const rtl = (row: Element) => row.ownerDocument.defaultView?.getComputedStyle(row).direction === "rtl";
const xOf = (el: HTMLElement) => Number(el.getAttribute("data-x") ?? 0);

/** Gives each row in `root` (and `root` itself, if it is one) its one tab
 *  stop: the shown mark that has it, else the first shown mark. Call it after
 *  a row is drawn or redrawn and after the screen's width changes. */
export function settleRoving(root: ParentNode): void {
  const rows = [...root.querySelectorAll("[data-row]")];
  if ("matches" in root && (root as Element).matches("[data-row]")) rows.unshift(root as Element);
  for (const row of rows) {
    const keep = marksOf(row).find((m) => m.getAttribute("tabindex") === "0") ?? marksOf(row)[0];
    for (const m of ownMarks(row)) m.setAttribute("tabindex", m === keep ? "0" : "-1");
  }
}

/** Runs `redraw`, which replaces a row's marks, and keeps the reader's place:
 *  the stop (and focus, if it was inside the row) goes to the mark at the same
 *  position as before, or the last one if there are fewer now. Without a
 *  redraw's help the stop would fall back to the first mark and focus to the
 *  page. `redraw` must leave the row shown, or focus cannot return. */
export function keepPosition(row: Element, redraw: () => void): void {
  const before = marksOf(row);
  const active = row.ownerDocument.activeElement;
  const focused = before.findIndex((m) => m === active || m.contains(active));
  const held = before.findIndex((m) => m.getAttribute("tabindex") === "0");
  redraw();
  settleRoving(row);
  const now = marksOf(row);
  const at = focused >= 0 ? focused : held;
  if (at < 0 || now.length === 0) return;
  const to = now[Math.min(at, now.length - 1)]!;
  for (const m of ownMarks(row)) m.setAttribute("tabindex", m === to ? "0" : "-1");
  if (focused >= 0) to.focus();
}

function move(from: HTMLElement, to: HTMLElement): void {
  from.setAttribute("tabindex", "-1");
  to.setAttribute("tabindex", "0");
  to.focus();
}

/** The mark an arrow (or Home/End) key leads to from `target`, if any. */
export function arrowTarget(target: HTMLElement, key: string): HTMLElement | undefined {
  const row = target.closest("[data-row]");
  if (!row) return undefined;
  const marks = marksOf(row);
  const i = marks.indexOf(target);
  if (i < 0) return undefined;
  const flat = row.hasAttribute("data-flat");
  if (rtl(row) && (key === "ArrowLeft" || key === "ArrowRight")) key = key === "ArrowLeft" ? "ArrowRight" : "ArrowLeft";
  if (key === "Home") return marks[0];
  if (key === "End") return marks[marks.length - 1];
  if (key === "ArrowRight" || (flat && key === "ArrowDown")) return marks[i + 1];
  if (key === "ArrowLeft" || (flat && key === "ArrowUp")) return marks[i - 1];
  if (flat || (key !== "ArrowDown" && key !== "ArrowUp")) return undefined;
  const grid = row.closest("[data-grid]");
  if (!grid) return undefined;
  const rows = [...grid.querySelectorAll("[data-row]")];
  const step = key === "ArrowDown" ? 1 : -1;
  for (let r = rows.indexOf(row) + step; r >= 0 && r < rows.length; r += step) {
    const near = marksOf(rows[r]!);
    if (near.length === 0) continue;
    return near.reduce((best, m) => (Math.abs(xOf(m) - xOf(target)) < Math.abs(xOf(best) - xOf(target)) ? m : best));
  }
  return undefined;
}

/** Listens once, on the document, for the keys and for focus. */
export function enableRoving(doc: Document): void {
  doc.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !KEYS.includes(e.key)) return;
    const target = (e.target as Element | null)?.closest?.<HTMLElement>(MARK);
    if (!target) return;
    const to = arrowTarget(target, e.key);
    if (to && to !== target) {
      e.preventDefault();
      move(target, to);
    }
  });
  doc.addEventListener("focusin", (e) => {
    const target = (e.target as Element | null)?.closest?.<HTMLElement>(MARK);
    const row = target?.closest("[data-row]");
    if (!target || !row) return;
    // The closest row: marks of a row nested in it are not this row's.
    if (target.closest("[data-row]") !== row) return;
    for (const m of ownMarks(row)) m.setAttribute("tabindex", m === target ? "0" : "-1");
  });
}

/** Settles every row again after the window's or the page's width changes (a
 *  resize, a zoom, a rotation): a narrow screen may hide the mark that held a
 *  row's stop. `after` runs first (the council page lays its lanes out there).
 *  Watches the window, and `main` if the page has one. */
export function watchRoving(doc: Document, wait = 80, after?: () => void): void {
  const win = doc.defaultView;
  if (!win) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      after?.();
      settleRoving(doc);
    }, wait);
  };
  win.addEventListener("resize", later);
  const box = doc.querySelector("main");
  if (box && typeof win.ResizeObserver === "function") new win.ResizeObserver(later).observe(box);
}
