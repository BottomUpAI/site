// Bismuth, round three: a cluster of hopper crystals grown from a melt, then the melt is poured off and the crystals cool in air and take their colours.
// Every flaw has a cause in here, and nothing is noise painted on the picture (the seed picks causes: how many crystals, how they sit, where the draught comes from).
//  - A crystal is a skewed cube (three axes 87.6 degrees apart, as the pseudocubic cell of bismuth is) cut by six height fields (solid on solid): see HopperSim of round two.
//  - The bath is a field. Each crystal's edges are fed from it, and every crystal (itself included) is a sink in it: the undercooling at a point is the bath's minus the
//    sum of 1/r from the sinks, with their mirror images in the crucible floor (steady diffusion, point sinks; ours). That was meant to make a crystal's corners (far from its own faces) run ahead
//    and starve the face that looks at a neighbour. KNOWN DEFECT: as tuned (K.alpha) the depletion is past the 0.55 clamp everywhere, so the field only slows every edge alike (STUDY.md).
//    A neighbour stops a layer outright (a cell cannot lay into solid). The floor does not: cells below z = 0 keep growing, hidden by the floor plane (known, not fixed).
//  - Pairs of screw dislocations of opposite sign (the way a dislocation line leaves and re-enters a face) are step sources: a cut of one layer between two cores.
//  - Neighbours are nucleated on the first at different times, some twinned (180 degrees about a threefold axis), some at a small angle, some at any angle.
//  - The melt is poured off: its level falls, and a cell above it stops growing and starts to oxidise. Oxide grows by the parabolic law at the cell's temperature; the cell cools
//    at a rate that depends on how sheltered it is (deep in the hopper) and on which way the draught blows. Thickness is what the colour comes from (bismuth-film.ts).
import { rng } from "./mould.ts";

export const N = 48, DL = 0.085, MAXC = 24, PG = 2000, PD = 800;   // cells a face side, a layer's thickness, most crystals, phase length of growth and of pouring and cooling
export const K = { k2: 0.04, ke: 0.027, Q: 0.04, D: 0.1, kap: 0.0012, alpha: 0.022, kox: 3600, qr: 14100, tm: 544, ta: 300, tau: 65 };
export const SIGMA: [number, number] = [0.6, 1];
export type V3 = [number, number, number];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Rotation by angle t about unit axis u, as three columns. */
function rot(u: V3, t: number): V3[] {
  const c = Math.cos(t), s = Math.sin(t), v = 1 - c, [x, y, z] = u;
  return [[c + x * x * v, y * x * v + z * s, z * x * v - y * s], [x * y * v - z * s, c + y * y * v, z * y * v + x * s], [x * z * v + y * s, y * z * v - x * s, c + z * z * v]];
}
const apply = (R: V3[], a: V3): V3 => [0, 1, 2].map((r) => R[0]![r]! * a[0] + R[1]![r]! * a[1] + R[2]![r]! * a[2]) as V3;

