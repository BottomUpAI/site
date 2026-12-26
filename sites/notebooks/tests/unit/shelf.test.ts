// The shelf's measures (lib/shelf.ts): a book is as tall as its cells, as thick as its sections.
import { describe, expect, test } from "vitest";
import type { Cell } from "../../src/lib/notebook.ts";
import { litOf, sectionsOf, stepOf, thicknessOf, titleFits } from "../../src/lib/shelf.ts";

const md = (html: string): Cell => ({ kind: "markdown", html });
const code: Cell = { kind: "code", number: 1, html: "", outputs: [] };

describe("shelf", () => {
  test("sections are the prose cells that open a level-2 heading, and there is at least one", () => {
    expect(sectionsOf([md("<h2 id=a>A</h2>"), code, md("<p>x</p>"), md("<h2>B</h2>")])).toBe(2);
    expect(sectionsOf([code])).toBe(1);
    expect(sectionsOf([md("<h3>no</h3>")])).toBe(1);
  });
  test("height in steps of 28 cells, 1 to 10", () => {
    expect([1, 28, 29, 100, 272, 9999].map(stepOf)).toEqual([1, 1, 2, 4, 10, 10]);
  });
  test("thickness 1 to 4", () => expect([1, 2, 3, 4, 5, 7, 8, 30].map(thicknessOf)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]));
  test("a spine letters its title only when the whole title fits", () => {
    expect(titleFits("Every kind of output", 1, true)).toBe(false);
    expect(titleFits("Every kind of output", 6, true)).toBe(true);
    expect(titleFits("A long notebook", 4, false)).toBe(true);
    expect(titleFits("A long notebook", 4, true)).toBe(false);
    expect(titleFits("Markdown, start to finish", 3, false)).toBe(false);
  });
  test("the lit book is the first not complete", () => {
    expect(litOf([{ id: "a", status: "complete" }, { id: "b", status: "in-progress" }])).toBe("b");
    expect(litOf([{ id: "a", status: "complete" }])).toBeUndefined();
  });
});
