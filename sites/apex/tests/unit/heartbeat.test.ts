import { expect, test } from "vitest";
import { GRADES, isMiss, loadLearning } from "../../src/lib/learning";
import { ADDED, OVERDUE, heartbeat, raster, weeks } from "../../src/lib/heartbeat";

const L = loadLearning("tests/fixtures/learning/feed.json")!;

test("every card in a field is in order of its first review, and cards never reviewed come last", () => {
  for (const f of heartbeat(L).fields) {
    const firsts = f.cards.map((c) => c.first ?? "~");
    expect(firsts).toEqual([...firsts].sort());
    expect(f.cards.slice(f.reviewed).every((c) => c.first === undefined)).toBe(true);
  }
});

test("only real events beat: one pulse per review in the stream, one appearance per card added", () => {
  const H = heartbeat(L);
  const pulses = H.beats.filter((b) => b[2] >= 1 && b[2] <= 4).length;
  const dots = H.fields.reduce((n, f) => n + f.cards.length, 0);
  const shownReviews = L.stream.events.filter((e) => e.event === "review" && H.fields.some((f) => f.cards.some((c) => c.id === e.card))).length;
  expect(pulses).toBe(shownReviews);
  expect(H.beats.filter((b) => b[2] === ADDED).length).toBe(dots);
  expect(H.beats.filter((b) => b[2] === OVERDUE).length).toBe(L.stream.events.filter((e) => e.event === "overdue").length);
  // In stream order, and a card's appearance comes before its first pulse.
  const days = H.beats.map((b) => b[0]);
  expect(days).toEqual([...days].sort((a, b) => a - b));
  const born = new Set<number>();
  for (const [, i, what] of H.beats) {
    if (what === ADDED) born.add(i);
    else expect(born.has(i)).toBe(true);
  }
});

test("a pulse leaves the state its review left", () => {
  const H = heartbeat(L);
  const last = new Map<number, number>();
  for (const [, i, , s] of H.beats) if (s >= 0) last.set(i, s);
  const cards = H.fields.flatMap((f) => f.cards);
  cards.forEach((c, i) => {
    if (c.state) expect(L.stream.events.length && ["missed", "learning", "rebuilt", "settled", "overdue"][last.get(i)!]).toBe(c.state);
  });
});

test("the raster has a tick for every review, inside its day", () => {
  const cards = heartbeat(L).fields[0]!.cards;
  const { ticks, rows, dayWidth } = raster(L, cards, 640);
  expect(rows).toBe(cards.filter((c) => c.first).length);
  expect(ticks.length).toBe(cards.reduce((n, c) => n + (L.reviewsOf.get(c.id)?.length ?? 0), 0));
  for (const t of ticks) expect(t.x).toBeLessThan(L.days.length * dayWidth);
  const w = weeks(L, cards);
  expect(w.reduce((n, x) => n + x.reviews, 0)).toBe(ticks.length);
  expect(w.at(-1)!.to).toBe(L.days.at(-1));
  // Hard is a miss in every era (weaver, Dec 19), as Again is.
  expect(w.reduce((n, x) => n + x.misses, 0)).toBe(ticks.filter((t) => isMiss(t.grade)).length);
});

test("again and hard are misses; good and easy are passes", () => {
  expect(GRADES.filter(isMiss)).toEqual(["again", "hard"]);
});

import { beatTimes, dayAt, endOf, recordAt } from "../../src/lib/replay";

test("choosing day d shows day d, and a replay's clock shows the day it is in", () => {
  const last = 9;
  for (let d = 0; d <= last; d++) expect(dayAt(endOf(d), last)).toBe(d);
  expect(dayAt(0, last)).toBe(0);
  expect(dayAt(3.4, last)).toBe(3);
  expect(dayAt(endOf(last) + 5, last)).toBe(last);
});

test("a day's beats are spaced evenly through it, in stream order", () => {
  expect(beatTimes([[0, 0, 0, -1], [0, 0, 1, 0], [2, 0, 3, 1]])).toEqual([0.25, 0.75, 2.5]);
});

test("the record at a moment holds only the beats before it", () => {
  const beats: [number, number, number, number][] = [[0, 0, 0, -1], [0, 0, 1, 0], [1, 1, 0, -1], [2, 0, 3, 2]];
  const when = beatTimes(beats);
  const r1 = recordAt(beats, when, endOf(0), 2);
  expect([...r1.born]).toEqual([1, 0]);
  expect([...r1.state]).toEqual([0, -1]);
  const r2 = recordAt(beats, when, endOf(2), 2);
  expect([...r2.born]).toEqual([1, 1]);
  expect([...r2.state]).toEqual([2, -1]);
  expect(r2.next).toBe(4);
});
