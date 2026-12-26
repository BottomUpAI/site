// The shelf (LOOK=chart): a notebook as a book. Its height is its cell count (in steps, so a class can carry it: no inline
// style), its thickness the number of sections it has (the prose cells that open with a level-2 heading). Pure; components/Shelf.astro draws it.
import type { Cell } from "./notebook.ts";

/** Sections: markdown cells that open a level-2 heading, at least one. */
export const sectionsOf = (cells: Cell[]) => Math.max(1, cells.filter((c) => c.kind === "markdown" && /<h2[\s>]/.test(c.html)).length);

/** Height step 1..10: a step is 28 cells, the shortest book is a step, the tallest ten. */
export const stepOf = (cells: number) => Math.min(10, Math.max(1, Math.ceil(cells / 28)));

/** Thickness 1..4 by sections: up to 2, 4, 7, more. */
export const thicknessOf = (sections: number) => (sections <= 2 ? 1 : sections <= 4 ? 2 : sections <= 7 ? 3 : 4);

/** The next book in a series: the first one not complete, else none. */
export const litOf = (books: { id: string; status: string }[]) => books.find((b) => b.status !== "complete")?.id;

/** Lines a title takes up a spine of this height step (232px at 1, 16px a step more, less the two compartments, the piece's margins and its
 *  padding, and a numbered book's number), wrapped at its spaces and after its hyphens: about 7.6px a letter (small capitals in the display face). */
export function linesOf(title: string, step: number, numbered: boolean): number {
  const room = Math.floor((216 + 16 * step - 108 - (numbered ? 30 : 0)) / 7.6);
  let lines = 1, at = 0;
  for (const w of title.split(/\s+|(?<=-)/).filter(Boolean)) {
    const over = Math.ceil(w.length / room) - 1;   // a word longer than a line is broken across lines
    if (over > 0) { lines += (at > 0 ? 1 : 0) + over; at = w.length - over * room; }
    else if (at > 0 && at + 1 + w.length > room) { lines++; at = w.length; }
    else at += (at > 0 ? 1 : 0) + w.length;
  }
  return lines;
}

/** Lines each thickness holds. */
const HOLDS = [0, 1, 2, 2, 3];

/** A book's height step and thickness. Every book carries its whole title: one too small for it is made thicker, then taller, and one that no book can hold is lettered smaller (`tight`). */
export function sizeOf(title: string, cells: number, sections: number, numbered: boolean): { step: number; thick: number; tight?: true } {
  const thick = thicknessOf(sections);
  for (let step = stepOf(cells); step <= 10; step++)
    for (let t = thick; t <= 4; t++) if (linesOf(title, step, numbered) <= HOLDS[t]!) return { step, thick: t };
  return { step: 10, thick: 4, tight: true };   // even the largest book cannot hold it at full size: it is lettered smaller
}

/** How many books the shelf's tip rules (one per book, in styles/shelf.css) reach. */
export const TIPS = 60;

/** Bindings. A subject has one, so a series reads as a set on the shelf. The six subjects there are have theirs by name; any other
 *  takes one of the eight further designs by a hash of its id, the same one every time. Styled by `.d<n>` in styles/shelf.css. */
export const NAMED_DESIGNS: Record<string, number> = { shaders: 0, rays: 1, arrays: 2, cnns: 3, tensors: 4, "arena-preparation": 5 };
export const STOCK = 8;
export function designOf(subject: string): number {
  const named = Object.hasOwn(NAMED_DESIGNS, subject) ? NAMED_DESIGNS[subject] : undefined;
  if (named !== undefined) return named;
  let h = 2166136261;
  for (const ch of subject) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return Object.keys(NAMED_DESIGNS).length + (h % STOCK);
}

/** Wear 0..2: how long ago it was begun, by the days between its start and the latest start on the shelf (a book is worn by
 *  the years it has stood; these stand for weeks). Dates are YYYY-MM-DD; one that does not read is the newest. */
export function wearOf(started: string | undefined, newest: string | undefined): number {
  const t = (d: string | undefined) => (d && /^\d{4}-\d\d-\d\d/.test(d) ? Date.parse(d.slice(0, 10)) : NaN);
  const days = (t(newest) - t(started)) / 864e5;
  return Number.isFinite(days) ? (days < 3 ? 0 : days < 7 ? 1 : 2) : 0;
}
