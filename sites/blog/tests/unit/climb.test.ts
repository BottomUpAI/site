// The climb's geometry (lib/climb.ts): XP added up, gaps as bands, flags raised when close, a pin.
import { describe, expect, test } from "vitest";
import type { Day } from "@bottomuplabs/ui/days";
import { BOARD, FLAG, climb, flagsOf } from "../../src/lib/climb.ts";

const day = (date: string, xp?: number): Day => ({ version: 2, date, ...(xp === undefined ? { rowing: { km: 1 } } : { mathacademy: { xp, tasks: [] } }) }) as Day;
const days = [day("2026-01-01", 10), day("2026-01-02", 30), day("2026-01-03"), day("2026-02-01", 60)];

describe("climb", () => {
  test("nothing to draw without a record", () => expect(climb([], [])).toBeUndefined());

  test("adds up, and ends at the top of the board", () => {
    const c = climb(days, [])!;
    expect(c.total).toBe(100);
    expect(c.records).toBe(4);
    expect(c.days).toBe(32);
    expect(c.best).toMatchObject({ date: "2026-02-01", xp: 60 });
    expect(c.path).toMatch(new RegExp(`L${BOARD.right} ${BOARD.top}$`));
  });

  test("a run of 14 days or more with no record is a band, and the line stays flat across it", () => {
    const c = climb(days, [])!;
    expect(c.gaps).toHaveLength(1);
    expect(c.longest?.days).toBe(28);
    expect(c.path).toContain("H");
  });

  test("flags: only posts inside the record; close ones are raised", () => {
    const posts = flagsOf([
      { date: "2026-01-02", title: "A *b*", url: "/a/" },
      { date: "2026-01-03", title: "C", url: "/c/" },
      { date: "2025-01-01", title: "Before", url: "/x/" },
    ]);
    const c = climb(days, posts)!;
    expect(c.flags.map((f) => f.title)).toEqual(["A b", "C"]);
    expect(c.flags.map((f) => f.lift)).toEqual([0, 14]);
  });

  test("no flag reaches past the board's top edge, even close ones at the top of the line", () => {
    const top = flagsOf(["2026-02-01", "2026-02-01", "2026-02-01", "2026-01-01"].map((date, i) => ({ date, title: String(i), url: `/${i}/` })));
    const c = climb(days, top)!;
    expect(c.flags.some((f) => f.y === BOARD.top)).toBe(true);
    for (const f of c.flags) expect(f.y - FLAG - f.lift).toBeGreaterThanOrEqual(0);
    // the three at the very top share the room above them in even steps: none stands on another
    expect(c.flags.filter((f) => f.y === BOARD.top).map((f) => f.lift)).toEqual([0, 7.5, 15]);
  });

  test("four close flags at the top of the line never overprint: each stands on its own step", () => {
    const four = flagsOf(["2026-02-01", "2026-02-01", "2026-02-01", "2026-02-01"].map((date, i) => ({ date, title: String(i), url: `/${i}/` })));
    const lifts = climb(days, four)!.flags.map((f) => f.lift);
    expect(lifts).toEqual([0, 5, 10, 15]);
    expect(new Set(lifts).size).toBe(4);
  });

  test("a pin says what had been added up by the end of that day", () => {
    expect(climb(days, [], "2026-01-02")!.pin).toMatchObject({ so_far: 40, xp: 30 });
    expect(climb(days, [], "2030-01-01")!.pin).toBeUndefined();
  });
});

describe("flag numbers follow the list", () => {
  test("a post after the last record still takes its place in the numbering", () => {
    const d = (date: string): Day => ({ version: 2, date, mathacademy: { xp: 10, tasks: [] } }) as Day;
    const c = climb([d("2026-01-01"), d("2026-01-10")], [
      { date: "2026-01-05", title: "a", url: "/a" },
      { date: "2026-02-01", title: "b", url: "/b" }, // newest, after the records
    ]);
    expect(c?.flags.map((f) => [f.title, f.n])).toEqual([["a", 2]]);
  });
});
