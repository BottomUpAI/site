import { describe, expect, test } from "vitest";
import { groups, shown } from "../../src/lib/revisions.ts";

describe("revisions", () => {
  test("grouped by day, in order", () => {
    expect(groups(["2026-12-06", "2026-12-09", "2026-12-09"])).toEqual([{ date: "2026-12-06", n: 1 }, { date: "2026-12-09", n: 2 }]);
    expect(groups([])).toEqual([]);
  });
  test("few days are all written; many are first and last", () => {
    expect(shown(["a", "b", "c"]).cut).toBe(false);
    const s = shown(["1", "2", "3", "4", "5", "6"]);
    expect(s.cut).toBe(true);
    expect(s.days.map((d) => d.date)).toEqual(["1", "6"]);
  });
});
