// The shelf's geometry (lib/shelf.ts): a spine is a notebook's cells in order.
import { describe, expect, test } from "vitest";
import type { Cell } from "../../src/lib/notebook.ts";
import { CEILING, heightOf, spineOf } from "../../src/lib/shelf.ts";

const md: Cell = { kind: "markdown", html: "" };
const code = (n: number, pic = false): Cell => ({ kind: "code", number: n, html: "", outputs: pic ? [{ kind: "image", file: "a.png", width: 1, height: 1 }] : [] });

describe("spineOf", () => {
  test("runs of prose and of pictures are strokes in cell units; code is the board itself", () => {
    const s = spineOf([md, md, code(1), code(2, true), code(3, true), md]);
    expect(s.cells).toBe(6);
    expect(s.md).toBe("M.5 0v2m0 3v1");
    expect(s.img).toBe("M.5 3v2");
    expect(s.code).toBe(3);
    expect(s.pictures).toBe(2);
  });

  test("an empty notebook is an empty spine", () => expect(spineOf([])).toMatchObject({ cells: 0, md: "", img: "" }));

  test("height follows the cell count, with a floor and a ceiling", () => {
    expect(heightOf(1)).toBe(30);
    expect(heightOf(100)).toBe(100);
    expect(heightOf(100000)).toBe(CEILING);
  });
});
