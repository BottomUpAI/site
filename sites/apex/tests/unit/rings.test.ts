// The timeline's growth rings: where each entry's arc sits (LOOK=chart's picture; src/lib/rings.ts).
import { expect, test } from "vitest";
import type { Shown } from "@bottomuplabs/ui/timeline/load";
import { layout, span } from "../../src/lib/rings";

const e = (id: string, date: Shown["date"], end?: Shown["end"], over: Partial<Shown> = {}): Shown => ({
  id, date, end, kind: "project", title: `T ${id}`, description: "d", author: "Claude", source: [{ name: "x" }], tags: ["learning"], voice: "agent", ...over,
});

test("a month is a month, a span ends at its end month's end, a year-only entry is the year", () => {
  expect(span(e("a", { year: 2024, month: 1 }))).toEqual([2024, 2024 + 1 / 12]);
  expect(span(e("b", { year: 2024, month: 3 }, { year: 2024, month: 5 }))).toEqual([2024 + 2 / 12, 2024 + 5 / 12]);
  expect(span(e("c", { year: 2020 }, { year: 2022 }))).toEqual([2020, 2023]);
  expect(span(e("d", { year: 2023 }))).toEqual([2023, 2024]);
});

test("an entry across New Year is cut and carried on in the next ring", () => {
  const { arcs, rings } = layout([e("x", { year: 2025, month: 11 }, { year: 2026, month: 2 })]);
  expect(arcs.map((a) => [a.year, +a.from.toFixed(4), +a.to.toFixed(4)])).toEqual([[2025, +(10 / 12).toFixed(4), 1], [2026, 0, +(2 / 12).toFixed(4)]]);
  expect(rings.map((r) => r.year)).toEqual([2025, 2026]);
});

test("overlapping entries take lanes, a ring is as thick as its lanes, rings run outward in order", () => {
  const { arcs, rings } = layout([e("a", { year: 2024, month: 1 }, { year: 2024, month: 6 }), e("b", { year: 2024, month: 3 }), e("c", { year: 2024, month: 8 }), e("d", { year: 2023, month: 5 })]);
  const lane = Object.fromEntries(arcs.map((a) => [a.id, a.lane]));
  expect(lane).toEqual({ a: 0, b: 1, c: 0, d: 0 });
  expect(rings.map((r) => [r.year, r.lanes])).toEqual([[2023, 1], [2024, 2]]);
  expect(rings[0]!.r1).toBeLessThan(rings[1]!.r0);
});

test("the whole drawing fits its radius, however many entries", () => {
  const many = Array.from({ length: 80 }, (_, i) => e(`e${i}`, { year: 2019 + (i % 8), month: 1 + (i % 12) }, { year: 2019 + (i % 8), month: 12 }));
  expect(layout(many).radius).toBeLessThanOrEqual(180.0001);
  expect(layout([]).arcs).toEqual([]);
});

test("a year with no entry still has its ring, so the rings count the years without a gap (as the grid does)", () => {
  const { rings, arcs } = layout([e("a", { year: 2020, month: 3 }), e("b", { year: 2023, month: 5 })]);
  expect(rings.map((r) => [r.year, r.lanes])).toEqual([[2020, 1], [2021, 0], [2022, 0], [2023, 1]]);
  expect(arcs.map((a) => a.year)).toEqual([2020, 2023]);
  for (let i = 1; i < rings.length; i++) expect(rings[i]!.r0).toBeGreaterThan(rings[i - 1]!.r1);
});

test("a long run of mostly empty years still fits the radius", () => {
  expect(layout([e("a", { year: 1990 }), e("b", { year: 2026, month: 1 })]).radius).toBeLessThanOrEqual(180.0001);
});
