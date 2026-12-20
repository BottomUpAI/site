// The timeline schema, its real data, the dates it shows and the embed marker.
import { mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { EmbedError, splitEmbeds } from "../../src/lib/embeds.ts";
import { KINDS, TimelineError, formatDate, halfYearGrid, isoDate, loadTimeline, timelineSchema } from "../../src/lib/timeline.ts";

const REAL = fileURLToPath(new URL("../../src/content/timelines", import.meta.url));

const entry = (over: Record<string, unknown> = {}) => ({
  date: { year: 2020, month: 5, day: 1 },
  era: "a",
  kind: "book",
  title: "A title",
  description: "A description.",
  source: [{ name: "owner/repo", detail: "README" }],
  ...over,
});
const timeline = (entries: unknown[], over: Record<string, unknown> = {}) => ({
  title: "T",
  note: "Compiled by an AI.",
  eras: [
    { id: "a", title: "A", from: 2019, to: 2020 },
    { id: "b", title: "B", from: 2021, to: 2021 },
  ],
  entries,
  ...over,
});
const problems = (value: unknown) => {
  const parsed = timelineSchema.safeParse(value);
  return parsed.success ? [] : parsed.error.issues.map((issue) => issue.message);
};

describe("the real timelines", () => {
  const names = readdirSync(REAL)
    .filter((file) => file.endsWith(".json"))
    .map((file) => file.slice(0, -".json".length));

  test("there is one, and every one passes the schema", () => {
    expect(names).toContain("learning-before-boot-camp");
    for (const name of names) expect(() => loadTimeline(name, REAL)).not.toThrow();
  });

  test("every entry names a source and says it in plain text: no links, no first person", () => {
    for (const name of names) {
      for (const e of loadTimeline(name, REAL).entries) {
        const words = [e.title, e.description, ...e.source.flatMap((s) => [s.name, s.detail ?? ""])].join(" ");
        expect(words, e.title).not.toMatch(/https?:\/\/|\]\(/);
        // The entries are the AI's words about him, never written as his.
        // ("Foundations I, II and III" is a course's name, not a pronoun.)
        expect(`${e.title} ${e.description}`, e.title).not.toMatch(/\bI(?:'m|'ve|'d)?\s+(?!and\b)[a-z]|\b(my|me|we|our)\b/i);
        expect(words, e.title).not.toMatch(/—|\bdelve|\bjourney/i);
      }
    }
  });

  test("the note says an AI compiled it and from what", () => {
    const { note } = loadTimeline("learning-before-boot-camp", REAL);
    expect(note).toMatch(/AI \(Claude\)/);
    expect(note).toMatch(/repositories/);
  });

  test("the summary counts every entry once: by half-year, or across the year when dated only to a year", () => {
    const t = loadTimeline("learning-before-boot-camp", REAL);
    const { years, rows, totals } = halfYearGrid(t);
    expect(years[0]).toBe(t.eras[0]!.from);
    expect(years.at(-1)).toBe(t.eras.at(-1)!.to);
    expect(totals.reduce((a, b) => a + b, 0)).toBe(t.entries.length);
    let counted = 0;
    for (const row of rows) {
      expect(row.cells).toHaveLength(2 * years.length);
      // yearOnly repeats on both halves of a year; count it once.
      counted += row.cells.reduce((sum, cell, i) => sum + cell.count + (i % 2 === 0 ? cell.yearOnly : 0), 0);
    }
    expect(counted).toBe(t.entries.length);
    expect(rows.map((row) => row.kind)).toEqual(KINDS.filter((kind) => t.entries.some((e) => e.kind === kind)));
  });

  test("starts in 2019", () => {
    const t = loadTimeline("learning-before-boot-camp", REAL);
    expect(t.eras[0]!.from).toBe(2019);
    expect(t.entries.every((e) => e.date.year >= 2019)).toBe(true);
  });
});

describe("the half-year grid", () => {
  test("June is the first half, July the second, and a year alone is neither", () => {
    const t = timelineSchema.parse(
      timeline([
        entry({ date: { year: 2019 } }),
        entry({ date: { year: 2019, month: 6, day: 30 } }),
        entry({ date: { year: 2019, month: 7 } }),
        entry({ date: { year: 2020, month: 1, approx: true } }),
      ]),
    );
    const { years, rows, totals } = halfYearGrid(t);
    expect(years).toEqual([2019, 2020, 2021]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.cells).toEqual([
      { count: 1, yearOnly: 1 },
      { count: 1, yearOnly: 1 },
      { count: 1, yearOnly: 0 },
      { count: 0, yearOnly: 0 },
      { count: 0, yearOnly: 0 },
      { count: 0, yearOnly: 0 },
    ]);
    expect(totals).toEqual([3, 1, 0]);
  });
});

describe("the schema", () => {
  test("accepts a minimal timeline", () => {
    expect(problems(timeline([entry()]))).toEqual([]);
  });

  test("rejects unknown keys, kinds and eras", () => {
    expect(problems(timeline([entry({ colour: "red" })]))).not.toEqual([]);
    expect(problems(timeline([entry({ kind: "podcast" })]))).not.toEqual([]);
    expect(problems(timeline([entry({ era: "z" })]))).toContain("no era z");
  });

  test("rejects an entry with no source", () => {
    expect(problems(timeline([entry({ source: [] })]))).not.toEqual([]);
  });

  test("rejects impossible dates and a day without a month", () => {
    expect(problems(timeline([entry({ date: { year: 2020, month: 2, day: 30 } })]))).toContain("no such day");
    expect(problems(timeline([entry({ date: { year: 2020, month: 2, day: 29 } })]))).toEqual([]);
    expect(problems(timeline([entry({ date: { year: 2020, day: 3 } })]))).toContain("a day needs a month");
  });

  test("rejects a year outside the entry's era, an end before the start and entries out of order", () => {
    expect(problems(timeline([entry({ date: { year: 2021 } })])).join()).toMatch(/outside the era a/);
    expect(problems(timeline([entry({ end: { year: 2020, month: 4 } })]))).toContain("ends before it starts");
    expect(problems(timeline([entry({ date: { year: 2020, month: 6 } }), entry()])).join()).toMatch(/out of date order/);
    // A month alone sorts before the days of that month.
    expect(problems(timeline([entry({ date: { year: 2020, month: 5 } }), entry()]))).toEqual([]);
  });

  test("rejects eras that overlap or run backwards", () => {
    const eras = [
      { id: "a", title: "A", from: 2019, to: 2020 },
      { id: "b", title: "B", from: 2020, to: 2021 },
    ];
    expect(problems(timeline([entry()], { eras })).join()).toMatch(/overlaps/);
  });

  test("a missing or invalid file fails with its name", () => {
    const dir = mkdtempSync(join(tmpdir(), "timelines-"));
    writeFileSync(join(dir, "bad.json"), JSON.stringify(timeline([entry({ kind: "podcast" })])));
    expect(() => loadTimeline("bad", dir)).toThrow(TimelineError);
    expect(() => loadTimeline("bad", dir)).toThrow(/bad\.json is not a valid timeline/);
    expect(() => loadTimeline("nothing", dir)).toThrow(/no timeline named "nothing"/);
    expect(() => loadTimeline("../bad", dir)).toThrow(TimelineError);
  });
});

describe("dates, no more precise than the source", () => {
  test.each([
    [{ year: 2010, approx: true }, undefined, "about 2010", "2010"],
    [{ year: 2011, month: 12 }, undefined, "Dec 2011", "2011-12"],
    [{ year: 2025, month: 8, day: 14 }, undefined, "Aug 14, 2025", "2025-08-14"],
    [{ year: 2022, month: 5, day: 27 }, { year: 2022, month: 6, day: 2 }, "May 27 to Jun 2, 2022", "2022-05-27"],
    [{ year: 2019, month: 6 }, { year: 2019, month: 7 }, "Jun to Jul 2019", "2019-06"],
    [{ year: 2013, month: 3 }, { year: 2015, month: 11 }, "Mar 2013 to Nov 2015", "2013-03"],
    [{ year: 2020, approx: true }, { year: 2022, approx: true }, "about 2020 to 2022", "2020"],
    [{ year: 2025, month: 2, day: 15 }, { year: 2026, month: 1 }, "Feb 15, 2025 to Jan 2026", "2025-02-15"],
  ])("%o to %o is %s", (start, end, shown, iso) => {
    expect(formatDate(start, end)).toBe(shown);
    expect(isoDate(start)).toBe(iso);
  });
});

describe("embed markers", () => {
  test("a post without one is one piece", () => {
    expect(splitEmbeds("<p>a</p>")).toEqual([{ html: "<p>a</p>" }]);
  });

  test("a marker on its own line splits the post around the timeline", () => {
    expect(splitEmbeds("<p>a</p>\n<!-- timeline: my-name -->\n<p>b</p>")).toEqual([{ html: "<p>a</p>\n" }, { timeline: "my-name" }, { html: "\n<p>b</p>" }]);
    expect(splitEmbeds("<!--timeline:x-->")).toEqual([{ timeline: "x" }]);
  });

  test("other comments are left alone", () => {
    expect(splitEmbeds("<p>a</p><!-- a note -->")).toEqual([{ html: "<p>a</p><!-- a note -->" }]);
  });

  test("a misspelled marker, or one inside a paragraph, fails", () => {
    expect(() => splitEmbeds("<!-- timeline learning -->")).toThrow(EmbedError);
    expect(() => splitEmbeds("<!-- timeline: Bad Name -->")).toThrow(EmbedError);
    expect(() => splitEmbeds("<p>text <!-- timeline: x --> more</p>")).toThrow(/line of its own/);
    expect(() => splitEmbeds("<p><!-- timeline: x --></p>")).toThrow(/line of its own/);
  });
});
