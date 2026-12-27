// @ts-nocheck -- typed-array loops, the same arithmetic as the shader in solid.ts
// The crystal of solid.ts on the processor: for the tests, which cannot draw, and for trying rates quickly. Same rules, same numbers;
// only the noise comes from a different generator. Cells are x + n * (y + n * z).
import type { Kind } from "./solid.ts";

const NB = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

export class SolidRef {
  k: Kind; n: number; c: Float32Array; f: Float32Array; c2: Float32Array; f2: Float32Array; ticks = 0; sigma: number; gain: number; seed: number;
  constructor(k: Kind, sigma: number, gain = 1, seed = 1) {
    this.k = k; this.n = k.n; this.sigma = sigma; this.gain = gain; this.seed = seed;
    const N = k.n ** 3, m = k.n >> 1;
    this.c = new Float32Array(N).fill(sigma); this.f = new Float32Array(N); this.c2 = new Float32Array(N); this.f2 = new Float32Array(N);
    for (let z = m - k.seedR; z < m + k.seedR; z++) for (let y = m - k.seedR; y < m + k.seedR; y++) for (let x = m - k.seedR; x < m + k.seedR; x++) { const i = x + k.n * (y + k.n * z); this.f[i] = 1; this.c[i] = 0; }
  }
  rand() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
  step(m = 1) {
    const { k, n } = this, k1 = k.k1 * this.gain, k2 = k.k2 * this.gain;
    for (let t = 0; t < m; t++) {
      this.ticks++;
      const { c, f, c2, f2 } = this;
      for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const i = x + n * (y + n * z);
        if (x === 0 || y === 0 || z === 0 || x === n - 1 || y === n - 1 || z === n - 1) { c2[i] = this.sigma; f2[i] = 0; continue; }
        if (f[i] >= 1) { c2[i] = 0; f2[i] = f[i]; continue; }
        let sum = 0, ns = 0;
        for (const [dx, dy, dz] of NB) { const j = i + dx + n * (dy + n * dz); if (f[j] >= 1) { ns++; sum += c[i]; } else sum += c[j]; }
        let cc = c[i] + 0.16 * (sum - 6 * c[i]), ff = f[i];
        if (ns > 0) {
          const u = Math.max(cc, 0), r = ns === 1 ? k1 * Math.exp(-k.B / Math.max(u, 0.02)) : k2 * u;
          const df = Math.min(r * (1 + k.noise * (this.rand() - 0.5) * 2), 1 - ff);
          ff += df; cc -= k.Q * df;
        }
        if (ff >= 1) { f2[i] = 1 + this.ticks * 1e-5; c2[i] = 0; } else { f2[i] = ff; c2[i] = Math.max(cc, 0); }
      }
      this.c = c2; this.c2 = c; this.f = f2; this.f2 = f;
    }
  }
  count() { let s = 0; for (const v of this.f) if (v >= 1) s++; return s; }
  /** The height of the crystal's top at column (x, y): the highest crystal cell, or -1. */
  top(x, y) { const n = this.n; for (let z = n - 1; z >= 0; z--) if (this.f[x + n * (y + n * z)] >= 1) return z; return -1; }
}
