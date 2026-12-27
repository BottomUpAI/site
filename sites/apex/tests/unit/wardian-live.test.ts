// The live crystals (src/wardian): what the rules predict shows up in the numbers they make. The shaders cannot run here, so these run the same
// arithmetic on the processor (snow-ref.ts, solid-ref.ts: the same rules, line for line); tests/e2e/wardian-physics.spec.ts runs the real
// shaders in a browser and checks them against these. Nothing here knows a shape.
import { describe, expect, test } from "vitest";
import { SnowRef, hexd, rot60 } from "../../src/wardian/snow-ref";
import { snowParams } from "../../src/wardian/snow";

describe("snow: Gravner and Griffeath's lattice map", { timeout: 180000 }, () => {
  const run = (seed: number, lever: number, L = 110, ticks = 500) => { const f = new SnowRef(L, snowParams(seed, lever)); f.step(ticks); return f; };

  test("the six arms are alike: the field turned through 60 degrees is the field", () => {
    for (const [seed, lever] of [[1, 0.2], [2, 0.9]] as const) {
      const f = run(seed, lever), { L, a, c, d } = f;
      let cells = 0, bad = 0;
      for (let y = 2; y < L - 2; y++) for (let x = 2; x < L - 2; x++) {
        if (hexd(x, y, L) >= f.R - 1) continue;
        const [u, v] = rot60(x, y, L), i = y * L + x, j = v * L + u;
        cells++; if (a[i] !== a[j] || c[i] !== c[j] || d[i] !== d[j]) bad++;
      }
      expect(f.count()).toBeGreaterThan(300);   // it grew: this is not six alike nothings
      expect(bad).toBe(0);                      // exactly: the masses are kept to 2^-21, so sums are exact in any order
      expect(cells).toBeGreaterThan(5000);
    }
  });

  test("richer vapour grows faster and branches more (the paper's Fig. 9: plate, sectored plate, dendrite)", () => {
    // at the same reach (40 cells): how many ticks it took, and what share of the hexagon that reach describes is crystal. Two seeds, 26 Dec 2026:
    // lever 0 took about 2200 ticks, lever 0.5 about 1150 to 1200, lever 1 about 700 to 750; the filled share falls from about 0.48 to 0.44 to 0.415 (own count, 27 Dec 2026)
    const at = (lever: number) => { let ticks = 0, fill = 0; for (const seed of [3, 4]) { const f = new SnowRef(150, snowParams(seed, lever)); let n = 0; while (f.reach() < 40 && n < 20000) { f.step(50); n += 50; } ticks += n / 2; fill += f.count() / (3 * 40 * 41 + 1) / 2; } return { ticks, fill }; };
    const [lean, mid, rich] = [at(0), at(0.5), at(1)];
    expect(lean.ticks).toBeGreaterThan(mid.ticks * 1.4); expect(mid.ticks).toBeGreaterThan(rich.ticks * 1.25);
    expect(lean.fill).toBeGreaterThan(rich.fill + 0.02); expect(lean.fill).toBeGreaterThan(mid.fill - 0.005);   // the dendrite fills less of its hexagon than the plate
  });

  test("different seeds and lever positions are different flakes", () => {
    const key = (f: SnowRef) => [f.count(), f.reach()].join();
    const set = new Set([[1, 0.5], [2, 0.5], [3, 0.5], [1, 0.1], [1, 0.9]].map(([s, l]) => key(run(s!, l!, 100, 400))));
    expect(set.size).toBe(5);
  });

  test("the lever is vapour density, from the paper's plate to its dendrite", () => {
    expect(snowParams(1, 0).rho).toBeCloseTo(0.42, 6);
    expect(snowParams(1, 1).rho).toBeCloseTo(0.55, 6);
    const p = snowParams(9, 0.5);
    for (const v of [p.beta, p.alpha, p.theta, p.kappa, p.mu]) expect(v).toBeGreaterThan(0);
    expect(p.beta).toBeGreaterThan(1);   // the paper's beta is above 1 (it is a threshold on boundary mass, and 1 is the basic one)
  });
});
