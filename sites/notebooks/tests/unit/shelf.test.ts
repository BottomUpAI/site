// The shelf's measures (lib/shelf.ts): a book is as tall as its cells, as thick as its sections.
import { describe, expect, test } from "vitest";
import type { Cell } from "../../src/lib/notebook.ts";
import { linesOf, litOf, sectionsOf, sizeOf, stepOf, thicknessOf } from "../../src/lib/shelf.ts";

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
  test("a title wraps at its spaces", () => {
    expect(linesOf("Rays", 1, false)).toBe(1);
    expect(linesOf("Arrays 5: two pointers from the ends", 1, false)).toBe(2);
    expect(linesOf("Arrays 5: two pointers from the ends", 10, false)).toBe(1);
  });
  test("a book is as big as its cells and sections say, or bigger when its title needs it, never smaller", () => {
    expect(sizeOf("Rays", 100, 3, true)).toEqual({ step: 4, thick: 2 });
    expect(sizeOf("Arrays 5: two pointers from the ends", 28, 1, false)).toEqual({ step: 1, thick: 2 });
    const long = sizeOf("A notebook whose title goes on for rather longer than anyone would like to letter by hand", 1, 1, true);
    expect(long.thick).toBe(4);
    expect(linesOf("A notebook whose title goes on for rather longer than anyone would like to letter by hand", long.step, true)).toBeLessThanOrEqual(3);
  });
  test("the lit book is the first not complete", () => {
    expect(litOf([{ id: "a", status: "complete" }, { id: "b", status: "in-progress" }])).toBe("b");
    expect(litOf([{ id: "a", status: "complete" }])).toBeUndefined();
  });
});
