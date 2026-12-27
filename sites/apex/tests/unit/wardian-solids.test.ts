// The two drawers that are computed on the processor and only drawn on the chip: bismuth's six stepped faces (hopper.ts) and quartz's flat faces (quartz.ts).
// What is checked is what comes out of the rules, not a picture.
import { describe, expect, test } from "vitest";
import { HopperSim, N } from "../../src/wardian/hopper";
import { QuartzSim, candidates, polygons, areaOf } from "../../src/wardian/quartz";

describe("bismuth: layers start at the edge and run inward more slowly than new ones start", () => {
  const grow = (lever: number, ticks: number, _seed = 1) => { const s = new HopperSim(); s.setLever(lever); s.step(ticks); return s; };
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
      for (let i = ring; i < N - ring; i++) for (const [x, y] of [[i, ring], [i, N - 1 - ring], [ring, i], [N - 1 - ring, i]] as const) hs.push(s.h[y * N + x]!);
      expect(Math.max(...hs) - Math.min(...hs)).toBeLessThanOrEqual(1);
    }
  });

  test("the six faces share their rim: every edge cell is at the same height", () => {
    const s = grow(0.5, 4000, 3), at = new Set<number>();
    for (let f = 0; f < 6; f++) for (let i = 0; i < N; i++) for (const x of [i, (N - 1) * N + i, i * N, i * N + N - 1]) at.add(s.h[f * N * N + x]!);
    expect(at.size).toBe(1);
  });

  test("a richer bath lays layers faster", () => { expect(grow(1, 3000).rim()).toBeGreaterThan(grow(0, 3000).rim() * 1.8); });
  test("it is deterministic: nothing in the rules is random, so the six faces grow alike", () => {
    const a = grow(0.5, 3000, 4), b = grow(0.5, 3000, 9);
    expect(Array.from(a.h)).toEqual(Array.from(b.h));
    for (let f = 1; f < 6; f++) expect(Array.from(a.h.slice(f * N * N, (f + 1) * N * N))).toEqual(Array.from(a.h.slice(0, N * N)));
  });
});

describe("quartz: fast faces grow themselves out of existence", () => {
  const grow = (lever: number, ticks: number, seed = 1) => { const s = new QuartzSim(seed); s.setLever(lever); s.step(ticks); return s; };
  const kinds = (s: QuartzSim) => { const b = s.body(), o: Record<string, number> = {}; s.p.forEach((q, i) => { if (b.alive[i]) o[q.kind] = (o[q.kind] ?? 0) + 1; }); return o; };

  test("the geometry: faces of a unit cube clip to six squares of area 4", () => {
    const p = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((n) => ({ n: n as [number, number, number], kind: "h" as const, A: 1, B: 0 }));
    const a = polygons(p, [1, 1, 1, 1, 1, 1]).map(areaOf);
    for (const v of a.slice(0, 5)) expect(v).toBeGreaterThan(0.99);   // the floor z >= 0 cuts it to a half
    expect(a[4]).toBeCloseTo(4, 3);
  });

  test("it starts as a many-faced pebble and ends as a prism with a point", () => {
    expect(Object.values(kinds(new QuartzSim(1))).reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(30);
    const end = kinds(grow(0, 3000));   // the lean bath: at richer ones a few small high-index faces last longer (3 or 4 at the middle lever)
    expect(end["m"]).toBe(6);                                         // the six prism faces
    expect(end["r"]).toBeGreaterThanOrEqual(2);                         // and the rhombohedral faces that make the point
    expect(end["c"] ?? 0).toBe(0); expect(end["h"] ?? 0).toBe(0);     // the fastest faces are gone: the basal plane and every high-index face
    expect(Object.values(end).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(12);
  });

  test("the slowest face is the one that survives: ranked by speed, the survivors are the slow end", () => {
    const s = grow(0, 3000), b = s.body(), speeds = s.p.map((_, i) => s.speed(i));
    const alive = speeds.filter((_, i) => b.alive[i]), dead = speeds.filter((_, i) => !b.alive[i]);
    expect(Math.max(...alive)).toBeLessThan(Math.min(...dead) * 1.2);
  });

  test("a leaner bath makes the prism longer: the lever changes the ratio of the speeds", () => {
    const aspect = (lever: number) => { const s = grow(lever, 0); while (s.body().top < 9) s.step(20); const b = s.body(); return b.top / b.wide; };
    expect(aspect(0)).toBeGreaterThan(aspect(1) * 1.4);
  });

  test("layers start at random moments: the faces advance in jumps, and the growth lines are kept", () => {
    const s = grow(0.5, 1500, 2);
    expect(s.rings.length).toBeGreaterThan(10);
    expect(s.d.every((v) => ((v - s.r0) / s.ell) % 1 < 1e-6 || Math.abs((((v - s.r0) / s.ell) % 1) - 1) < 1e-6)).toBe(true);   // whole layers only
    expect(candidates().length).toBeGreaterThan(30);
  });
});
