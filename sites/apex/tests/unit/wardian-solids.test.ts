// Quartz's flat faces (quartz.ts), computed on the processor and drawn on the chip. Bismuth's tests are in bismuth.test.ts.
// What is checked is what comes out of the rules, not a picture.
import { describe, expect, test } from "vitest";
import { QuartzSim, candidates, polygons, areaOf } from "../../src/wardian/quartz";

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

  test("faces advance in jumps of one layer, a fast face often and a slow one rarely, and the growth lines are kept", () => {
    const s = new QuartzSim(2); s.setLever(0.5); s.step(1500);
    expect(s.rings.length).toBeGreaterThan(10);
    const jumps = [0, 0], last = [s.d[0]!, s.d[6]!];
    for (let t = 0; t < 400; t++) { s.step(1); [0, 6].forEach((i, k) => { if (s.d[i]! !== last[k]) { expect(s.d[i]! - last[k]!).toBeCloseTo(s.ell, 9); jumps[k]!++; last[k] = s.d[i]!; } }); }
    expect(jumps[0]).toBeGreaterThan(0); expect(jumps[1]!).toBeGreaterThan(jumps[0]! * 1.5);   // r moves faster than m
    expect(candidates().length).toBeGreaterThan(30);
  });
});
