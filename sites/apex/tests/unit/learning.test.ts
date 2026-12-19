import { expect, test } from "vitest";
import { clip, loadLearning, parse, shortDay, stateCounts } from "../../src/lib/learning";

const fixture = "tests/fixtures/learning/feed.json";

test("the fixture feed loads, and every review belongs to a card", () => {
  const L = loadLearning(fixture);
  expect(L).toBeDefined();
  for (const [card] of L!.feed.reviews.rows) expect(L!.card.has(card)).toBe(true);
  expect(L!.days.length).toBe(L!.grasp().settled.length);
});

test("an unknown key in the feed is an error", () => {
  const L = loadLearning(fixture)!;
  expect(() => parse({ ...L.feed, answers: [] })).toThrow(/unknown answers/);
  expect(() => parse({ ...L.feed, version: 2 })).toThrow(/version/);
});

test("the subjects' grasp adds up to every card's", () => {
  const L = loadLearning(fixture)!;
  const sum = L.subjects.map((s) => L.grasp(s.id).settled.at(-1) ?? 0).reduce((a, b) => a + b, 0);
  expect(sum).toBe(L.grasp().settled.at(-1));
});

test("state counts leave suspended cards out", () => {
  const cards = [
    { id: "1", subject: "x", kind: "cell", front: "", state: "settled" as const },
    { id: "2", subject: "x", kind: "cell", front: "", state: "settled" as const, suspended: true },
    { id: "3", subject: "x", kind: "cell", front: "" },
  ];
  expect(stateCounts(cards)).toMatchObject({ settled: 1, waiting: 1 });
});

test("labels", () => {
  expect(shortDay("2026-12-07")).toBe("Dec 7");
  expect(shortDay("2026-12-07", true)).toBe("Dec 7, 2026");
  expect(clip("x".repeat(80)).length).toBe(70);
});
