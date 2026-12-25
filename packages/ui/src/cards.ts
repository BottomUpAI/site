// Hover and focus cards, the one script (WCAG 1.4.13, Content on Hover or
// Focus). The card is shown by CSS alone, under the pointer or the keyboard's
// focus (styles/cards.css and each page's own rules), so the page works with
// no script and a card never needs this file to open. What CSS cannot do is
// close a card without moving the pointer or the focus: the Escape key.
//
// Escape sets `data-cards-closed` on the root element, and cards.css hides
// every card while it is set. The flag clears when the reader goes on to
// something else: focus moves (focusin), or the pointer enters a different
// mark. A card is then shown again if its mark is still under the pointer or
// focused, which is only ever on the reader's own move.
//
// A check mark's card is made of
// pseudo-elements, flush under their mark; the script keeps them inside the
// window (--card-left, data-above).
//
// A card that sits under its mark in a row of marks that wraps (a month of
// days) would be under the row's last line, past other marks, so the script
// also puts such a card flush under its own mark, as the page's CSS does for a
// row of one line. Without the script the card stays under the row.
//
// Nothing here writes a name, a description or any text.

/** The root attribute that hides every card (see styles/cards.css). */
export const CLOSED = "data-cards-closed";

/** What a card hangs from: a mark with a described-by card, or one of the
 *  marks whose card is a pseudo-element (the check mark, a day's square, an
 *  inline quote). */
const MARK = "[aria-describedby], .turn > .rail, .check-mark, .said-inline";

/** Marks whose card goes under them (the card is the mark's next sibling). */
const UNDER = ".cell, .dot, .light, .nb, .said-inline, .m, .word";

/** The gap between a mark and the card under it, in pixels (cards.css's strip bridges it). */
export const GAP = 4;

/** Where a card's left edge goes: under the mark's left edge, kept inside its
 *  box (the card's offset parent) and, when given where the box is (`boxLeft`)
 *  and how wide the window is (`view`), inside the window: a row inset from the
 *  window's edge can be narrower than its card. Pure, so it can be tested
 *  without layout. */
export function leftUnder(markLeft: number, cardWidth: number, boxWidth: number, boxLeft = 0, view = Infinity): number {
  const inBox = Math.max(0, Math.min(markLeft, boxWidth - cardWidth));
  return Math.max(-boxLeft, Math.min(inBox, view - boxLeft - cardWidth));
}

/** Whether a card of `height` goes above the mark's line (`top` to `bottom`, in
 *  the window of `view` pixels, `gap` apart) rather than below it: only when it would run
 *  off the bottom of the window and fits above. Pure, so it can be tested
 *  without layout. */
export function goesAbove(top: number, bottom: number, height: number, view: number, gap = GAP): boolean {
  return bottom + gap + height > view && top - gap - height >= 0;
}

/** Puts `mark`'s card flush under it, if the card is placed against a box. A
 *  mark that wraps over lines (an inline quote) gets its card under the line
 *  the pointer is on, else under its last. */
function place(mark: HTMLElement, at?: { x: number; y: number }): void {
  const card = mark.nextElementSibling as HTMLElement | null;
  if (!card?.classList.contains("card")) return;
  const box = card.offsetParent as HTMLElement | null;
  if (!box || getComputedStyle(card).position !== "absolute") return;
  const lines = [...mark.getClientRects()];
  const line = lines.find((r) => at && at.x >= r.left && at.x <= r.right && at.y >= r.top && at.y <= r.bottom) ?? lines.at(-1);
  if (!line) return;
  // A hidden card has no width yet: show it for the measure, then let CSS decide.
  const shown = card.style.display;
  card.style.display = "block";
  const { offsetWidth: width, offsetHeight: height } = card;
  card.style.display = shown;
  const edge = box.getBoundingClientRect();
  const above = goesAbove(line.top, line.bottom, height, mark.ownerDocument.documentElement.clientHeight);
  card.toggleAttribute("data-above", above);
  // The page's own CSS may centre a card on a mark by --x (the council page); placed here, it is already right.
  card.style.transform = "none";
  card.style.top = `${(above ? line.top - GAP - height : line.bottom + GAP) - edge.top - box.clientTop}px`;
  card.style.left = `${leftUnder(line.left - edge.left - box.clientLeft, width, box.clientWidth, edge.left + box.clientLeft, mark.ownerDocument.documentElement.clientWidth)}px`;
}

