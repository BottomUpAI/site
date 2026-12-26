import { expect, test } from "vitest";
import { type Stream, clip, codeSpans, derive, loadLearning, parse, shortDay, stateCounts } from "../../src/lib/learning";

const fixture = "tests/fixtures/learning/feed.json";

test("the fixture feed loads, and every review belongs to a card", () => {
  const L = loadLearning(fixture);
  expect(L).toBeDefined();
  for (const [card] of L!.feed.reviews.rows) expect(L!.card.has(card)).toBe(true);
  expect(L!.days.length).toBe(L!.grasp().settled.length);
});

test("an unknown key in the feed is an error", () => {
  const L = loadLearning(fixture)!;
  expect(() => parse({ ...L.stream, answers: [] })).toThrow(/unknown answers/);
  expect(() => parse({ ...L.stream, version: 1 })).toThrow(/version/);
});

test("an unknown event, an unknown key on an event, or events out of order are errors", () => {
  const L = loadLearning(fixture)!;
  const day = L.stream.events[0]!.day;
  expect(() => parse({ ...L.stream, events: [{ day, event: "typed", card: "1" }] })).toThrow(/unknown event typed/);
  expect(() => parse({ ...L.stream, events: [{ day, event: "added", card: "1", answer: "x" }] })).toThrow(/unknown answer/);
  expect(() => parse({ ...L.stream, events: [...L.stream.events].reverse() })).toThrow(/out of order/);
});

test("the fixture's derived figures are the ones the emitter derives from the same stream", () => {
  // Folded by the emitter's derive() from this fixture, Dec 19, 2026.
  expect(loadLearning(fixture)!.feed.totals).toEqual({
    cards_reviewed: 17, settled: 8, reviews: 241, days_drilled: 38, ever_missed: 17, missed_then_settled: 8, notebooks_complete: 2,
  });
});

const tiny = (events: Stream["events"], through: string): Stream => ({
  version: 2,
  through,
  rules: { settled_days: 7, rollover_hours: 4 },
  kinds: ["cell"],
  subjects: [{ id: "s", title: "S", notebooks: ["s/01-a"] }],
  notebooks: [{ id: "s/01-a", subject: "s", title: "S 1", sections: [], exercises: [] }],
  cards: [{ id: "9", subject: "s", kind: "cell", front: "", notebook: "s/01-a" }],
  events,
});

test("a card's state on each day is the one its latest event left", () => {
  const f = derive(
    tiny(
      [
        { day: "2026-12-01", event: "started", notebook: "s/01-a" },
        { day: "2026-12-01", event: "added", card: "9" },
        { day: "2026-12-01", event: "review", card: "9", grade: "again", seconds: 4, interval: 0, misses: ["value"], state: "missed" },
        { day: "2026-12-02", event: "review", card: "9", grade: "good", seconds: 3, interval: 1, misses: [], state: "rebuilt" },
        { day: "2026-12-11", event: "overdue", card: "9", state: "overdue" },
        { day: "2026-12-13", event: "review", card: "9", grade: "good", seconds: 2, interval: 9, misses: [], state: "settled" },
      ],
      "2026-12-13",
    ),
  );
  const g = f.grasp.subjects["s"]!;
  const at = (day: string) => f.grasp.days.indexOf(day);
  expect(g.missed[at("2026-12-01")]).toBe(1);
  expect(g.rebuilt[at("2026-12-10")]).toBe(1);
  expect(g.overdue[at("2026-12-12")]).toBe(1);
  expect(g.settled[at("2026-12-13")]).toBe(1);
  expect(f.grasp.notebooks["s/01-a"]).toEqual(g);
  const card = f.cards[0]!;
  expect(card).toMatchObject({ added: "2026-12-01", first: "2026-12-01", settled: "2026-12-13", state: "settled", interval: 9 });
  expect(f.totals).toMatchObject({ cards_reviewed: 1, settled: 1, reviews: 3, days_drilled: 3, ever_missed: 1, missed_then_settled: 1 });
  expect(f.notebooks[0]).toMatchObject({ status: "in-progress", started: "2026-12-01" });
});

test("a notebook finished and then reset is complete but not counted as finished", () => {
  const f = derive(
    tiny(
      [
        { day: "2026-11-01", event: "started", notebook: "s/01-a" },
        { day: "2026-11-01", event: "commit", notebook: "s/01-a", count: 2 },
        { day: "2026-11-03", event: "finished", notebook: "s/01-a" },
        { day: "2026-12-06", event: "reset", notebook: "s/01-a" },
      ],
      "2026-12-06",
    ),
  );
  expect(f.notebooks[0]).toMatchObject({ status: "complete", completed: "2026-11-03", reset: "2026-12-06", commits: { "2026-11-01": 2 } });
  expect(f.totals.notebooks_complete).toBe(0);
  expect(f.grasp.days).toEqual([]);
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

test("a card's inline code is cut out of its text without the backticks", () => {
  expect(codeSpans("Write `make_one_0(xs)`, the `xs` one.")).toEqual([
    { code: false, text: "Write " },
    { code: true, text: "make_one_0(xs)" },
    { code: false, text: ", the " },
    { code: true, text: "xs" },
    { code: false, text: " one." },
  ]);
  expect(codeSpans("a lone ` stays")).toEqual([{ code: false, text: "a lone ` stays" }]);
});

test("a card's fenced code is code as written: its fence lines go, its backticks are its own, never a span", () => {
  expect(codeSpans("```python\nx = `a` + `b`\n```\nThen `x`.")).toEqual([
    { code: false, text: "x = `a` + `b`\nThen " },
    { code: true, text: "x" },
    { code: false, text: "." },
  ]);
  // a front cut off inside its fence: the rest is code as written
  expect(codeSpans("```\nf(`q`)")).toEqual([{ code: false, text: "f(`q`)" }]);
});

test("a front the feed cut off inside a span loses the span's orphan backtick; nothing after it is set as code", () => {
  expect(codeSpans("`sep = \",\"` becomes `list(\"d,,b")).toEqual([
    { code: true, text: 'sep = ","' },
    { code: false, text: ' becomes list("d,,b' },
  ]);
  expect(codeSpans("Make it from the two lists.\nNo rereading. `levels")).toEqual([{ code: false, text: "Make it from the two lists.\nNo rereading. levels" }]);
  // a lone backtick in the words, or on an earlier line, is a backtick
  expect(codeSpans("press ` then go")).toEqual([{ code: false, text: "press ` then go" }]);
  expect(codeSpans("a `b\nc")).toEqual([{ code: false, text: "a `b\nc" }]);
});
