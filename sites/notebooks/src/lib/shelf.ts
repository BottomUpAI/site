// The shelf (LOOK=chart): a notebook as a spine, its cells in order from the top: the prose cells light, the code cells dark,
// a code cell with a picture in its output brass. One unit of height per cell, so a spine's path is whole numbers.
// Pure geometry; components/Shelf.astro draws it.
import type { Cell } from "./notebook.ts";

export type Spine = { cells: number; code: number; pictures: number; md: string; img: string };

/** The runs of one kind of cell as the path of a stretched `1 x cells` board: each run a stroke one unit wide, `v<length>`,
 *  the next reached by a relative move. */
export function spineOf(cells: Cell[]): Spine {
  let md = "";
  let img = "";
  // Where each path's pen is, in cells down the board (x is the middle, .5).
  let mdAt = 0;
  let imgAt = 0;
  let code = 0;
  let pictures = 0;
  const kind = (c: Cell) => (c.kind === "markdown" ? "m" : c.outputs.some((o) => o.kind === "image") ? "i" : "c");
  for (let i = 0, run = 0; i < cells.length; i += run) {
    const k = kind(cells[i]!);
    run = 1;
    while (i + run < cells.length && kind(cells[i + run]!) === k) run++;
    if (k === "m") {
      md += md === "" ? `M.5 ${i}v${run}` : `m0 ${i - mdAt}v${run}`;
      mdAt = i + run;
    }
    if (k === "i") {
      img += img === "" ? `M.5 ${i}v${run}` : `m0 ${i - imgAt}v${run}`;
      imgAt = i + run;
    }
    if (k !== "m") code += run;
    if (k === "i") pictures += run;
  }
  return { cells: cells.length, code, pictures, md, img };
}

/** How tall a spine stands, in px: 0.7 a cell, to a ceiling, so the longest notebook is no taller than a phone's first screen. */
export const SCALE = 0.7;
export const CEILING = 190;
export const heightOf = (cells: number) => Math.min(CEILING, Math.max(18, Math.round(cells * SCALE)));
