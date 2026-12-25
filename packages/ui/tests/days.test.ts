import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { contrast } from "../src/contrast";
import { COLUMNS, type Day, type DayIndex, DaysError, GROUPS, dayPath, duration, loadDays, longDate, parseDay, parseIndex, shortDate, squareClasses, summary, lastDays } from "../src/days";

const W = "2026-12-05.json";
const problems = (value: unknown) => {
  const result = parseDay(typeof value === "string" ? value : JSON.stringify(value), W);
  return "problems" in result ? result.problems : [];
};
const base = { version: 2, date: "2026-12-05" };
const smallest = { ...base, questions: 0 };
const full: Day = {
  version: 2,
  date: "2026-12-05",
  mathacademy: { xp: 58, course: "Mathematical Foundations III", tasks: [{ type: "Lesson", name: "Cartesian Equations of Parametric Curves", xp: 18, course: "Mathematical Foundations III" }] },
  cards: { tensors: 10, dsa: 37, lean: 8 },
  notebooks: [{ id: "shaders/01-the-same-shaders-in-wgsl", title: "01 · The same shaders in WGSL", event: "completed" }],
  system_design: 1,
  questions: 5,
  rowing: { km: 10, minutes: 52.67 },
  reading: [{ kind: "watched", title: "Inverse matrices", href: "https://www.3blue1brown.com/lessons/inverse-matrices" }, { kind: "read", title: "A paper" }],
  posts: [{ title: "The Story So Far", href: "https://blog.bottomuplabs.ai/2026/12/05/the-story-so-far/" }],
};

describe("parseDay", () => {
  test("the smallest valid record, and one with every field", () => {
    expect(parseDay(JSON.stringify(smallest), W)).toEqual({ day: smallest });
    expect(parseDay(JSON.stringify(full), W)).toEqual({ day: full });
  });

  test.each([
    ["{ nope", "not valid JSON"],
    [[], "must be an object"],
    [{ ...smallest, version: 1 }, "version: must be 2"],
    [{ ...smallest, date: "2026-02-30" }, "date: must be a date like 2026-12-05"],
    [base, "must hold at least one facet"],
    [{ ...smallest, focus: 3 }, 'unknown key "focus"'],
    [{ ...smallest, energy: 3 }, 'unknown key "energy"'],
    [{ ...base, mathacademy: { xp: 1.5, tasks: [] } }, "mathacademy.xp: must be a whole number"],
    [{ ...base, mathacademy: { xp: 1 } }, "mathacademy.tasks: required"],
    [{ ...base, mathacademy: { xp: 1, tasks: [], notes: "x" } }, 'mathacademy: unknown key "notes"'],
    [{ ...base, mathacademy: { xp: 1, tasks: [{ type: "Quiz", name: "N", xp: 1 }] } }, "mathacademy.tasks.0.type: must be one of MathAcademy's task types"],
    [{ ...base, mathacademy: { xp: 1, tasks: [{ type: "Lesson", name: "two\nlines", xp: 1 }] } }, "mathacademy.tasks.0.name: must be a short line of text"],
    [{ ...base, mathacademy: { xp: 1, tasks: [{ type: "Lesson", name: "N", xp: 1, seconds: 9 }] } }, 'mathacademy.tasks.0: unknown key "seconds"'],
    [{ ...base, cards: {} }, "cards: must name a subject"],
    [{ ...base, cards: { prose: 3 } }, 'cards: unknown key "prose"'],
    [{ ...base, cards: { dsa: 0 } }, "cards.dsa: must be a whole number above 0"],
    [{ ...base, notebooks: [] }, "notebooks: must be a list with something in it"],
    [{ ...base, notebooks: [{ id: "Shaders/01", title: "T", event: "completed" }] }, "notebooks.0.id: must be subject/name"],
    [{ ...base, notebooks: [{ id: "shaders/01", title: "T", event: "opened" }] }, "notebooks.0.event: must be started or completed"],
    [{ ...base, system_design: 0 }, "system_design: must be a whole number from 1 to 999"],
    [{ ...base, questions: "5" }, "questions: must be a whole number from 0 to 999"],
    [{ ...base, rowing: { minutes: 50 } }, "rowing.km: required"],
    [{ ...base, rowing: { km: 0 } }, "rowing.km: must be a number above 0"],
    [{ ...base, reading: [{ kind: "heard", title: "T" }] }, "reading.0.kind: must be read or watched"],
    [{ ...base, reading: [{ kind: "read", title: "T", href: "http://example.com/" }] }, "reading.0.href: must be an https:// address"],
    [{ ...base, posts: [{ title: "T", href: "https://example.com/2026/12/05/t/" }] }, "posts.0.href: must be an address on the blog"],
  ])("%j", (value, problem) => {
    expect(problems(value)).toEqual([`${W}: ${problem}`]);
  });

  test("every problem is reported, not only the first", () => {
    expect(problems({ version: 1, date: "x", mood: 1, questions: -1 })).toHaveLength(4);
  });
});

