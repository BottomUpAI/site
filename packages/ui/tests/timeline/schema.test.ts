// The timeline's shapes: entries, the entries file, views and dates.
import { describe, expect, test } from "vitest";
import { TAGS, entriesFileSchema, formatDate, isoDate, viewSchema } from "../../src/timeline/schema.ts";

const entry = (over: Record<string, unknown> = {}) => ({
  id: "an-entry",
  date: { year: 2020, month: 5, day: 1 },
  kind: "book",
  title: "A title",
  description: "A description.",
  author: "Claude",
  source: [{ name: "owner/repo", detail: "README" }],
  tags: ["learning"],
  ...over,
});
// Entries get distinct ids unless a test sets them.
const file = (entries: Record<string, unknown>[]) => ({ entries: entries.map((e, i) => ({ ...e, id: `entry-${i}` })) });
const problems = (value: unknown) => {
  const parsed = entriesFileSchema.safeParse(value);
  return parsed.success ? [] : parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
};
const view = (over: Record<string, unknown> = {}) => ({
  title: "T",
  note: "Compiled by an AI.",
  eras: [
    { id: "a", title: "A", from: 2019, to: 2020 },
    { id: "b", title: "B", from: 2021, to: 2021 },
  ],
  select: { tags: ["learning"] },
  ...over,
});
const viewProblems = (value: unknown) => {
  const parsed = viewSchema.safeParse(value);
  return parsed.success ? [] : parsed.error.issues.map((issue) => issue.message);
};

describe("the entries file", () => {
  test("accepts a minimal entry, and an empty file", () => {
    expect(problems({ entries: [entry()] })).toEqual([]);
    expect(problems({ entries: [] })).toEqual([]);
  });

  test("rejects unknown keys and kinds, and an entry with no source", () => {
    expect(problems(file([entry({ colour: "red" })]))).not.toEqual([]);
    expect(problems(file([entry({ kind: "podcast" })]))).not.toEqual([]);
    expect(problems(file([entry({ source: [] })]))).not.toEqual([]);
    expect(problems({ entries: [], extra: 1 })).not.toEqual([]);
  });

  test("ids must be unique", () => {
    expect(problems({ entries: [entry({ id: "same" }), entry({ id: "same" })] }).join()).toMatch(/entries\.1\.id: .*same/);
  });

  test("id must be kebab-case", () => {
    for (const id of ["Bad", "bad_id", "-bad", "bad id", ""]) expect(problems({ entries: [entry({ id })] }), id).not.toEqual([]);
    expect(problems({ entries: [entry({ id: "good-2-id" })] })).toEqual([]);
  });

  test("tags come from TAGS", () => {
    expect(TAGS).toEqual(["ai-safety", "day-job", "infra", "learning", "research"]);
    expect(problems(file([entry({ tags: ["safety"] })]))).not.toEqual([]);
    expect(problems(file([entry({ tags: [] })]))).not.toEqual([]);
    expect(problems(file([entry({ tags: ["learning", "learning"] })])).join()).toMatch(/tags/);
    expect(problems(file([entry({ tags: [...TAGS] })]))).toEqual([]);
  });

  test("href must be https", () => {
    expect(problems(file([entry({ href: "https://example.com/a" })]))).toEqual([]);
    expect(problems(file([entry({ href: "http://example.com/a" })])).join()).toMatch(/href/);
    expect(problems(file([entry({ href: "javascript:alert(1)" })])).join()).toMatch(/href/);
    expect(problems(file([entry({ href: "/about/" })])).join()).toMatch(/href/);
  });

  test("author must be an agent: Claude accepted", () => {
    expect(problems(file([entry({ author: "Claude" }), entry({ author: "the Citadel" })]))).toEqual([]);
  });

  test("author must be an agent: Nathan refused", () => {
    expect(problems(file([entry({ author: "Nathan" })])).join()).toMatch(/entries\.0\.author: .*Nathan.*not an agent/);
  });

  test("author must be an agent: human name refused", () => {
    for (const author of ["Nathan Douglas", "Jane Smith", ""]) expect(problems(file([entry({ author })])), author).not.toEqual([]);
  });

  test("visibility is public or private", () => {
    expect(problems(file([entry({ visibility: "public" }), entry({ visibility: "private" })]))).toEqual([]);
    expect(problems(file([entry({ visibility: "secret" })]))).not.toEqual([]);
  });

  test("rejects impossible dates and a day without a month", () => {
    expect(problems(file([entry({ date: { year: 2020, month: 2, day: 30 } })])).join()).toMatch(/no such day/);
    expect(problems(file([entry({ date: { year: 2020, month: 2, day: 29 } })]))).toEqual([]);
    expect(problems(file([entry({ date: { year: 2020, day: 3 } })])).join()).toMatch(/a day needs a month/);
  });

  test("rejects an end before the start, and entries out of date order", () => {
    expect(problems(file([entry({ end: { year: 2020, month: 4 } })])).join()).toMatch(/entries\.0\.end: ends before it starts/);
    expect(problems(file([entry({ date: { year: 2020, month: 6 } }), entry()])).join()).toMatch(/entries\.1\.date: .*out of date order/);
    // A month alone sorts before the days of that month.
    expect(problems(file([entry({ date: { year: 2020, month: 5 } }), entry()]))).toEqual([]);
  });
});

describe("views", () => {
  test("accepts a minimal view, with or without a through date", () => {
    expect(viewProblems(view())).toEqual([]);
    expect(viewProblems(view({ select: { tags: ["learning"], through: "2026-10-21" } }))).toEqual([]);
  });

  test("select needs known tags and a real YYYY-MM-DD through date", () => {
    expect(viewProblems(view({ select: { tags: [] } }))).not.toEqual([]);
    expect(viewProblems(view({ select: { tags: ["podcasts"] } }))).not.toEqual([]);
    expect(viewProblems(view({ select: { tags: ["learning"], through: "2026-10" } }))).not.toEqual([]);
    expect(viewProblems(view({ select: { tags: ["learning"], through: "2026-02-30" } }))).not.toEqual([]);
  });

  test("rejects eras that overlap or run backwards", () => {
    const overlapping = [
      { id: "a", title: "A", from: 2019, to: 2020 },
      { id: "b", title: "B", from: 2020, to: 2021 },
    ];
    expect(viewProblems(view({ eras: overlapping })).join()).toMatch(/overlaps/);
    expect(viewProblems(view({ eras: [{ id: "a", title: "A", from: 2021, to: 2020 }] })).join()).toMatch(/ends before it starts/);
    expect(viewProblems(view({ eras: [] }))).not.toEqual([]);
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
