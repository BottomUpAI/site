import { expect, test } from "vitest";
import { loadLearning } from "../../src/lib/learning";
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
});