/** Marks whose card is a pseudo-element, flush under the mark: a council
 *  turn's check mark. */
const LABELED = ".check-mark";

/** The root attribute that says the script is running: the pseudo-element
 *  cards hang from their marks only then (see authorship.css);
 *  without it they keep their old, script-free places. */
export const READY = "data-cards";

/** Keeps a label inside the window: sets `--card-left` on the square, the
 *  label's offset from the square's left edge. */
function keepInside(mark: HTMLElement): void {
  // Show the label for a moment, to measure it, as :hover will.
  mark.setAttribute("data-measure", "");
  const label = getComputedStyle(mark, "::after");
  const [width, height] = [Number.parseFloat(label.width), Number.parseFloat(label.height)];
  mark.removeAttribute("data-measure");
  if (Number.isNaN(width) || Number.isNaN(height)) return;
  const at = mark.getBoundingClientRect();
  const root = mark.ownerDocument.documentElement;
  mark.style.setProperty("--card-left", `${leftUnder(at.left, width, root.clientWidth) - at.left}px`);
  mark.toggleAttribute("data-above", goesAbove(at.top, at.bottom, height, root.clientHeight, 0));
}

/** The nearest element matching `selector` that `e`'s target is or is inside.
 *  (No instanceof: the target may belong to another window.) */
const markOf = (e: Event, selector: string) => (e.target as Element | null)?.closest?.(selector) ?? null;

/** Puts the card of the mark `e` is on where it goes, as the pointer or focus arrives. */
function settle(e: Event): void {
  const mark = markOf(e, UNDER);
  const at = "clientX" in e ? { x: (e as MouseEvent).clientX, y: (e as MouseEvent).clientY } : undefined;
  if (mark) place(mark as HTMLElement, at);
  const label = markOf(e, LABELED);
  if (label) keepInside(label as HTMLElement);
}

const enabled = new WeakMap<Document, () => void>();

/**
 * Lets Escape close the open card, without moving focus or the pointer.
 * Safe to call more than once on a document (the second call does nothing).
 * Returns a function that removes the handlers.
 *
 * A page with cards loads this through `<Cards />` (Cards.astro), once per
 * page, so pages without cards carry no script. Its cards follow the shared
 * rules (styles/cards.css). Call it directly only from a page's own script.
 */
export function enableCards(doc: Document): () => void {
  const had = enabled.get(doc);
  if (had) return had;
  const root = doc.documentElement;
  root.setAttribute(READY, "");
  /** The mark the pointer was last over, and the one Escape closed. */
  let under: Element | null = null;
  let closedOn: Element | null = null;
  const open = () => {
    root.removeAttribute(CLOSED);
    closedOn = null;
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    root.setAttribute(CLOSED, "");
    closedOn = under;
  };
  const onOver = (e: Event) => {
    settle(e);
    under = markOf(e, MARK);
    if (root.hasAttribute(CLOSED) && under !== closedOn) open();
  };
  /** A tap away from the marks closes the open card. Safari on a phone or tablet does neither thing that closes it elsewhere: a tap on
   *  bare paper leaves the last mark both hovered and focused. A tap on the card itself leaves it open. */
  const onDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse" || markOf(e, `${MARK}, .card`)) return;
    root.setAttribute(CLOSED, "");
    under = closedOn = null; // so that the next tap on any mark, the same one too, opens its card
    const focused = doc.activeElement as HTMLElement | null;
    if (focused?.matches(MARK)) focused.blur();
  };
  doc.addEventListener("keydown", onKey);
  doc.addEventListener("pointerdown", onDown);
  doc.addEventListener("pointerover", onOver);
  const onFocus = (e: Event) => {
    open();
    settle(e);
  };
  doc.addEventListener("focusin", onFocus);
  const off = () => {
    doc.removeEventListener("keydown", onKey);
    doc.removeEventListener("pointerdown", onDown);
    doc.removeEventListener("pointerover", onOver);
    doc.removeEventListener("focusin", onFocus);
    root.removeAttribute(CLOSED);
    root.removeAttribute(READY);
    enabled.delete(doc);
  };
  enabled.set(doc, off);
  return off;
}