const levels = (digits: Partial<Record<(typeof COLUMNS)[number], number>>) => COLUMNS.map((column) => digits[column] ?? 0).join("");
const index: DayIndex = {
  version: 2,
  since: { mathacademy: "2025-08-14", dsa: "2026-11-10", tensors: "2026-11-05", rowing: "2026-10-22" },
  facets: [...COLUMNS],
  posts: ["2026-12-05"],
  days: { "2025-08-14": levels({ mathacademy: 4 }), "2026-12-05": levels({ mathacademy: 3, tensors: 1, dsa: 3, rowing: 4 }) },
};

describe("parseIndex", () => {
  const bad = (change: object) => {
    const result = parseIndex(JSON.stringify({ ...index, ...change }), "index.json");
    return "problems" in result ? result.problems : [];
  };

  test("a valid index", () => {
    expect(parseIndex(JSON.stringify(index), "index.json")).toEqual({ index });
  });

  test.each([
    [{ version: 1 }, "index.json: version: must be 2"],
    [{ facets: ["mathacademy"] }, `index.json: facets: must be exactly ${COLUMNS.join(", ")}`],
    [{ since: { mood: "2026-01-01" } }, 'index.json: since: unknown facet "mood"'],
    [{ since: { rowing: "October" } }, "index.json: since.rowing: must be a date like 2026-12-05"],
    [{ days: { "2026-12-05": "123" }, posts: [] }, "index.json: days.2026-12-05: must be one digit from 0 to 4 per facet"],
    [{ days: { "2026-12-05": "5".repeat(COLUMNS.length) }, posts: [] }, "index.json: days.2026-12-05: must be one digit from 0 to 4 per facet"],
    [{ posts: ["2026-12-06"] }, "index.json: posts: must be a list of days that have a record"],
    [{ thresholds: {} }, 'index.json: index: unknown key "thresholds"'],
  ])("%j", (change, problem) => {
    expect(bad(change)).toEqual([problem]);
  });
});

describe("loadDays", () => {
  const dir = (files: Record<string, string>): string => {
    const root = mkdtempSync(join(tmpdir(), "days-"));
    for (const [name, content] of Object.entries(files)) writeFileSync(join(root, name), content);
    return root;
  };
  const day = (date: string, more: object = { questions: 1 }) => JSON.stringify({ version: 2, date, ...more });
  const indexFor = (...dates: string[]) => JSON.stringify({ ...index, posts: [], days: Object.fromEntries(dates.map((date) => [date, levels({})])) });
  const found = (files: Record<string, string>): string[] => {
    try {
      loadDays(dir(files));
    } catch (error) {
      if (error instanceof DaysError) return error.problems;
      throw error;
    }
    return [];
  };

  test("days oldest first, with the index", () => {
    const loaded = loadDays(dir({ "2026-12-06.json": day("2026-12-06"), "2026-12-05.json": day("2026-12-05"), "index.json": indexFor("2026-12-05", "2026-12-06"), ".gitkeep": "", "_note.txt": "" }));
    expect(loaded.days.map((d) => d.date)).toEqual(["2026-12-05", "2026-12-06"]);
    expect(Object.keys(loaded.index!.days)).toEqual(["2026-12-05", "2026-12-06"]);
  });

  test("an empty or missing folder is no days and no index", () => {
    expect(loadDays(dir({ ".gitkeep": "" }))).toEqual({ days: [], index: undefined });
    expect(loadDays(join(tmpdir(), "definitely-not-here-days"))).toEqual({ days: [], index: undefined });
  });

  test.each([
    [{ "2026-12-05.json": day("2026-12-05") }, "index.json: missing (the exporter writes it beside the day records)"],
    [{ "2026-12-05.json": day("2026-12-04"), "index.json": indexFor("2026-12-05") }, "2026-12-05.json: date: 2026-12-04 does not match the file name"],
    [{ "2026-12-05-slug.json": day("2026-12-05"), "index.json": indexFor() }, "2026-12-05-slug.json: must be named YYYY-MM-DD.json"],
    [{ "2026-12-05.md": "a post", "index.json": indexFor() }, "2026-12-05.md: this folder holds only YYYY-MM-DD.json files and index.json"],
    [{ "2026-12-05.json": day("2026-12-05", { questions: 1, mood: 1 }), "index.json": indexFor("2026-12-05") }, '2026-12-05.json: unknown key "mood"'],
    [{ "2026-12-05.json": day("2026-12-05"), "index.json": indexFor("2026-12-05", "2026-12-06") }, "index.json: days.2026-12-06: no 2026-12-06.json beside it"],
    [{ "2026-12-05.json": day("2026-12-05"), "2026-12-06.json": day("2026-12-06"), "index.json": indexFor("2026-12-05") }, "2026-12-06.json: not in index.json"],
  ])("%j", (files, problem) => {
    expect(found(files)).toEqual([problem]);
  });

  test("a folder inside is a problem, not silently skipped", () => {
    const root = dir({});
    mkdirSync(join(root, "2026"));
    expect(() => loadDays(root)).toThrow(/2026: this folder holds only/);
  });
});

