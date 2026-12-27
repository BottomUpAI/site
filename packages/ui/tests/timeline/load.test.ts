// Loading the timeline: public and private entries, his words, views, the
// half-year grid and the check CLI.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { TimelineError, halfYearGrid, hisDir, loadEntries, loadPrivate, loadView, timelineDir } from "../../src/timeline/load.ts";
import { KINDS } from "../../src/timeline/schema.ts";

const FIXTURES = fileURLToPath(new URL("./fixtures", import.meta.url));
const HIS = join(FIXTURES, "his");
const CLI = fileURLToPath(new URL("../../src/timeline/cli.ts", import.meta.url));
const fixtureEntries = () => JSON.parse(readFileSync(join(FIXTURES, "entries.json"), "utf8")) as { entries: Record<string, unknown>[] };

/** A scratch timeline folder: entries.json, views/ and an empty his/. */
const scratch = (entries: Record<string, unknown>[], views: Record<string, unknown> = {}) => {
  const dir = mkdtempSync(join(tmpdir(), "timeline-"));
  writeFileSync(join(dir, "entries.json"), JSON.stringify({ entries }));
  mkdirSync(join(dir, "views"));
  for (const [name, view] of Object.entries(views)) writeFileSync(join(dir, "views", `${name}.json`), JSON.stringify(view));
  mkdirSync(join(dir, "his"));
  return { dir, his: join(dir, "his") };
};

const cli = (...args: string[]) => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8" });

