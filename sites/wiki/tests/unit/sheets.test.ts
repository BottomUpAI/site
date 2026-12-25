// The drawer's geometry (lib/sheets.ts).
import { describe, expect, test } from "vitest";
import { axisOf, beadsOf, stackShadow } from "../../src/lib/sheets.ts";

const pages = [{ revisions: ["2026-12-06", "2026-12-09", "2026-12-09"] }, { revisions: ["2026-12-14"] }];

describe("sheets", () => {
  test("the axis runs from the first revision of any page to the last", () => {
    expect(axisOf(pages)).toEqual({ from: "2026-12-06", to: "2026-12-14", days: 8 });
    expect(axisOf([{ revisions: [] }])).toBeUndefined();
  });

  test("beads go left to right by date; two on one day stand one above the other", () => {
    const axis = axisOf(pages)!;
    const beads = beadsOf(pages[0]!.revisions, axis, 100, 10, 30, 6);
    expect(beads.map((b) => b.x)).toEqual([10, 40, 40]);
    expect(beads.map((b) => b.y)).toEqual([30, 30, 24]);
  });

  test("a wiki revised on one day only puts its beads in the middle", () => {
    const axis = axisOf([{ revisions: ["2026-12-06"] }])!;
    expect(beadsOf(["2026-12-06"], axis, 100, 10, 30, 6)[0]!.x).toBe(50);
  });

  test("the stack shows a strip under the top sheet for each earlier revision, at most six", () => {
    expect(stackShadow(1)).toBe("none");
    expect(stackShadow(3).split(",")).toHaveLength(2);
    expect(stackShadow(40).split(",")).toHaveLength(6);
  });
});

import { beadsOf as beadsOfSqueezed } from "../../src/lib/sheets";
test("nine revisions on one day stay inside the drawer", () => {
  const day = "2026-12-09";
  const beads = beadsOfSqueezed(Array(9).fill(day), { from: day, to: day, days: 0 } as never, 360, 12, 46, 7);
  expect(Math.min(...beads.map((b) => b.y))).toBeGreaterThanOrEqual(4);
  expect(new Set(beads.map((b) => b.y)).size).toBe(9);
});