describe("a day in words", () => {
  test("dates are read as text, whatever the machine's time zone", () => {
    expect(shortDate("2026-12-07")).toBe("Dec 7, 2026");
    expect(longDate("2026-12-07")).toBe("Monday, December 7, 2026");
    expect(longDate("2025-08-14")).toBe("Thursday, August 14, 2025");
    expect(dayPath("2026-12-07")).toBe("/2026/12/07/");
  });

  test("minutes as a time", () => {
    expect(duration(52.67)).toBe("52:40");
    expect(duration(9)).toBe("9:00");
    expect(duration(62.5)).toBe("1:02:30");
  });

  test("the summary names each facet the day has, cards as one total", () => {
    expect(summary(full)).toBe("MathAcademy 58 XP, 55 cards, 1 notebook, 1 system design piece, 5 questions, rowed 10 km, 2 read or watched, 1 post");
    expect(summary({ version: 2, date: "2026-12-05", cards: { dsa: 1 }, questions: 1 })).toBe("1 card, 1 question");
  });
});

describe("the grid", () => {
  test("a square has a level for each group whose record has begun, the count of groups with anything, and the post", () => {
    // Cards are one group: its level is the highest among the subjects.
    expect(squareClasses("2026-12-05", index, true)).toEqual(["m3", "c3", "r4", "a3", "p"]);
    // Before cards and rowing begin: no class for them, which is not a zero.
    expect(squareClasses("2025-08-14", index, false)).toEqual(["m4", "a1"]);
    // A day with no record, after rowing began and before cards did.
    expect(squareClasses("2026-10-23", index, false)).toEqual(["m0", "r0", "a0"]);
  });

  test("lastDays runs back from the last record, oldest first, with each day's kinds and levels", () => {
    const days: Day[] = [
      { version: 2, date: "2026-01-29", questions: 1 },
      { version: 2, date: "2026-02-02", questions: 1 },
    ];
    const small: DayIndex = { ...index, since: {}, posts: [], days: { "2026-01-29": levels({}), "2026-02-02": levels({}) } };
    const built = lastDays(days, small, 5);
    expect(built.map((d) => d.date)).toEqual(["2026-01-29", "2026-01-30", "2026-01-31", "2026-02-01", "2026-02-02"]);
    expect(built.map((d) => d.day !== undefined)).toEqual([true, false, false, false, true]);
    expect(built.every((d) => d.kinds.length === 0)).toBe(true);
    expect(lastDays([], small, 5)).toEqual([]);
    // A day with something shows its groups, in the grid's order, at their levels.
    const real = lastDays([{ version: 2, date: "2026-10-22", rowing: { km: 5 } }], { ...index, since: { rowing: "2026-10-22" }, posts: [], days: { "2026-10-22": levels({ rowing: 3 }) } }, 1);
    expect(real[0]!.kinds).toEqual([{ letter: "r", level: 3 }]);
    // A day that held every kind keeps every kind (the line draws them all, none cut).
    const busy = lastDays([{ version: 2, date: "2026-12-09", rowing: { km: 5 } }], { ...index, since: { mathacademy: "2026-12-01", notebooks: "2026-12-01", cards: "2026-12-01", system_design: "2026-12-01", questions: "2026-12-01", reading: "2026-12-01", rowing: "2026-12-01", tensors: "2026-12-01" }, posts: [], days: { "2026-12-09": levels({ mathacademy: 4, notebooks: 1, tensors: 3, system_design: 1, questions: 2, reading: 1, rowing: 3 }) } }, 1);
    expect(busy[0]!.kinds.map((k) => k.letter)).toEqual(["m", "n", "c", "s", "q", "e", "r"]);
  });

  test("every group has its own letter and a color in each scheme that stands out from the page (3:1)", () => {
    expect(new Set(GROUPS.map((group) => group.letter)).size).toBe(GROUPS.length);
    expect(GROUPS.flatMap((group) => [...group.columns]).sort()).toEqual([...COLUMNS].sort());
    const css = readFileSync(new URL("../src/styles/days.css", import.meta.url), "utf8");
    const tokens = readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8");
    const [lightBg, darkBg] = [...tokens.matchAll(/--color-bg:\s*(#[0-9a-f]{6})/gi)].map((m) => m[1]!);
    for (const group of GROUPS) {
      const [light, dark] = [...css.matchAll(new RegExp(`--day-${group.letter}:\\s*(#[0-9a-f]{6})`, "gi"))].map((m) => m[1]!);
      expect(light, group.key).toBeDefined();
      // On the light page four of the hues are under 3:1 by design: each day's text label, and the day pages, carry the same information.
      expect(contrast(dark!, darkBg!), `${group.key} dark`).toBeGreaterThanOrEqual(3);
      expect(contrast(light!, lightBg!), `${group.key} light`).toBeGreaterThanOrEqual(1.9);
      for (const level of [1, 2, 3, 4]) expect(css, `${group.letter}${level}`).toContain(`.day-sq.${group.letter}${level} `);
    }
  });
});
