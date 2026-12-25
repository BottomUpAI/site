// The days page's arithmetic: the months as calendars, the weeks as lanes of the kinds of work.
import { expect, test } from "vitest";
import { type Day, type DayIndex, COLUMNS } from "@bottomuplabs/ui/days";
import { KEY, lanes, months } from "../../src/lib/days-page.ts";

const levels = (digits: Partial<Record<(typeof COLUMNS)[number], number>>) => COLUMNS.map((column) => digits[column] ?? 0).join("");
const days: Day[] = [
  { version: 2, date: "2026-01-30", mathacademy: { xp: 5, tasks: [{ type: "Lesson", name: "x", xp: 5 }] } },
  { version: 2, date: "2026-02-02", mathacademy: { xp: 5, tasks: [{ type: "Lesson", name: "x", xp: 5 }] }, rowing: { km: 3 } },
  { version: 2, date: "2026-04-01", mathacademy: { xp: 5, tasks: [{ type: "Lesson", name: "x", xp: 5 }] } },
];
const index: DayIndex = {
  version: 2,
  since: { mathacademy: "2026-01-30", rowing: "2026-02-02" },
  facets: [...COLUMNS],
  posts: [],
  days: { "2026-01-30": levels({ mathacademy: 2 }), "2026-02-02": levels({ mathacademy: 3, rowing: 1 }), "2026-04-01": levels({ mathacademy: 1 }) },
};

test("months run from the first record to the last, with the weekday of the first day shown as padding, and the days that held each kind", () => {
  const built = months(days, index);
  expect(built.map((m) => [m.key, m.name, m.cells.length, m.records])).toEqual([["2026-01", "January", 2, 1], ["2026-02", "February", 28, 1], ["2026-03", "March", 31, 0], ["2026-04", "April", 1, 1]]);
  // Jan 30 is a Friday, so the month is padded by the weekday of its first cell; February 1, 2026 is a Sunday.
  expect(built[1]!.pad).toBe(0);
  expect(built[1]!.kinds).toEqual({ m: 1, r: 1 });
  expect(built[2]!.kinds).toEqual({});
  expect(built[0]!.cells[0]!.n).toBe(30);
});

test("lanes count each week's days per kind, oldest week first, and tick each month that begins in range", () => {
  const out = lanes(months(days, index));
  expect(out.lanes.map((l) => l.letter)).toEqual(KEY.map((k) => k.letter));
  expect(out.lanes[0]!.counts.length).toBe(out.weeks);
  expect(out.lanes[0]!.counts[0]).toBe(1);
  expect(out.lanes[0]!.counts.reduce((a, b) => a + b, 0)).toBe(3);
  expect(out.lanes[6]!.counts.reduce((a, b) => a + b, 0)).toBe(1);
  expect(out.ticks.map((t) => [t.text, t.year])).toEqual([["F", "2026"], ["M", undefined], ["A", undefined]]);
});
