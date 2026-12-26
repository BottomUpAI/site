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

/** Whether a title can be lettered whole up a spine of this height step (44px at 1, 24px a step more), less the book's
 *  padding and edge, and its number when it has one. A title that would be cut short is not lettered at all: "Ma…" names nothing. */
export const titleFits = (title: string, step: number, numbered: boolean) =>
  title.length * 6.6 <= 20 + 24 * step - 15 - (numbered ? 15 : 0);
