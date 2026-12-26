// The shelf's measures (lib/shelf.ts): a book is as tall as its cells, as thick as its sections.
import { describe, expect, test } from "vitest";
import type { Cell } from "../../src/lib/notebook.ts";
import { designOf, linesOf, litOf, sectionsOf, sizeOf, STOCK, stepOf, thicknessOf, wearOf } from "../../src/lib/shelf.ts";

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
    // Lettered in small capitals, 7.6px a letter estimated, between a head and a foot compartment of 40px at least (bindings 2).
    expect(linesOf("Arrays 5: two pointers from the ends", 1, false)).toBe(3);
    expect(linesOf("Arrays 5: two pointers from the ends", 5, false)).toBe(2);
    expect(linesOf("Arrays 5: two pointers from the ends", 10, false)).toBe(2);
  });
  test("a word longer than a line is broken across lines, and a title no book can hold is lettered smaller", () => {
    const word = "Supercalifragilisticexpialidocious_withoutanyspaces";
    expect(linesOf(word, 1, false)).toBeGreaterThan(3);
    expect(sizeOf(word, 1, 1, false)).toMatchObject({ thick: 4 });
    expect(sizeOf("x".repeat(400), 1, 1, false).tight).toBe(true);
    expect(sizeOf("Rays", 1, 1, false).tight).toBeUndefined();
  });
  test("a title also breaks after a hyphen, as the browser does", () => {
    expect(linesOf("02-rough-edges", 1, true)).toBe(2);
  });
  test("a book is as big as its cells and sections say, or bigger when its title needs it, never smaller", () => {
    expect(sizeOf("Rays", 100, 3, true)).toEqual({ step: 4, thick: 2 });
    expect(sizeOf("Arrays 5: two pointers from the ends", 28, 1, false)).toEqual({ step: 1, thick: 4 });
    const long = sizeOf("A notebook whose title goes on for rather longer than anyone would like to letter by hand", 1, 1, true);
    expect(long.thick).toBe(4);
    expect(linesOf("A notebook whose title goes on for rather longer than anyone would like to letter by hand", long.step, true)).toBeLessThanOrEqual(3);
  });
  test("a subject keeps its binding: the six there are have theirs, any other the same one from a hash every time", () => {
    expect(["shaders", "rays", "arrays", "cnns", "tensors", "arena-preparation"].map(designOf)).toEqual([0, 1, 2, 3, 4, 5]);
    const odd = designOf("astronomy");
    expect(odd).toBeGreaterThanOrEqual(6);
    expect(odd).toBeLessThan(6 + STOCK);
    expect(designOf("astronomy")).toBe(odd);
    expect(new Set(["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l"].map(designOf)).size).toBeGreaterThan(3);
  });
  test("wear is the days since it was begun, against the latest start", () => {
    expect([wearOf("2026-12-26", "2026-12-26"), wearOf("2026-12-21", "2026-12-26"), wearOf("2026-12-10", "2026-12-26"), wearOf("garbled", "2026-12-26"), wearOf(undefined, undefined)]).toEqual([0, 1, 2, 0, 0]);
  });
  test("the lit book is the first not complete", () => {
    expect(litOf([{ id: "a", status: "complete" }, { id: "b", status: "in-progress" }])).toBe("b");
    expect(litOf([{ id: "a", status: "complete" }])).toBeUndefined();
  });
});
