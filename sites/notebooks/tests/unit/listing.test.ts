import { describe, expect, test } from "vitest";
import { BY_LABEL, KEEPER, STATUS_LABEL, dateLine, describe as describeNotebook,  describeSubject, neighbours, recentlyCompleted, subjects, type Listed } from "../../src/lib/listing.ts";

const entry = (subject: string, name: string, more: Partial<Listed> = {}): Listed => ({
  id: `${subject}/${name}`,
  subject,
  name,
  subjectTitle: subject.toUpperCase(),
  subjectOrder: 0,
  order: 0,
  status: "in-progress",
  by: "nathan-and-claude",
  started: "2026-11-01",
  updated: "2026-11-01",
  title: name,
  titleHtml: name,
  summary: "",
  ...more,
});

describe("subjects", () => {
  test("groups by subject in site order, notebooks in index order", () => {
    const grouped = subjects([
      entry("nes", "b", { subjectOrder: 1, order: 1 }),
      entry("shaders", "x", { subjectOrder: 0, subjectDescription: "About shaders." }),
      entry("nes", "a", { subjectOrder: 1, order: 0 }),
    ]);
    expect(grouped.map((s) => [s.id, s.title, s.description, s.notebooks.map((n) => n.name)])).toEqual([
      ["shaders", "SHADERS", "About shaders.", ["x"]],
      ["nes", "NES", undefined, ["a", "b"]],
    ]);
  });
});

describe("recentlyCompleted", () => {
  const all = [
    entry("nes", "old", { status: "complete", completed: "2026-11-03", title: "Old" }),
    entry("nes", "wip"),
    entry("nes", "new", { status: "complete", completed: "2026-11-20", title: "New" }),
    entry("nes", "tie-2", { status: "complete", completed: "2026-11-10", title: "Z, the later one", order: 2 }),
    entry("nes", "tie-1", { status: "complete", completed: "2026-11-10", title: "A, the earlier one", order: 1 }),
    entry("arrays", "tie-9", { status: "complete", completed: "2026-11-10", order: 9, subjectOrder: 1 }),
    entry("arrays", "tie-10", { status: "complete", completed: "2026-11-10", order: 10, subjectOrder: 1 }),
  ];

  test("only complete notebooks, newest first", () => {
    expect(recentlyCompleted(all).map((n) => n.name)).toEqual(["new", "tie-2", "tie-1", "tie-10", "tie-9", "old"]);
  });

  test("completed on the same day: a subject's notebooks stay together, the later in its index first", () => {
    const sameDay = recentlyCompleted(all).filter((n) => n.completed === "2026-11-10");
    expect(sameDay.map((n) => n.id)).toEqual(["nes/tie-2", "nes/tie-1", "arrays/tie-10", "arrays/tie-9"]);
  });

  test("at most the limit, 20 unless told otherwise", () => {
    expect(recentlyCompleted(all, 2).map((n) => n.name)).toEqual(["new", "tie-2"]);
    const many = Array.from({ length: 25 }, (_, i) => entry("nes", `n${i}`, { status: "complete", completed: "2026-11-10" }));
    expect(recentlyCompleted(many)).toHaveLength(20);
  });
});

describe("neighbours", () => {
  const all = [entry("nes", "a", { order: 0 }), entry("nes", "c", { order: 2 }), entry("nes", "b", { order: 1 }), entry("shaders", "x", { order: 1 })];
  test("the previous and next notebook in the same subject, by index order", () => {
    expect(neighbours(all, all[2]!)).toMatchObject({ previous: { name: "a" }, next: { name: "c" } });
    expect(neighbours(all, all[0]!)).toMatchObject({ previous: undefined, next: { name: "b" } });
    expect(neighbours(all, all[3]!)).toEqual({ previous: undefined, next: undefined });
  });
});

describe("dateLine", () => {
  test("started; completed when complete; updated only when it is later than both", () => {
    expect(dateLine(entry("nes", "a", { started: "2026-11-01", updated: "2026-11-01" }))).toEqual([{ label: "Started", date: "2026-11-01" }]);
    expect(dateLine(entry("nes", "a", { status: "complete", started: "2026-11-01", completed: "2026-11-03", updated: "2026-11-02" }))).toEqual([
      { label: "Started", date: "2026-11-01" },
      { label: "Completed", date: "2026-11-03" },
    ]);
    expect(dateLine(entry("nes", "a", { status: "complete", started: "2026-11-01", completed: "2026-11-03", updated: "2026-12-01" }))).toEqual([
      { label: "Started", date: "2026-11-01" },
      { label: "Completed", date: "2026-11-03" },
      { label: "Updated", date: "2026-12-01" },
    ]);
  });

  test("a reset notebook states only its reset", () => {
    expect(dateLine(entry("nes", "a", { status: "complete", started: "2026-11-01", completed: "2026-11-03", reset: "2026-12-06", updated: "2026-12-06" }))).toEqual([
      { label: "Reset", date: "2026-12-06" },
    ]);
  });
});

test("every author and status has a label", () => {
  expect(BY_LABEL).toEqual({
    nathan: "Nathan Douglas",
    "nathan-and-claude": "Nathan Douglas with Claude",
    claude: "Claude",
    "third-party": "Third-party",
  });
  expect(STATUS_LABEL).toEqual({ "in-progress": "In progress", complete: "Complete" });
});

describe("page descriptions", () => {
  test("a notebook's own description wins; else its first paragraph; never its title alone", () => {
    expect(describeNotebook(entry("a", "x", { description: "Its own words here.", summary: "The first paragraph." }))).toBe("Its own words here.");
    expect(describeNotebook(entry("a", "x", { summary: "The first paragraph." }))).toBe("The first paragraph.");
    const made = describeNotebook(entry("a", "x", { title: "Arrays 8: running values", summary: "arrays 8 running values" }));
    expect(made).toBe("Arrays 8: running values: a lesson notebook in A, in progress, shown as saved with its outputs.");
    expect(describeNotebook(entry("a", "x", { status: "complete", summary: "" }))).toContain("finished");
  });

  test("a long paragraph is cut at a word, within 200 characters", () => {
    const d = describeNotebook(entry("a", "x", { summary: "word ".repeat(80) }));
    expect(d.length).toBeLessThanOrEqual(200);
    expect(d.endsWith("…")).toBe(true);
  });

  test("a subject without a description is described by its notebooks, in order", () => {
    const [s] = subjects([entry("a", "two", { title: "Two", order: 1 }), entry("a", "one", { title: "One", order: 0 })]);
    expect(describeSubject(s!)).toBe("2 lesson notebooks on A, in order: One; Two.");
    expect(describeSubject({ ...s!, description: "Its own." })).toBe("Its own.");
  });

  test("Detent keeps the notebooks, and the byline stays as it was", () => {
    expect(KEEPER).toEqual({ name: "Detent", href: "https://bottomuplabs.ai/agents/detent/" });
    expect(BY_LABEL["nathan-and-claude"]).toBe("Nathan Douglas with Claude");
  });
});