export class Crystal {
  rate = 1; a: V3[]; r: V3[]; c: V3; W0: number; t0: number; twin: boolean; N: number; n: number;
  h!: Int16Array; f!: Float32Array; cs!: Float32Array; ox!: Float32Array; h2!: Int16Array; f2!: Float32Array; cs2!: Float32Array; cut!: Int8Array; blk!: Uint8Array; air!: Float32Array; edge!: Float32Array; shelter!: Float32Array; rimv = 0; up = new Float32Array(6);
  constructor(a: V3[], c: V3, W0: number, t0: number, twin: boolean, rand: () => number, nn = N) {
    this.N = nn; this.n = nn * nn * 6; const m = this.n; this.h = new Int16Array(m); this.f = new Float32Array(m); this.cs = new Float32Array(m); this.ox = new Float32Array(m); this.h2 = new Int16Array(m); this.f2 = new Float32Array(m); this.cs2 = new Float32Array(m);
    this.cut = new Int8Array(m); this.blk = new Uint8Array(m); this.air = new Float32Array(m); this.edge = new Float32Array(12 * nn).fill(1); this.shelter = new Float32Array(m);
    this.a = a; this.c = c; this.W0 = W0; this.t0 = t0; this.twin = twin;
    const [a0, a1, a2] = a as [V3, V3, V3], v = dot(a0, cross(a1, a2));
    this.r = [cross(a1, a2), cross(a2, a0), cross(a0, a1)].map((q) => q.map((x) => x / v) as V3);   // reciprocal vectors: u_k = r_k . (P - c)
    for (let f = 0; f < 6; f++) if (rand() < 0.3) this.pair(f, rand);
  }
  /** Two screw dislocations of opposite sign d cells apart: a one-layer cut between them. The cells either side of the cut see each other one layer higher and lower. */
  pair(face: number, rand: () => number) { const N = this.N;
    const d = 6 + Math.floor(rand() * 9), i0 = 8 + Math.floor(rand() * (N - 16 - d)), j = 8 + Math.floor(rand() * (N - 16));
    for (let i = i0; i < i0 + d; i++) this.cut[face * N * N + j * N + i] = 1;
  }
  half(rim: number) { return this.W0 + DL * rim; }
  rim() { const N = this.N; let s = 0, n = 0; for (let f = 0; f < 6; f++) for (let i = 0; i < N; i++) { s += this.h[f * N * N + i]!; n++; } return s / n; }
  /** Lattice position of the centre of a cell's next layer on face f; the face's normal axis, then the two lateral ones. */
  uOf(f: number, i: number, j: number, h: number, half: number): V3 { const N = this.N;
    const k = f >> 1, u: V3 = [0, 0, 0]; u[k] = (f & 1 ? -1 : 1) * (this.W0 + DL * h); u[(k + 1) % 3] = ((i + 0.5) / N * 2 - 1) * half; u[(k + 2) % 3] = ((j + 0.5) / N * 2 - 1) * half; return u;
  }
  world(u: V3): V3 { const [a0, a1, a2] = this.a as [V3, V3, V3]; return [0, 1, 2].map((q) => this.c[q]! + u[0] * a0[q]! + u[1] * a1[q]! + u[2] * a2[q]!) as V3; }
  lattice(p: V3): V3 { const d: V3 = [p[0] - this.c[0], p[1] - this.c[1], p[2] - this.c[2]]; return [dot(this.r[0]!, d), dot(this.r[1]!, d), dot(this.r[2]!, d)]; }
  /** Is a world point in the solid? (heights read at the cell it lies over) */
  has(p: V3, half: number): boolean { const N = this.N;
    const u = this.lattice(p);
    for (let k = 0; k < 3; k++) {
      const s = u[k]!, f = 2 * k + (s < 0 ? 1 : 0), ia = Math.floor(((u[(k + 1) % 3]! / half) * 0.5 + 0.5) * N), ib = Math.floor(((u[(k + 2) % 3]! / half) * 0.5 + 0.5) * N);
      if (ia < 0 || ib < 0 || ia >= N || ib >= N) return false;
      if (Math.abs(s) > this.W0 + DL * this.h[f * N * N + ib * N + ia]!) return false;
    }
    return true;
  }
  /** One tick of this crystal: interior cells fill beside a step at k2 c and use the solute; rim cells lay a layer every 1/(ke sigma_edge); cells in air oxidise. */
  tick(g: number, s: number, ph: number, kox: number, draught: number) {
    const N = this.N, { k2, ke, Q, D, kap } = K, { h, f, cs, h2, f2, cs2, ox, blk, cut, air, edge, up } = this, k2g = k2 * g * this.rate, kg = ke * g * this.rate;
    for (let face = 0; face < 6; face++) {
      const o = face * N * N; let upf = 0;
      for (let j = 1; j < N - 1; j++) for (let x = o + j * N + 1, e = x + N - 2; x < e; x++) {
        if (air[x]) continue;
        const cc = cs[x]!, hh = h[x]!; let r = 0;
        if (!blk[x] && (h[x - 1]! > hh || h[x + 1]! > hh || h[x - N]! - cut[x - N]! > hh || h[x + N]! + cut[x]! > hh)) r = k2g * cc; let ff = f[x]! + r, h1 = hh;
        if (ff >= 1) { ff -= 1; h1++; ox[x] = 0; }
        upf += r; h2[x] = h1; f2[x] = ff; const cn = cc + D * (cs[x - 1]! + cs[x + 1]! + cs[x - N]! + cs[x + N]! - 4 * cc) + kap * (s - cc) - Q * r; cs2[x] = cn > 0 ? cn : 0;
      }
      up[face] = up[face]! + upf;
      for (let q = 0; q < 4 * N; q++) {   // the rim: the four lines of the face's border
        const i = q < N ? q : q < 2 * N ? 0 : q < 3 * N ? q - 2 * N : N - 1, j = q < N ? 0 : q < 2 * N ? q - N : q < 3 * N ? N - 1 : q - 3 * N, x = o + j * N + i;
        if (air[x]) continue;
        const ei = edge[this.edgeOf(face, i, j)]!; let ff = f[x]! + (blk[x] ? 0 : kg * ei), hh = h[x]!; if (ff >= 1) { ff -= 1; hh++; ox[x] = 0; }
        h2[x] = hh; f2[x] = ff; cs2[x] = ei;
      }
    }
    if (ph > PG) for (let x = 0; x < this.n; x++) {   // in air: nothing grows; the oxide does, at the cell's temperature (Newton cooling from the melt's, faster where exposed and into the draught)
      const a = air[x]!; if (!a) continue;
      const T = K.ta + (K.tm - K.ta) * Math.exp(-(ph - a) / (K.tau * Math.exp(2.4 * this.shelter[x]!) * draught));
      ox[x] = ox[x]! + g * kox * Math.exp(-K.qr * (1 / T - 1 / K.tm)); h2[x] = h[x]!; f2[x] = f[x]!; cs2[x] = cs[x]!;
    }
    this.h = h2; this.f = f2; this.cs = cs2; this.h2 = h; this.f2 = f; this.cs2 = cs;
  }
  /** Which edge of the cube a rim cell is on, and how far along it: index into `edge` (12 edges of N samples). */
  edgeOf(f: number, i: number, j: number): number { const N = this.N;
    const k = f >> 1, neg = f & 1;
    if (i === 0 || i === N - 1) return (((k + 2) % 3) * 4 + neg * 2 + (i === 0 ? 1 : 0)) * N + j;
    return (((k + 1) % 3) * 4 + (j === 0 ? 1 : 0) * 2 + neg) * N + i;
  }
}

