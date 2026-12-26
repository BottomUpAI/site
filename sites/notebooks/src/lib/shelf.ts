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

/** Lines a title takes up a spine of this height step (168px at 1, 16px a step more, less the padding, the edge and the
 *  number), wrapped at its spaces: about 6.8px a letter. */
export function linesOf(title: string, step: number, numbered: boolean): number {
  const room = Math.floor((152 + 16 * step - 15 - (numbered ? 15 : 0)) / 6.8);
  let lines = 1, at = 0;
  for (const w of title.split(/\s+/)) {
    if (at > 0 && at + 1 + w.length > room) { lines++; at = w.length; } else at += (at > 0 ? 1 : 0) + w.length;
  }
  return lines;
}

/** Lines each thickness holds. */
const HOLDS = [0, 1, 2, 2, 3];

/** A book's height step and thickness. Every book carries its whole title: one too small for it is made thicker, then taller. */
export function sizeOf(title: string, cells: number, sections: number, numbered: boolean): { step: number; thick: number } {
  const thick = thicknessOf(sections);
  for (let step = stepOf(cells); step <= 10; step++)
    for (let t = thick; t <= 4; t++) if (linesOf(title, step, numbered) <= HOLDS[t]!) return { step, thick: t };
  return { step: 10, thick: 4 };
}
