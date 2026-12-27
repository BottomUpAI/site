// The two drawers that are computed on the processor and only drawn on the chip: bismuth's six stepped faces (hopper.ts).
// What is checked is what comes out of the rules, not a picture.
import { describe, expect, test } from "vitest";
import { HopperSim, N } from "../../src/wardian/hopper";

describe("bismuth: layers start at the edge and run inward more slowly than new ones start", () => {
  const grow = (lever: number, ticks: number) => { const s = new HopperSim(); s.setLever(lever); s.step(ticks); return s; };
  const row = (s: HopperSim, face = 0) => Array.from({ length: N / 2 }, (_, i) => s.h[face * N * N + (N / 2) * N + i]!);

  test("a hollow of stairs: the rim is high, the middle lags, and the height falls by single layers", () => {
    const s = grow(0.5, 9000), r = row(s);
    expect(s.rim() - s.mid()).toBeGreaterThanOrEqual(6);                       // a hollow of 6 layers or more
    for (let i = 1; i < r.length; i++) expect(r[i]!).toBeLessThanOrEqual(r[i - 1]!);   // never up on the way in
    const drops = r.slice(1).map((v, i) => r[i]! - v), steps = drops.filter((d) => d > 0);
    expect(steps.length).toBeGreaterThanOrEqual(6);                            // several terraces
    expect(Math.max(...drops)).toBeLessThanOrEqual(2);                         // each riser a layer or two, not a cliff
    expect(r.filter((v, i) => i > 0 && v === r[i - 1]).length).toBeGreaterThan(r.length / 3);   // and treads several cells wide
  });

  test("the terraces are squares: cells the same distance from the rim stand at the same height (to a layer)", () => {
    const s = grow(0.5, 9000);
    for (const ring of [4, 8, 12, 16]) {
      const hs: number[] = [];
      for (let f = 0; f < 6; f++) for (let i = ring; i < N - ring; i++) for (const [x, y] of [[i, ring], [i, N - 1 - ring], [ring, i], [N - 1 - ring, i]] as const) hs.push(s.h[f * N * N + y * N + x]!);
      expect(Math.max(...hs) - Math.min(...hs)).toBeLessThanOrEqual(1);
    }
  });

  test("a richer bath lays layers faster", () => { expect(grow(1, 3000).rim()).toBeGreaterThan(grow(0, 3000).rim() * 1.8); });
  test("nothing in the rules is random, so the six faces come out alike and a run repeats", () => {
    const a = grow(0.5, 3000), b = grow(0.5, 3000);
    expect(Array.from(a.h)).toEqual(Array.from(b.h));
    for (let f = 1; f < 6; f++) expect(Array.from(a.h.slice(f * N * N, (f + 1) * N * N))).toEqual(Array.from(a.h.slice(0, N * N)));
  });
});