/** The whole specimen: crystals, bath, floor, the pouring off. */
export class Cluster {
  cr: Crystal[] = []; ph = 0; ticks = 0; sigma = SIGMA[0]; gain = 1; seed: number; wind: V3; windK: number; level = 1e9; zTop = 0; upT = 0; kox: number; draught: number;
  constructor(seed: number) {
    this.seed = seed; const rand = rng(seed * 2654435761 + 1);
    const u = rand(), n = u < 0.06 ? 1 : u < 0.2 ? 2 + Math.floor(rand() * 3) : u < 0.45 ? 5 + Math.floor(rand() * 5) : u < 0.8 ? 10 + Math.floor(rand() * 8) : 18 + Math.floor(rand() * 7);
    const axisDown = unit([rand() - 0.5, rand() - 0.5, rand() * 0.6 + 0.2]);
    const skew = 87.6 * Math.PI / 180, mk = (R: V3[]): V3[] => {   // the skewed cube: x axis, y at 87.6 degrees from it, z at 87.6 degrees from both, then turned by R
      const cz = Math.cos(skew), ax: V3 = [1, 0, 0], ay: V3 = [cz, Math.sin(skew), 0], zx = cz, zy = (cz - cz * cz) / Math.sin(skew), az: V3 = [zx, zy, Math.sqrt(1 - zx * zx - zy * zy)];
      return [ax, ay, az].map((v) => apply(R, v));
    };
    const R0 = rot(axisDown, rand() * 6.28), sizes: number[] = [];
    this.wind = unit([rand() - 0.5, rand() - 0.5, 0.2]); this.windK = 0.15 + rand() * 0.45; this.draught = 0.7 + rand() * 0.7; this.kox = K.kox * (0.5 + rand() * 1.1);
    for (let i = 0; i < n; i++) {
      const t0 = i === 0 ? 0 : (0.03 + rand() * 0.7) * PG, W0 = i === 0 ? 0.9 : 0.15 + 0.5 * rand() * rand(), rate = 0.5 + 0.6 * rand(), Wf = W0 + DL * 0.0124 * (PG - t0) * rate; sizes.push(Wf);
      const nn = Math.min(N, Math.max(16, 4 * Math.round((14 + 34 * Math.pow(Wf / 2.3, 1.3)) / 4)));   // a small crystal needs fewer cells
      if (i === 0) { this.cr.push(Object.assign(new Crystal(mk(R0), [0, 0, 1.2], W0, 0, false, rand, nn), { rate })); continue; }
      const pi = Math.floor(rand() * i), p = this.cr[pi]!, kind = rand(), twin = kind < 0.3;
      const R = twin ? rot(unit([1, 1, 1]), Math.PI) : rot(unit([rand() - 0.5, rand() - 0.5, rand() - 0.5]), kind < 0.75 ? (0.06 + rand() * 0.5) : rand() * 3);
      const base = p.a.map((v) => apply(R, v)) as V3[];   // the parent's axes, turned: a twin or a small-angle neighbour, or any angle
      const az = rand() * 6.28, el = rand() * 1.2 - 0.1, d = (sizes[pi]! + Wf) * (0.25 + rand() * 0.4);
      const c: V3 = [p.c[0] + d * Math.cos(az) * Math.cos(el), p.c[1] + d * Math.sin(az) * Math.cos(el), Math.max(0.5 * Wf, Math.min(p.c[2] + d * Math.sin(el), 1.2 * Wf + 0.3))];
      this.cr.push(Object.assign(new Crystal(base, c, W0, t0, twin, rand, nn), { rate }));
    }
    this.zTop = Math.max(...this.cr.map((c, i) => c.c[2] + sizes[i]! * 1.8));
  }
  setLever(v: number) { const x = Math.max(0, Math.min(1, v)); this.sigma = SIGMA[0] + (SIGMA[1] - SIGMA[0]) * x; this.gain = 0.6 + 0.8 * x; }
  active() { return this.cr.filter((c) => c.t0 <= this.ph); }
  progress() { return Math.min(1, this.ph / (PG + PD)); }
  /** The undercooling's shortfall at a point: each sink of strength q at x depletes 1/r, as does its image in the floor (z = 0). */
  private sinks: number[] = [];
  private gather() {
    this.sinks = [];
    for (const c of this.active()) {
      const w = c.W0 + DL * c.rimv, soft = 0.3 * w, e = Math.max(this.ticks - this.upT, 1);
      for (let f = 0; f < 6; f++) { const k = f >> 1, u: V3 = [0, 0, 0]; u[k] = f & 1 ? -w : w; const p = c.world(u); this.sinks.push(p[0], p[1], p[2], K.alpha * w * (c.up[f]! / e) * 3, soft); }
      for (let e2 = 0; e2 < 12; e2++) {
        const k = Math.floor(e2 / 4), u: V3 = [0, 0, 0]; u[(k + 1) % 3] = (e2 & 2 ? -1 : 1) * w; u[(k + 2) % 3] = (e2 & 1 ? -1 : 1) * w; const p = c.world(u), q = K.ke * this.sigma * this.gain * N * K.alpha * w * 0.5;
        this.sinks.push(p[0], p[1], p[2], q, soft);
      }
    }
  }
  depletion(p: V3): number {
    let s = 0; const S = this.sinks;
    for (let i = 0; i < S.length; i += 5) {
      const dx = p[0] - S[i]!, dy = p[1] - S[i + 1]!, dz = p[2] - S[i + 2]!, a2 = S[i + 4]! ** 2, ez = p[2] + S[i + 2]!;   // the image sits at -z
      s += S[i + 3]! * (1 / Math.sqrt(dx * dx + dy * dy + dz * dz + a2) + 1 / Math.sqrt(dx * dx + dy * dy + ez * ez + a2));
    }
    return s;
  }
  /** Refresh each crystal's edge supply from the field, and stop the layers that have met the floor or another crystal. */
  fieldUpdate() {
    const act = this.active(); for (const c of act) c.rimv = c.rim(); this.gather();
    for (const c of act) {
      const half = c.half(c.rimv), N = c.N, near = act.filter((o) => o !== c && Math.hypot(o.c[0] - c.c[0], o.c[1] - c.c[1], o.c[2] - c.c[2]) < 1.8 * (o.half(o.rimv) + half) * 1.7);
      for (let e = 0; e < 12; e++) {
        const k = Math.floor(e / 4);
        const smp: number[] = [];   // the field is smooth along an edge: nine samples, joined by straight lines
        for (let q = 0; q <= 8; q++) {
          const u: V3 = [0, 0, 0]; u[k] = (q / 4 - 1) * half; u[(k + 1) % 3] = (e & 2 ? -1 : 1) * (c.W0 + DL * c.rimv); u[(k + 2) % 3] = (e & 1 ? -1 : 1) * (c.W0 + DL * c.rimv);
          smp.push(Math.max(0.55, 1 - this.depletion(c.world(u))) * this.sigma);
        }
        for (let s = 0; s < N; s++) { const x = s / (N - 1) * 8, i0 = Math.min(7, Math.floor(x)); c.edge[e * N + s] = smp[i0]! + (smp[i0 + 1]! - smp[i0]!) * (x - i0); }
      }
      if (this.ticks % 144 === 1) for (let f = 0; f < 6; f++) {   // a layer stops where it would run into another crystal: looked for now and then
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
          const x = f * N * N + j * N + i; if (c.blk[x]) continue;
          const p = c.world(c.uOf(f, i, j, c.h[x]! + 1, half));
          let hit = false; for (const o of near) if (!hit && o.has(p, o.half(o.rimv))) hit = true;
          if (hit) c.blk[x] = 1;
        }
      }
    }
    for (const c of act) c.up.fill(0); this.upT = this.ticks;
  }
  private expose() {   // the melt level has fallen past some cells: they meet the air, and how sheltered each is (for its cooling) is known then
    for (const c of this.active()) {
      const half = c.half(c.rimv), N = c.N;
      for (let f = 0; f < 6; f++) {
        const rimMean = (() => { let s = 0; for (let i = 0; i < N; i++) s += c.h[f * N * N + i]!; return s / N; })(), nrm = c.r[f >> 1]!, side = f & 1 ? -1 : 1;
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
          const x = f * N * N + j * N + i; if (c.air[x]) continue;
          if (c.world(c.uOf(f, i, j, c.h[x]!, half))[2] < this.level) continue;
          c.air[x] = this.ph; const m = (N - 1) / 2, rad = 1 - Math.max(Math.abs(i - m), Math.abs(j - m)) / m;   // how sheltered: deep in the hopper, and (smoothly) toward the middle of the face; the draught takes the side it blows on
          let edge = 0; for (let d = 1; d <= 2; d++) if (i >= d && j >= d && i < N - d && j < N - d && (c.h[x - d]! !== c.h[x]! || c.h[x + d]! !== c.h[x]! || c.h[x - d * N]! !== c.h[x]! || c.h[x + d * N]! !== c.h[x]!)) { edge = 1.1 - 0.5 * d; break; }   // a tread's edge is a thin plate and cools fast
          c.shelter[x] = Math.min(1, Math.max(-0.8, 0.3 * (rimMean - c.h[x]!) / 12 + 0.7 * rad - 0.5 * Math.max(0, dot(nrm, this.wind) * side) - 0.5 * edge));
        }
      }
    }
  }
  step(m = 1) {
    const g = this.gain, s = this.sigma;
    for (let t = 0; t < m && this.ph < PG + PD; t++) {
      this.ticks++; this.ph += g;
      if (this.ticks % 48 === 1) this.fieldUpdate();
      if (this.ph > PG) { this.level = this.zTop * (1 - Math.min(1, (this.ph - PG) / (PD * 0.4))) - 0.1; if (this.ticks % 6 === 0) this.expose(); }
      for (const c of this.active()) c.tick(g, s, this.ph, this.kox, this.draught);
    }
  }
  /** Oxide thickness in nm of a cell: the parabolic law's root, with a nanometre or two of native film. */
  static thick(ox: number) { return 2 + Math.sqrt(ox); }
}
