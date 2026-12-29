// Bismuth: neighbours and the floor (split from bismuth.test.ts so the two halves run on different workers; the tests are unchanged).
import { describe, expect, test } from "vitest";
import { Cluster, DL, type V3 } from "../../src/wardian/bismuth-model";
import { border, grow } from "./bismuth-grow";

describe("neighbours and the floor", { timeout: 120000 }, () => {
  test("two crystals meeting stop each other: some layers are stopped by a neighbour (overlap itself is not checked)", () => {
    const c = grow(6, 0.8); let blocked = 0; for (const k of c.cr) for (const v of k.blk) if (v === 1) blocked++;
    expect(blocked).toBeGreaterThan(0);
  });
  test("the face that looks at the rest of the cluster has a lower rim than the face that looks away, in most crystals (the field; blocking by a neighbour helps)", () => {
    let lower = 0, total = 0, diff = 0;
    for (const seed of Array.from({ length: 12 }, (_, i) => i + 1)) {   // (twelve seeds, not six: over seeds 1 to 24 the share is 0.71 before the cage round and 0.65 after)
      const c = grow(seed, 0.75), act = c.active();
      for (const a of act) {
        const others = act.filter((o) => o !== a); if (others.length < 3) continue;
        const m = [0, 0, 0]; for (const o of others) for (let q = 0; q < 3; q++) m[q]! += (o.c[q]! - a.c[q]!) / others.length;
        let best = -9, bf = 0; for (let f = 0; f < 6; f++) { const r = a.r[f >> 1]!, s = (f & 1 ? -1 : 1) * (r[0]! * m[0]! + r[1]! * m[1]! + r[2]! * m[2]!); if (s > best) { best = s; bf = f; } }
        const mid = (a.N >> 1) * a.N + (a.N >> 1); if (a.blk[bf * a.N * a.N + mid] === 2 || a.blk[(bf ^ 1) * a.N * a.N + mid] === 2) continue;   // (a face on the floor is stopped by it)
        total++; const d = border(a, bf) - border(a, bf ^ 1); diff += d; if (d < 0) lower++;
      }
    }
    expect(total).toBeGreaterThan(30); expect(lower / total).toBeGreaterThan(0.58); expect(diff / total).toBeLessThan(-0.5);   // shown wrong if a coin would do (round one: not measured; this run: 0.67 and -1.4 layers)
  }, 300000);
  // Round one let crystals grow below z = 0, hidden by the floor plane: 7 to 17 percent of the solid in the seeds looked at. The test samples the solid itself, not the cells' places.
  const underFloor = (c: Cluster) => { let tot = 0, under = 0; for (const k of c.cr) { const half = k.half(k.rim()), ext = k.W0 + DL * Math.max(...k.h), a = k.a as [V3, V3, V3];
    for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) for (let l = 0; l < 24; l++) { const u = [i, j, l].map((v) => ((v + 0.5) / 12 - 1) * ext) as V3, p = [0, 1, 2].map((q) => k.c[q]! + u[0] * a[0][q]! + u[1] * a[1][q]! + u[2] * a[2][q]!) as V3; if (k.has(p[0], p[1], p[2], half)) { tot++; if (p[2] < 0) under++; } } } return under / tot; };
  test("nothing grows under the floor: the floor stops a layer as a neighbour does", () => {
    for (const seed of [20, 5, 14]) expect(underFloor(grow(seed, 1))).toBeLessThan(0.01);   // round one: 0.07 to 0.17
  });
  test("every crystal rests on something: the floor, or a neighbour that has stopped its layers (seed 20 had a stray cube)", () => {
    for (const seed of [20, 5, 3, 11]) { const c = grow(seed, 1); c.cr.forEach((k, i) => { expect(k.blk.some((v) => v > 0), `seed ${seed} crystal ${i}`).toBe(true); }); }
  });
  test("the two faces of an edge never part: their border cells are one row", () => {
    const c = grow(11, 0.7); let same = 0, all = 0;
    for (const k of c.cr) for (let x = 0; x < k.n; x++) { const p = k.partner[x]!; if (p > x && !k.air[x] && !k.air[p]) { all++; if (k.h[x] === k.h[p]) same++; } }
    expect(all).toBeGreaterThan(1000); expect(same / all).toBeGreaterThan(0.97);
  });
});
