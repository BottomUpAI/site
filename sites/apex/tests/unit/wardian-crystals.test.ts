// The crystals (src/wardian): the engine is deterministic, and what the science predicts shows up in what it grows. Each prediction
// is measured, not drawn: nothing here knows a shape. The numbers are from runs on 26 December 2026 (comments), with room to spare.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { MINERALS, progress, sigmaAt, specimen } from "../../src/wardian/minerals";
import { filmColour, makeMap, paintCells } from "../../src/wardian/paint";
import { Crystal } from "../../src/wardian/engine";

const M = Object.fromEntries(MINERALS.map((m) => [m.id, m]));

function hullArea(pts: number[][]) {
  pts.sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]!);
  const cr = (o: number[], a: number[], b: number[]) => (a[0]! - o[0]!) * (b[1]! - o[1]!) - (a[1]! - o[1]!) * (b[0]! - o[0]!);
  const half = (ps: number[][]) => { const h: number[][] = []; for (const p of ps) { while (h.length >= 2 && cr(h.at(-2)!, h.at(-1)!, p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  const hull = [...half(pts), ...half([...pts].reverse())];
  let a = 0; for (let i = 0; i < hull.length; i++) { const j = (i + 1) % hull.length; a += hull[i]![0]! * hull[j]![1]! - hull[j]![0]! * hull[i]![1]!; }
  return Math.abs(a) / 2 + hull.length / 2 + 1;
}
const solidity = (c: Crystal) => { const w = c.p.w, pts: number[][] = []; for (let i = 0; i < c.n; i++) if (c.bond[i]) pts.push([i % w, (i / w) | 0]); return c.count / hullArea(pts); };

describe("the engine", () => {
  test("the same seed grows the same crystal, a different one a different crystal", () => {
    const run = (seed: number) => { const c = specimen(M["copper"]!, 0.8, seed); for (let i = 0; i < 40; i++) c.step(); return [c.count, c.t, c.age.reduce((a, b) => a + b, 0)]; };
    expect(run(3)).toEqual(run(3));
    expect(run(3)).not.toEqual(run(4));
  });
  test("it finishes: with nothing left that can freeze it says so", () => {
    const m = M["snow"]!, c = specimen(m, 0, 1);
    let n = 0; while (!c.still && n++ < 20000) c.step();
    expect(c.still).toBe(true);
  });
  test("crystal is never made of nothing: every cell that froze touched crystal", () => {
    const c = specimen(M["bismuth"]!, 0.5, 2); for (let i = 0; i < 200; i++) c.step();
    const K = c.K; let lone = 0;
    for (let i = 0; i < c.n; i++) if (c.bond[i] && c.age[i]! > 1) { let touch = false; for (let k = 0; k < K; k++) { const j = c.nb[i * K + k]!; if (j >= 0 && c.bond[j]) touch = true; } if (!touch) lone++; }
    expect(lone).toBe(0);
  });
});

describe("what the science predicts", () => {
  // Facets when lean (the field is even and a flat face waits for its nucleus), a hopper when richer (corners and edges are fed better
  // than the middle of a face: Berg), then branches (Mullins-Sekerka). Measured as how much of its convex hull the crystal fills at the
  // same size (4000 cells), the mean of three seeds: lever 0 0.93, 0.3 0.86, 1 0.73. (Not monotone at every lever between: 0.6 is 0.87.)
  test("bismuth fills less of its hull as the solution is made richer: facets, then hopper, then branches", () => {
    const at = (lever: number) => { let t = 0; for (const seed of [3, 4, 5]) { const c = specimen(M["bismuth"]!, lever, seed); while (c.count < 4000 && !c.still && c.t < 20000) c.step(); t += solidity(c); } return t / 3; };
    const [lean, mid, rich] = [at(0), at(0.3), at(1)];
    expect(lean).toBeGreaterThan(0.89);
    expect(mid).toBeLessThan(lean - 0.03);
    expect(rich).toBeLessThan(mid - 0.07);
  });
  // Wulff and Frank: the slow faces are the ones left. Quartz, seed 5, lean (lever 0 and 0.1) in a room wide enough that it never touches the
  // sides: a prism 109 to 131 cells wide with parallel sides, a tip 16 to 19 wide four rows from the top, 134 rows tall. Richer than about 0.3
  // the sides stop being flat, and that is not tested.
  test("quartz keeps its slow sides parallel and ends in a point", () => {
    for (const lever of [0, 0.1]) {
      const m = M["quartz"]!, c = specimen(m, lever, 5);
      let n = 0; while (!c.still && progress(m, c) < 1 && n++ < 20000) c.step();
      const { w, h } = c.p, rows: number[] = [];
      for (let y = 0; y < h - 4; y++) { let a = w, b = -1; for (let x = 0; x < w; x++) if (c.bond[y * w + x]) { if (x < a) a = x; if (x > b) b = x; } rows.push(b < 0 ? 0 : b - a + 1); }
      const top = rows.findIndex((r) => r > 0), maxw = Math.max(...rows);
      const body = rows.slice(top + 40, h - 30);
      expect(maxw).toBeLessThan(w - 40);                                      // not held in by the walls of the room
      expect(Math.max(...body) - Math.min(...body)).toBeLessThanOrEqual(8);   // the sides do not flare
      expect(rows[top + 4]!).toBeLessThan(maxw * 0.4);                        // the end is a point
      expect((h - 4 - top) * m.stretch * 0.866 ** -1).toBeGreaterThan(maxw); // longer than wide, on the screen
    }
  });
  // Witten and Sander: a cluster of random walkers has dimension 1.71 in the plane; Mullins-Sekerka is why it branches at all. Copper's
  // drawer, richest end, mass inside radius r against r over r = 14 to 56, four seeds, about 5000 cells each: 1.72 to 1.79.
  test("copper's branching has dimension near 1.71", () => {
    let tot = 0; const N = 4, side = 200, mid = side / 2;
    for (let s = 1; s <= N; s++) {
      const c = new Crystal({ kind: "square", w: side, h: side, sigma: 3, bonds: M["copper"]!.bonds, temper: M["copper"]!.temper, k0: M["copper"]!.k0, diff: 1, noise: M["copper"]!.noise, seed: s });
      for (let y = mid - 2; y < mid + 2; y++) for (let x = mid - 2; x < mid + 2; x++) c.put(y * side + x);
      while (!c.still && c.t < 20000 && Math.max(mid - c.x0, c.x1 - mid, mid - c.y0, c.y1 - mid) < 85) c.step();
      const rs = [14, 20, 28, 40, 56], cnt = rs.map(() => 0);
      for (let i = 0; i < c.n; i++) if (c.bond[i]) { const r = Math.hypot((i % side) - mid, ((i / side) | 0) - mid); rs.forEach((R, k) => { if (r <= R) cnt[k]!++; }); }
      const xs = rs.map(Math.log), ys = cnt.map(Math.log), mx = xs.reduce((a, b) => a + b) / 5, my = ys.reduce((a, b) => a + b) / 5;
      tot += xs.reduce((a, x, i) => a + (x - mx) * (ys[i]! - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);
    }
    expect(tot / N).toBeGreaterThan(1.55);
    expect(tot / N).toBeLessThan(1.9);
  });
});

describe("the colours of bismuth", () => {
  test("an oxide film's colour goes round as it thickens, from bare metal", () => {
    const a = filmColour(0), b = filmColour(110), c = filmColour(160), d = filmColour(210);
    for (const col of [a, b, c, d]) for (const v of col) expect(v).toBeGreaterThanOrEqual(0);
    // bare metal is nearly grey; thick film is not
    expect(Math.max(...a) - Math.min(...a)).toBeLessThan(40);
    const spread = (x: number[], y: number[]) => Math.abs(x[0]! - y[0]!) + Math.abs(x[1]! - y[1]!) + Math.abs(x[2]! - y[2]!);
    expect(spread(b, c)).toBeGreaterThan(60);
    expect(spread(c, d)).toBeGreaterThan(60);
  });
});

describe("the page", () => {
  const page = readFileSync(new URL("../../src/pages/wardian-case/crystals/index.astro", import.meta.url), "utf8");
  const script = readFileSync(new URL("../../src/scripts/crystals.ts", import.meta.url), "utf8");
  test("asks nothing of any other host and sends nothing", () => {
    for (const src of [page, script]) { expect(src).not.toMatch(/https?:\/\/(?!bottomuplabs)[^"' )]*\.(js|css|png|jpg|webp|woff2?|json)/); expect(src).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|WebSocket/); }
  });
  test("every drawer has alt text and a line of what was put in", () => {
    for (const m of MINERALS) { expect(page).toContain(`id: "${m.id}"`); }
    expect((page.match(/alt:\s*"/g) ?? []).length).toBe(MINERALS.length);
    expect((page.match(/line:\s*"Put in:/g) ?? []).length).toBe(MINERALS.length);
  });
  test("every mineral has a lever range inside what was tested", () => {
    for (const m of MINERALS) { expect(m.sigma[0]).toBeLessThan(m.sigma[1]); expect(m.sigma[1]).toBeLessThanOrEqual(3); expect(sigmaAt(m, 0)).toBeCloseTo(m.sigma[0], 6); expect(sigmaAt(m, 1)).toBeCloseTo(m.sigma[1], 6); }
  });
  test("painting colours every crystal cell, and the map to pixels stays inside the lattice, square and hex", () => {
    for (const id of ["bismuth", "quartz"]) {
      const m = M[id]!, c = specimen(m, 0.5, 1); for (let i = 0; i < 30; i++) c.step();
      const cells = new Uint32Array(c.n); paintCells(c, m.mat, cells, { stairs: m.stairs, light: [-0.7, -0.7], glow: 1 });
      for (let i = 0; i < c.n; i++) if (c.bond[i]) expect(cells[i]! >>> 24).toBe(255);
      const { map, W, H } = makeMap(m.kind, m.w, m.h, m.scale, m.stretch);
      expect(map.length).toBe(W * H);
      let lo = 0, hi = 0; for (const v of map) { if (v < lo) lo = v; if (v > hi) hi = v; }
      expect(lo).toBeGreaterThanOrEqual(-1); expect(hi).toBeLessThan(c.n);
    }
  });
  test("every drawer has a pace", () => { for (const m of MINERALS) expect(m.cps).toBeGreaterThan(0); });
});
