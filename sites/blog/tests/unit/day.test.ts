import { describe, expect, test } from "vitest";
import { groupByKind, parseDay } from "../../src/lib/day.ts";

const W = "2026-12-05-x.json";
const problems = (value: unknown) => {
  const result = parseDay(typeof value === "string" ? value : JSON.stringify(value), W);
  return "problems" in result ? result.problems : [];
};
const base = { version: 1, date: "2026-12-05", items: [] as unknown[] };
const item = (more: object) => ({ ...base, items: [{ kind: "mathacademy", title: "T", ...more }] });

describe("parseDay", () => {
  test("the smallest valid file", () => {
    expect(parseDay(JSON.stringify(base), W)).toEqual({ day: base });
  });

  test("every field", () => {
    const full = {
      version: 1,
      date: "2026-12-05",
      focus: 3,
      energy: null,
      items: [{ kind: "mathacademy", title: "Lesson", href: "https://notebooks.bottomuplabs.ai/nes/00-meet-mario/", detail: "40 XP", done: true }, { kind: "anki", title: "Reviews" }],
    };
    expect(parseDay(JSON.stringify(full), W)).toEqual({ day: full });
  });

  test.each([
    ["{ nope", "not valid JSON"],
    [[], "must be an object"],
    [{ ...base, version: 2 }, "version: must be 1"],
    [{ date: "2026-12-05", items: [] }, "version: must be 1"],
    [{ ...base, date: "2026-02-30" }, "date: must be a date like 2026-12-05"],
    [{ ...base, date: "5 Dec" }, "date: must be a date like 2026-12-05"],
    [{ ...base, focus: "high" }, "focus: must be a number or null"],
    [{ ...base, energy: true }, "energy: must be a number or null"],
    [{ version: 1, date: "2026-12-05" }, "items: must be a list"],
    [{ ...base, items: {} }, "items: must be a list"],
    [{ ...base, items: ["x"] }, "items.0: must be an object"],
    [item({ kind: "Math Academy" }), "items.0.kind: must be a slug (a-z, 0-9, -)"],
    [{ ...base, items: [{ kind: "a" }] }, "items.0.title: required"],
    [item({ title: "  " }), "items.0.title: required"],
    [item({ href: "http://x.example/" }), "items.0.href: must be an https:// address"],
    [item({ href: "javascript:alert(1)" }), "items.0.href: must be an https:// address"],
    [item({ href: "/relative/" }), "items.0.href: must be an https:// address"],
    [item({ href: "https://a b" }), "items.0.href: must be an https:// address"],
    [item({ detail: 5 }), "items.0.detail: must be text"],
    [item({ done: "yes" }), "items.0.done: must be true or false"],
    [{ ...base, mood: 1 }, 'unknown key "mood"'],
    [item({ mood: 1 }), 'items.0: unknown key "mood"'],
  ])("%j", (value, problem) => {
    expect(problems(value)).toEqual([`${W}: ${problem}`]);
  });

  test("every problem in a file is reported", () => {
    expect(problems({ version: 3, date: "x", items: [{ kind: "A" }] })).toEqual([
      `${W}: version: must be 1`,
      `${W}: date: must be a date like 2026-12-05`,
      `${W}: items.0.kind: must be a slug (a-z, 0-9, -)`,
      `${W}: items.0.title: required`,
    ]);
  });
});

test("groupByKind keeps first-appearance order of kinds, and item order within one", () => {
  const items = [
    { kind: "b", title: "1" },
    { kind: "a", title: "2" },
    { kind: "b", title: "3" },
  ];
  expect(groupByKind(items)).toEqual([
    { kind: "b", items: [items[0], items[2]] },
    { kind: "a", items: [items[1]] },
  ]);
});
