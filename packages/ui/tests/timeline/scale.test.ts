// Placing entries on the calendar: year rows of months, counts, and card text.
import { expect, test } from "vitest";
import type { Shown } from "../../src/timeline/load.ts";
import { HIS_LABEL, cardText, monthCounts, monthKey, yearCounts, yearRows } from "../../src/timeline/scale.ts";

const entry = (id: string, over: Partial<Shown> = {}): Shown => ({
  id,
  date: { year: 2024, month: 5 },
  kind: "project",
  title: `Title ${id}`,
  description: `About ${id}.`,
  author: "Claude",
  source: [{ name: "owner/repo", detail: "README" }, { name: "boot-camp" }],
  tags: ["learning", "infra"],
  voice: "agent",
  ...over,
});

test("yearRows puts a year-only entry in the lead cell", () => {
  const rows = yearRows([entry("a", { date: { year: 2020 } })]);
  expect(rows).toHaveLength(1);
  expect(rows[0]!.year).toBe(2020);
  expect(rows[0]!.yearOnly.map((e) => e.id)).toEqual(["a"]);
  expect(rows[0]!.months).toHaveLength(12);
  expect(rows[0]!.months.flat()).toEqual([]);
});

test("yearRows places a dated entry in its start month, not its end", () => {
  const rows = yearRows([entry("a", { date: { year: 2024, month: 5, day: 3 }, end: { year: 2024, month: 9 } })]);
  expect(rows[0]!.yearOnly).toEqual([]);
  expect(rows[0]!.months.map((m) => m.map((e) => e.id))).toEqual([[], [], [], [], ["a"], [], [], [], [], [], [], []]);
});

test("yearRows includes empty years and runs newest first", () => {
  const rows = yearRows([entry("a", { date: { year: 2020, month: 1 } }), entry("b", { date: { year: 2023, month: 12 } })]);
  expect(rows.map((r) => r.year)).toEqual([2023, 2022, 2021, 2020]);
  expect(rows[1]!.months.flat()).toEqual([]);
  expect(rows[0]!.months[11]!.map((e) => e.id)).toEqual(["b"]);
  expect(rows[3]!.months[0]!.map((e) => e.id)).toEqual(["a"]);
  expect(yearRows([])).toEqual([]);
});

test("monthKey is YYYY-MM, and nothing for a year-only date", () => {
  expect(monthKey({ year: 2024, month: 5, day: 9 })).toBe("2024-05");
  expect(monthKey({ year: 2024 })).toBeUndefined();
});

test("monthCounts and yearCounts total the entries", () => {
  const entries = [
    entry("a", { date: { year: 2020 } }),
    entry("b", { date: { year: 2020, month: 3 } }),
    entry("c", { date: { year: 2020, month: 3, day: 2 } }),
    entry("d", { date: { year: 2022, month: 11 } }),
  ];
  expect(monthCounts(entries)).toEqual(
    new Map([
      ["2020-03", 2],
      ["2022-11", 1],
    ]),
  );
  expect(yearCounts(entries)).toEqual(
    new Map([
      [2020, 3],
      [2022, 1],
    ]),
  );
  expect([...yearCounts(entries).values()].reduce((a, b) => a + b, 0)).toBe(entries.length);
});

test("card text says about for approx", () => {
  expect(cardText(entry("a", { date: { year: 2023, month: 3, approx: true } })).date).toBe("about Mar 2023");
  expect(cardText(entry("b", { date: { year: 2024, month: 5 }, end: { year: 2024, month: 9 } })).date).toBe("May to Sep 2024");
});

test("cardText label is always the compiling agent's; his words are only flagged, never the label", () => {
  const agent = cardText(entry("a"));
  expect(agent).toEqual({
    label: "◆ CLAUDE",
    date: "May 2024",
    title: "Title a",
    body: "About a.",
    his: false,
    tags: "learning · infra",
    source: "owner/repo (README) · boot-camp",
  });
  const his = cardText(entry("b", { author: "the Workshop", voice: "me", words: { markdown: "His words,\nover  two lines.", file: "/x/b.md" } }));
  expect(his.label).toBe("◆ THE WORKSHOP");
  expect(his.his).toBe(true);
  expect(his.body).toBe("His words, over two lines.");
  expect(HIS_LABEL).toBe("✎ NATHAN");
  expect(cardText(entry("c", { author: "the Workshop" })).label).toBe("◆ THE WORKSHOP");
});

test("an entry copied without its original says so after its source; the others say nothing", () => {
  expect(cardText(entry("a", { unseen: true })).source).toBe("owner/repo (README) · boot-camp · copied; original not seen");
  expect(cardText(entry("a")).source).not.toContain("not seen");
});

test("a timeline entry spanning years sits in its start year", () => {
  const rows = yearRows([
    entry("span", { date: { year: 2023, month: 11 }, end: { year: 2024, month: 2 } }),
    entry("other", { date: { year: 2024, month: 5 } }),
  ]);
  const ids = (year: number) => rows.find((r) => r.year === year)!.months.flat().map((e) => e.id);
  expect(ids(2023)).toContain("span");
  expect(ids(2024)).not.toContain("span");
});
