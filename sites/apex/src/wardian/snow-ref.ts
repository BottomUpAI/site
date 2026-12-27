// @ts-nocheck -- typed-array loops, kept to the same arithmetic as the shaders in snow.ts line for line
// The same lattice map on the processor: for the tests (which cannot draw), for checking the shaders against it, and for the tool
// that makes the stills. Fields a, b, c, d of an L x L grid; the six neighbours are E, W, N, S, NE, SW.
import type { SnowParams } from "./snow.ts";

const Q = (x: number) => Math.round(x * 2097152) / 2097152; // as in the shader: masses are multiples of 2^-21, so sums are exact and order cannot matter
const DX = [1, -1, 0, 0, 1, -1], DY = [0, 0, 1, -1, 1, -1];
export const hexd = (x: number, y: number, L: number) => { const qx = x - L / 2, qy = y - L / 2; return Math.max(Math.abs(qx), Math.abs(qy), Math.abs(qx - qy)); };

export class SnowRef {
  a: Float32Array; b: Float32Array; c: Float32Array; d: Float32Array; t: Float32Array; L: number; R: number; ticks = 0; p: SnowParams;
  constructor(L: number, p: SnowParams) {
    this.L = L; this.R = L / 2 - 3; this.p = { ...p };
    const n = L * L;
    this.a = new Float32Array(n); this.b = new Float32Array(n); this.c = new Float32Array(n); this.d = new Float32Array(n).fill(p.rho); this.t = new Float32Array(n);
    const o = (L / 2) * L + L / 2; this.a[o] = 1; this.c[o] = 1; this.d[o] = 0;
  }
  step(n = 1) {
    const { L, R, a, b, c, d, t, p } = this;
    for (let k = 0; k < n; k++) {
      // (i) diffusion and (ii) freezing; t is the new vapour
      for (let y = 1; y < L - 1; y++) for (let x = 1; x < L - 1; x++) {
        const i = y * L + x;
        if (hexd(x, y, L) >= R) { b[i] = 0; c[i] = 0; t[i] = p.rho; continue; }
        if (a[i]) { t[i] = 0; continue; }
        let sum = d[i], m = 0;
        for (let q = 0; q < 6; q++) { const j = i + DY[q] * L + DX[q]; if (a[j]) { m++; sum += d[i]; } else sum += d[j]; }
        const v = Q(sum / 7);
        if (m > 0) { const f = Q(p.kappa * v); b[i] += v - f; c[i] += f; t[i] = 0; } else t[i] = v;
      }
      d.set(t);
      // (iii) attachment and (iv) melting, from the state after (i) and (ii)
      const flip = [], melt = [];
      for (let y = 1; y < L - 1; y++) for (let x = 1; x < L - 1; x++) {
        const i = y * L + x;
        if (a[i] || hexd(x, y, L) >= R) continue;
        let m = 0, ds = d[i];
        for (let q = 0; q < 6; q++) { const j = i + DY[q] * L + DX[q]; if (a[j]) m++; ds += d[j]; }
        if (!m) continue;
        const join = m >= 4 || (m === 3 ? (b[i] >= 1 || (ds < p.theta && b[i] >= p.alpha)) : b[i] >= p.beta);
        if (join) flip.push(i);
        else melt.push(i);
      }
      for (const i of melt) { const mm = Q(p.mu * b[i]), g = Q(p.gamma * c[i]); d[i] += mm + g; b[i] -= mm; c[i] -= g; }  // after the pass: every test above saw the same vapour
      for (const i of flip) { a[i] = 1; c[i] += b[i]; b[i] = 0; d[i] = 0; }
    }
    this.ticks += n;
  }
  count() { let s = 0; for (const v of this.a) s += v; return s; }
  /** Reach along the row and column through the centre, in cells. */
  reach() { const { L, a } = this; let r = 0; for (let i = 0; i < L; i++) { if (a[(L / 2) * L + i]) r = Math.max(r, Math.abs(i - L / 2)); if (a[i * L + L / 2]) r = Math.max(r, Math.abs(i - L / 2)); } return r; }
}

/** The lattice's own rotation by 60 degrees about the centre: (x, y) to (x - y, x). */
export const rot60 = (x: number, y: number, L: number): [number, number] => { const qx = x - L / 2, qy = y - L / 2; return [qx - qy + L / 2, qx + L / 2]; };