describe("where the data lives", () => {
  test("env vars win, else the repo's own folders", () => {
    const saved = { t: process.env.TIMELINE_DIR, h: process.env.HIS_TIMELINE_DIR };
    try {
      delete process.env.TIMELINE_DIR;
      delete process.env.HIS_TIMELINE_DIR;
      expect(timelineDir()).toMatch(/\/content\/timeline$/);
      expect(hisDir()).toMatch(/\/sites\/apex\/src\/content\/pages\/timeline$/);
      process.env.TIMELINE_DIR = "/x/t";
      process.env.HIS_TIMELINE_DIR = "/x/h";
      expect(timelineDir()).toBe("/x/t");
      expect(hisDir()).toBe("/x/h");
    } finally {
      for (const [key, value] of [["TIMELINE_DIR", saved.t], ["HIS_TIMELINE_DIR", saved.h]] as const) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});

describe("public entries", () => {
  test("loads the fixture; entries without his file are the agent's", () => {
    const entries = loadEntries({ dir: FIXTURES, his: HIS });
    expect(entries.map((e) => e.id)).toEqual(["french-anki-decks", "a-course", "a-sprint", "a-cluster", "a-book"]);
    const sprint = entries.find((e) => e.id === "a-sprint")!;
    expect(sprint.voice).toBe("agent");
    expect(sprint.words).toBeUndefined();
  });

  test("a missing his folder is no words at all", () => {
    const entries = loadEntries({ dir: FIXTURES, his: join(FIXTURES, "no-such-folder") });
    expect(entries.every((e) => e.voice === "agent")).toBe(true);
  });

  test("an invalid file fails, listing each problem by path", () => {
    const { dir, his } = scratch([{ ...fixtureEntries().entries[0], author: "Nathan" }]);
    expect(() => loadEntries({ dir, his })).toThrow(TimelineError);
    expect(() => loadEntries({ dir, his })).toThrow(/entries\.json is not a valid timeline:\n {2}entries\.0\.author: /);
  });

  test("public loader refuses a private entry", () => {
    const [first, second] = fixtureEntries().entries;
    const { dir, his } = scratch([first!, { ...second!, visibility: "private" }]);
    expect(() => loadEntries({ dir, his })).toThrow(TimelineError);
    expect(() => loadEntries({ dir, his })).toThrow(/a-course/);
    expect(() => loadEntries({ dir, his })).toThrow(/private entries live in boot-camp/);
  });

  test("his file gives voice me and replaces the description", () => {
    const course = loadEntries({ dir: FIXTURES, his: HIS }).find((e) => e.id === "a-course")!;
    expect(course.voice).toBe("me");
    expect(course.words).toEqual({ markdown: "His own words about *the course*.", file: join(HIS, "a-course.md") });
  });

  test("his file with no matching entry fails, naming the file", () => {
    const { dir, his } = scratch(fixtureEntries().entries);
    writeFileSync(join(his, "a-corse.md"), "A typo.\n");
    expect(() => loadEntries({ dir, his })).toThrow(TimelineError);
    expect(() => loadEntries({ dir, his })).toThrow(join(his, "a-corse.md"));
  });

  test("files starting with _ are ignored", () => {
    // The fixture's his/ holds _template.md, which names no entry.
    expect(() => loadEntries({ dir: FIXTURES, his: HIS })).not.toThrow();
    const { dir, his } = scratch(fixtureEntries().entries);
    writeFileSync(join(his, "_a-course.md"), "Not his words yet.\n");
    expect(loadEntries({ dir, his }).every((e) => e.voice === "agent")).toBe(true);
  });
});

describe("private entries", () => {
  test("private loader requires visibility private on every entry", () => {
    const entries = fixtureEntries().entries.map((e) => ({ ...e, visibility: "private" }));
    const { dir } = scratch(entries);
    expect(loadPrivate(join(dir, "entries.json")).map((e) => e.id)).toHaveLength(entries.length);

    const mixed = scratch([...entries.slice(0, 2), { ...entries[2]!, visibility: undefined }, { ...entries[3]!, visibility: "public" }]);
    expect(() => loadPrivate(join(mixed.dir, "entries.json"))).toThrow(TimelineError);
    expect(() => loadPrivate(join(mixed.dir, "entries.json"))).toThrow(/entries\.2\.visibility: .*a-sprint/);
    expect(() => loadPrivate(join(mixed.dir, "entries.json"))).toThrow(/entries\.3\.visibility: .*a-cluster/);
  });

  test("an empty private file is valid", () => {
    const { dir } = scratch([]);
    expect(loadPrivate(join(dir, "entries.json"))).toEqual([]);
  });
});

describe("views", () => {
  test("view selects by any tag, through date inclusive", () => {
    const v = loadView("v", { dir: FIXTURES, his: HIS });
    expect(v.title).toBe("A view");
    // learning or research, up to 2024-01-31: the cluster (infra) and the
    // book (2024-02-01) are out.
    expect(v.entries.map((e) => e.id)).toEqual(["french-anki-decks", "a-course", "a-sprint"]);

    const view = JSON.parse(readFileSync(join(FIXTURES, "views", "v.json"), "utf8"));
    const { dir, his } = scratch(fixtureEntries().entries, {
      on: { ...view, select: { tags: ["learning"], through: "2024-02-01" } },
      open: { ...view, select: { tags: ["infra"] } },
    });
    expect(loadView("on", { dir, his }).entries.map((e) => e.id)).toEqual(["french-anki-decks", "a-course", "a-book"]);
    expect(loadView("open", { dir, his }).entries.map((e) => e.id)).toEqual(["a-cluster"]);
  });

  test("view entries carry his words", () => {
    const course = loadView("v", { dir: FIXTURES, his: HIS }).entries.find((e) => e.id === "a-course")!;
    expect(course.voice).toBe("me");
  });

  test("view assigns era by start year", () => {
    const eras = Object.fromEntries(loadView("v", { dir: FIXTURES, his: HIS }).entries.map((e) => [e.id, e.era]));
    expect(eras).toEqual({ "french-anki-decks": "early", "a-course": "early", "a-sprint": "later" });
  });

  test("view entry outside every era fails", () => {
    const view = JSON.parse(readFileSync(join(FIXTURES, "views", "v.json"), "utf8"));
    const { dir, his } = scratch(fixtureEntries().entries, { gap: { ...view, eras: [view.eras[1]] } });
    expect(() => loadView("gap", { dir, his })).toThrow(TimelineError);
    expect(() => loadView("gap", { dir, his })).toThrow(/french-anki-decks.*2020.*outside every era/);
  });

  test("a missing or invalid view fails with its name", () => {
    const { dir, his } = scratch(fixtureEntries().entries, { bad: { title: "T" } });
    expect(() => loadView("bad", { dir, his })).toThrow(/bad\.json is not a valid view/);
    expect(() => loadView("nothing", { dir, his })).toThrow(/no view named "nothing"/);
    expect(() => loadView("../bad", { dir, his })).toThrow(TimelineError);
  });
});

describe("the half-year grid", () => {
  test("June is the first half, July the second, and a year alone is neither", () => {
    const entry = (id: string, date: Record<string, unknown>) => ({
      id,
      date,
      kind: "book",
      title: "A title",
      description: "A description.",
      author: "Claude",
      source: [{ name: "owner/repo" }],
      tags: ["learning"],
    });
    const view = {
      title: "T",
      note: "N",
      eras: [
        { id: "a", title: "A", from: 2019, to: 2020 },
        { id: "b", title: "B", from: 2021, to: 2021 },
      ],
      select: { tags: ["learning"] },
    };
    const { dir, his } = scratch(
      [entry("y", { year: 2019 }), entry("j", { year: 2019, month: 6, day: 30 }), entry("k", { year: 2019, month: 7 }), entry("l", { year: 2020, month: 1, approx: true })],
      { g: view },
    );
    const { years, rows, totals } = halfYearGrid(loadView("g", { dir, his }));
    expect(years).toEqual([2019, 2020, 2021]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.kind).toBe("book");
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

  test("rows follow KINDS and count every entry once", () => {
    const v = loadView("v", { dir: FIXTURES, his: HIS });
    const { rows, totals } = halfYearGrid(v);
    expect(rows.map((r) => r.kind)).toEqual(KINDS.filter((kind) => v.entries.some((e) => e.kind === kind)));
    expect(totals.reduce((a, b) => a + b, 0)).toBe(v.entries.length);
  });
});

describe("the check CLI", () => {
  test("check exits 0 on fixture", () => {
    const run = cli("check", join(FIXTURES, "entries.json"));
    expect(run.stderr + run.stdout).toBe("");
    expect(run.status).toBe(0);
  });

  test("check exits 1 with path: message lines on an invalid file", () => {
    const { dir } = scratch([{ ...fixtureEntries().entries[0], author: "Nathan", tags: ["nope"] }]);
    const run = cli("check", join(dir, "entries.json"));
    expect(run.status).toBe(1);
    const lines = run.stderr.trim().split("\n");
    expect(lines.length).toBe(2);
    for (const line of lines) expect(line).toMatch(/^entries\.0\.(author|tags\.0): /);
  });

  test("check refuses a private entry without --private", () => {
    const { dir } = scratch([{ ...fixtureEntries().entries[0], visibility: "private" }]);
    const run = cli("check", join(dir, "entries.json"));
    expect(run.status).toBe(1);
    expect(run.stderr).toMatch(/^entries\.0\.visibility: .*french-anki-decks/);
  });

  test("check --private exits 1 on a public entry", () => {
    const run = cli("check", join(FIXTURES, "entries.json"), "--private");
    expect(run.status).toBe(1);
    expect(run.stderr).toMatch(/^entries\.0\.visibility: /m);
  });

  test("check --private exits 0 on private entries and on an empty file", () => {
    const priv = scratch([{ ...fixtureEntries().entries[0], id: "only-mine", visibility: "private" }]);
    expect(cli("check", join(priv.dir, "entries.json"), "--private").status).toBe(0);
    const empty = scratch([]);
    expect(cli("check", join(empty.dir, "entries.json"), "--private").status).toBe(0);
  });

  test("check --against fails on a shared id", () => {
    const priv = scratch([{ ...fixtureEntries().entries[1], visibility: "private" }]);
    const run = cli("check", join(priv.dir, "entries.json"), "--private", "--against", join(FIXTURES, "entries.json"));
    expect(run.status).toBe(1);
    expect(run.stderr).toMatch(/^entries\.0\.id: .*a-course/);

    const ok = scratch([{ ...fixtureEntries().entries[1], id: "only-mine", visibility: "private" }]);
    expect(cli("check", join(ok.dir, "entries.json"), "--private", "--against", join(FIXTURES, "entries.json")).status).toBe(0);
  });

  test("bad usage and unreadable files exit nonzero with a message", () => {
    expect(cli().status).not.toBe(0);
    expect(cli("lint", "x").status).not.toBe(0);
    const missing = cli("check", join(FIXTURES, "nope.json"));
    expect(missing.status).toBe(1);
    expect(missing.stderr).toMatch(/nope\.json/);
    const { dir } = scratch([]);
    writeFileSync(join(dir, "broken.json"), "{");
    expect(cli("check", join(dir, "broken.json")).status).toBe(1);
  });
});
