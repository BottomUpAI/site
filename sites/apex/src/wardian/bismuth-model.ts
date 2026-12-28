// Bismuth, round four: a cluster of hopper crystals grown from a melt, then the melt is poured off and the crystals cool in air and take their colours.
// Every flaw has a cause in here, and nothing is noise painted on the picture (the seed picks causes: how many crystals, how they sit, where the draught comes from).
//  - A crystal is a skewed cube (three axes 87.6 degrees apart, as the pseudocubic cell of bismuth is) cut by six height fields (solid on solid).
//  - The bath is a field. Every face and edge of every crystal is a point sink worth what it takes up each tick, and the bath is stirred beyond a screening length (K.lam), so only
//    near neighbours matter: the undercooling at an edge is the bath's, times 0.2 plus 0.8 over 1 + the depletion there (ours; the bath is never wholly shut off, as it is stirred). A crowded corner is starved, an open one runs on, and a starved
//    edge takes less, which eases its neighbours. Neighbours stop a layer outright (a cell cannot lay into solid), and so does the floor.
//  - Pairs of screw dislocations of opposite sign are step sources: a cut of one layer between two cores. Impurity pins hold a step back (it bows between them), and a step cannot
//    move below a threshold of solute (K.c0), so a step stalls where it is starved and breaks off.
//  - Neighbours start on the surface of an earlier crystal, some twinned (180 degrees about a threefold axis), some at a small angle, some at any angle. The first stands on the floor.
//  - The melt is poured off: its level falls, and a cell above it stops growing and starts to oxidise. Oxide grows by the parabolic law at the cell's temperature; the cell cools
//    at a rate that depends on how sheltered it is (deep in the hopper) and on which way the draught blows. Thickness is what the colour comes from (bismuth-film.ts).
// Nothing here blocks for long: the slow parts (the field, the scan for neighbours, the pouring) are spread over ticks, one crystal or one face at a time.
import { rng } from "./mould.ts";

export const N = 48, DL = 0.085, MAXC = 24, PG = 2000, PD = 800, AW = 3 * N, AH = 2048;   // cells a face side, a layer's thickness, most crystals, phase length of growth and of pouring and cooling; the atlas
export const K = { k2: 0.04, ke: 0.027, Q: 0.04, D: 0.1, kap: 0.0012, alpha: 150, s0: 0.9, fl: 0.2, lam: 1.6, c0: 0.2, pin: 0.15, kox: 3600, qr: 14100, tm: 544, ta: 300, tau: 65, slope: 0.8 };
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
  rate = 1; a: V3[]; r: V3[]; c: V3; W0: number; t0: number; twin: boolean; N: number; n: number; E: number; id = 0; live = false; parent?: Crystal; placed = false; dir: V3 = [0, 0, 1];
  h!: Int16Array; f!: Float32Array; cs!: Float32Array; ox!: Float32Array; h2!: Int16Array; f2!: Float32Array; cs2!: Float32Array; cut!: Int8Array; blk!: Uint8Array; pin!: Uint8Array; air!: Float32Array; edge!: Float32Array; shelter!: Float32Array;
  rimv = 0; up = new Float32Array(6); oxl!: Int32Array; nox = 0; oxPh = 0; partner!: Int32Array;
  constructor(a: V3[], c: V3, W0: number, t0: number, twin: boolean, rand: () => number, nn = N, pseed = 1) {
    this.N = nn; this.n = nn * nn * 6; const m = this.n; this.h = new Int16Array(m); this.f = new Float32Array(m); this.cs = new Float32Array(m); this.ox = new Float32Array(m); this.h2 = new Int16Array(m); this.f2 = new Float32Array(m); this.cs2 = new Float32Array(m);
    this.cut = new Int8Array(m); this.blk = new Uint8Array(m); this.pin = new Uint8Array(m); this.air = new Float32Array(m); this.edge = new Float32Array(12 * nn).fill(1); this.shelter = new Float32Array(m); this.oxl = new Int32Array(m);
    this.a = a; this.c = c; this.W0 = W0; this.t0 = t0; this.twin = twin; this.E = Math.abs(a[0]![2]!) + Math.abs(a[1]![2]!) + Math.abs(a[2]![2]!);
    const [a0, a1, a2] = a as [V3, V3, V3], v = dot(a0, cross(a1, a2));
    this.r = [cross(a1, a2), cross(a2, a0), cross(a0, a1)].map((q) => q.map((x) => x / v) as V3);   // reciprocal vectors: u_k = r_k . (P - c)
    for (let f = 0; f < 6; f++) if (rand() < 0.3) this.pair(f, rand);
    const first = new Int32Array(12 * nn).fill(-1); this.partner = new Int32Array(m).fill(-1);   // on each edge of the cube the two faces' border cells are one row of the crystal: they must not part
    for (let f = 0; f < 6; f++) for (let j = 0; j < nn; j++) for (let i = 0; i < nn; i++) if (i === 0 || j === 0 || i === nn - 1 || j === nn - 1) { const x = f * nn * nn + j * nn + i, e = this.edgeOf(f, i, j); if (first[e]! < 0) first[e] = x; else { this.partner[x] = first[e]!; this.partner[first[e]!] = x; } }
    const pr = rng(pseed), dens = 0.006 + 0.03 * pr() ** 2;   // impurities that hold a step back: a density of its own for each crystal
    for (let x = 0; x < m; x++) if (pr() < dens) this.pin[x] = 1;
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
  /** The world height of a cell's layer h (no allocation: this runs over every cell). */
  zOf(f: number, i: number, j: number, h: number, half: number): number { const N = this.N, k = f >> 1, a = this.a as [V3, V3, V3];
    return this.c[2] + (f & 1 ? -1 : 1) * (this.W0 + DL * h) * a[k]![2] + ((i + 0.5) / N * 2 - 1) * half * a[(k + 1) % 3]![2] + ((j + 0.5) / N * 2 - 1) * half * a[(k + 2) % 3]![2];
  }
  /** Is a world point in the solid? (heights read at the cell it lies over) */
  has(px: number, py: number, pz: number, half: number): boolean { const N = this.N, r = this.r as [V3, V3, V3], dx = px - this.c[0], dy = py - this.c[1], dz = pz - this.c[2];
    const u = [r[0][0] * dx + r[0][1] * dy + r[0][2] * dz, r[1][0] * dx + r[1][1] * dy + r[1][2] * dz, r[2][0] * dx + r[2][1] * dy + r[2][2] * dz];
    for (let k = 0; k < 3; k++) {
      const s = u[k]!, f = 2 * k + (s < 0 ? 1 : 0), ia = Math.floor(((u[(k + 1) % 3]! / half) * 0.5 + 0.5) * N), ib = Math.floor(((u[(k + 2) % 3]! / half) * 0.5 + 0.5) * N);
      if (ia < 0 || ib < 0 || ia >= N || ib >= N) return false;
      if (Math.abs(s) > this.W0 + DL * this.h[f * N * N + ib * N + ia]!) return false;
    }
    return true;
  }
  /** One tick of this crystal: interior cells fill beside a step at k2 times the solute above a threshold (a pin slows it) and use the solute; rim cells lay a layer every 1/(ke supply). */
  tick(g: number, s: number) {
    const N = this.N, { k2, ke, Q, D, kap, c0, pin: kp } = K, { h, f, cs, h2, f2, cs2, blk, cut, air, edge, up, pin } = this, k2g = k2 * g * this.rate / (1 - c0), kg = ke * g * this.rate;
    for (let face = 0; face < 6; face++) {
      const o = face * N * N, hf = this.half(this.rimv); let upf = 0;
      for (let j = 1; j < N - 1; j++) for (let x = o + j * N + 1, e = x + N - 2; x < e; x++) {
        if (air[x]) continue;
        const cc = cs[x]!, hh = h[x]!; let r = 0;
        if (!blk[x] && cc > c0 && (h[x - 1]! > hh || h[x + 1]! > hh || h[x - N]! - cut[x - N]! > hh || h[x + N]! + cut[x]! > hh)) r = k2g * (cc - c0) * (pin[x] ? kp : 1); let ff = f[x]! + r, h1 = hh;
        if (ff >= 1) { ff -= 1; h1++; }
        upf += r; h2[x] = h1; f2[x] = ff; const cn = cc + D * (cs[x - 1]! + cs[x + 1]! + cs[x - N]! + cs[x + N]! - 4 * cc) + kap * (s - cc) - Q * r; cs2[x] = cn > 0 ? cn : 0;
      }
      up[face] = up[face]! + upf;
      for (let q = 0; q < 4 * N; q++) {   // the rim: the four lines of the face's border
        const i = q < N ? q : q < 2 * N ? 0 : q < 3 * N ? q - 2 * N : N - 1, j = q < N ? 0 : q < 2 * N ? q - N : q < 3 * N ? N - 1 : q - 3 * N, x = o + j * N + i;
        if (air[x]) continue;
        const ei = edge[this.edgeOf(face, i, j)]!; const pt = this.partner[x]!; let ff = f[x]! + (blk[x] || (pt >= 0 && blk[pt]) ? 0 : kg * ei), hh = h[x]!;
        if (ff >= 1) { if (this.zOf(face, i, j, hh + 1, hf) < 0) { blk[x] = 2; ff = 0.999; } else { ff -= 1; hh++; this.foot(o, i, j, hh, hf); } }   // a layer that would go under the floor does not
        h2[x] = hh; f2[x] = ff; cs2[x] = ei;
      }
    }
    this.h = h2; this.f = f2; this.cs = cs2; this.h2 = h; this.f2 = f; this.cs2 = cs;
  }
  /** Oxide, for the cells that are in the air: thickness squared grows at the parabolic law's rate at the cell's temperature (Newton cooling from the melt's, faster where exposed and into the draught). */
  oxidise(ph: number, kox: number, draught: number) {
    const dt = ph - this.oxPh; this.oxPh = ph; const { air, shelter, ox, oxl } = this;
    for (let k = 0; k < this.nox; k++) { const x = oxl[k]!, T = K.ta + (K.tm - K.ta) * Math.exp(-(ph - air[x]!) / (K.tau * Math.exp(2.4 * shelter[x]!) * draught)); ox[x] = ox[x]! + dt * kox * Math.exp(-K.qr * (1 / T - 1 / K.tm)); }
  }
  /** A rim cell has laid layer hn: the stairs inward of it rise to hold it to the core. The drawn solid is the cube cut by three slabs, so a rim standing over low cells is a wire along the edges, not metal:
   *  the heights must fall inward no faster than K.slope of a cell's width (2 half / N) to a layer's thickness (DL), and the stairs follow the rim down to that, at the rim's own pace. */
  foot(o: number, i: number, j: number, hn: number, half: number) { const N = this.N, g = K.slope * 2 * half / (N * DL), { h2, blk, air } = this;
    for (let dir = 0; dir < 2; dir++) {
      const at = dir ? j : i; if (at !== 0 && at !== N - 1) continue;
      const st = (at === 0 ? 1 : -1) * (dir ? N : 1), top = Math.min(N / 2 - 1, Math.ceil(hn / g));
      for (let d = 1, x = o + j * N + i + st; d <= top; d++, x += st) { const need = Math.ceil(hn - d * g), a = x - o, xi = a % N, xj = (a - xi) / N; if (need <= 0) break; if (xi > 0 && xj > 0 && xi < N - 1 && xj < N - 1 && h2[x]! < need && blk[x] !== 2 && !air[x] && this.zOf(o / (N * N), xi, xj, need, half) >= 0) h2[x] = need; }   // (the border lines are the rim's own; a cell a neighbour has stopped (blk 1) is raised all the same, the neighbour's metal holds it, but not under the floor)
    }
  }
  /** Which edge of the cube a rim cell is on, and how far along it: index into `edge` (12 edges of N samples). */
  edgeOf(f: number, i: number, j: number): number { const N = this.N;
    const k = f >> 1, neg = f & 1;
    if (i === 0 || i === N - 1) return (((k + 2) % 3) * 4 + neg * 2 + (i === 0 ? 1 : 0)) * N + j;
    return (((k + 1) % 3) * 4 + (j === 0 ? 1 : 0) * 2 + neg) * N + i;
  }
}

export const SMOOTH = 1;
const SC = { p: new Float32Array(N * N), q: new Float32Array(N * N) };   // scratch for the smoothing

/** The whole specimen: crystals, bath, floor, the pouring off. */
export class Cluster {
  cr: Crystal[] = []; ph = 0; ticks = 0; sigma = SIGMA[0]; gain = 1; seed: number; wind: V3; windK: number; level = 1e9; zTop = 0; upT = 0; kox: number; draught: number; slots: [number, number][] = [];
  constructor(seed: number) {
    this.seed = seed; const rand = rng(seed * 2654435761 + 1);
    const u = rand(), n = u < 0.06 ? 1 : u < 0.2 ? 2 + Math.floor(rand() * 3) : u < 0.45 ? 5 + Math.floor(rand() * 5) : u < 0.8 ? 10 + Math.floor(rand() * 8) : 18 + Math.floor(rand() * 7);
    const skew = 87.6 * Math.PI / 180, mk = (R: V3[]): V3[] => {   // the skewed cube: x axis, y at 87.6 degrees from it, z at 87.6 degrees from both, then turned by R
      const cz = Math.cos(skew), ax: V3 = [1, 0, 0], ay: V3 = [cz, Math.sin(skew), 0], zx = cz, zy = (cz - cz * cz) / Math.sin(skew), az: V3 = [zx, zy, Math.sqrt(1 - zx * zx - zy * zy)];
      return [ax, ay, az].map((v) => apply(R, v));
    };
    const t0s = Array.from({ length: n }, () => (0.03 + rand() * 0.7) * PG).sort((a, b) => a - b); t0s[0] = 0;   // start times first and in order, so a parent always exists before its child
    const tilt = rot(unit([rand() - 0.5, rand() - 0.5, 1e-4]), rand() * 0.9), yaw = rot([0, 0, 1], rand() * 6.28), sizes: number[] = [];   // the first crystal stands on the floor: on a face, or tilted up onto an edge
    this.wind = unit([rand() - 0.5, rand() - 0.5, 0.2]); this.windK = 0.15 + rand() * 0.45; this.draught = 0.7 + rand() * 0.7; this.kox = K.kox * (0.5 + rand() * 1.1);
    for (let i = 0; i < n; i++) {
      const t0 = t0s[i]!, W0 = i === 0 ? 0.9 : 0.15 + 0.5 * rand() * rand(), rate = 0.5 + 0.6 * rand(), Wf = W0 + DL * 0.0124 * (PG - t0) * rate; sizes.push(Wf);
      const nn = Math.min(N, Math.max(16, 4 * Math.round((14 + 34 * Math.pow(Wf / 2.3, 1.3)) / 4))), ps = seed * 7919 + i * 104729 + 3;   // a small crystal needs fewer cells
      let cr: Crystal;
      if (i === 0) { const a = mk(tilt).map((v) => apply(yaw, v)) as V3[], E = Math.abs(a[0]![2]) + Math.abs(a[1]![2]) + Math.abs(a[2]![2]); cr = new Crystal(a, [0, 0, W0 * E + 0.02], W0, 0, false, rand, nn, ps); }
      else {
        const pi = Math.floor(rand() * i), p = this.cr[pi]!, kind = rand(), twin = kind < 0.3;
        const R = twin ? rot(unit([1, 1, 1]), Math.PI) : rot(unit([rand() - 0.5, rand() - 0.5, rand() - 0.5]), kind < 0.75 ? (0.06 + rand() * 0.5) : rand() * 3);
        const base = p.a.map((v) => apply(R, v)) as V3[];   // the parent's axes, turned: a twin or a small-angle neighbour, or any angle
        const az = rand() * 6.28, el = rand() * 1.2 - 0.1, dir: V3 = [Math.cos(az) * Math.cos(el), Math.sin(az) * Math.cos(el), Math.sin(el)];
        const hp = p.W0 + DL * 0.0124 * (t0 - p.t0) * p.rate, reach = Math.max(...p.r.map((q) => Math.abs(dot(q, dir)))), d = (hp + 0.5 * W0) / reach;   // it starts on the surface the parent has by then, partly in it
        const E = Math.abs(base[0]![2]) + Math.abs(base[1]![2]) + Math.abs(base[2]![2]);
        cr = new Crystal(base, [p.c[0] + d * dir[0], p.c[1] + d * dir[1], Math.max(p.c[2] + d * dir[2], 0.9 * W0 * E + 0.02)], W0, t0, twin, rand, nn, ps); cr.parent = p; cr.dir = dir;
      }
      cr.rate = rate; cr.id = i; this.cr.push(cr);
    }
    this.zTop = Math.max(...this.cr.map((c, i) => c.c[2] + sizes[i]! * 1.8));
    let x = 0, y = 0, rowH = 0;   // the atlas the chip reads: shelves, left to right, a new one when the row is full
    for (const c of this.cr) { const w = 3 * c.N, h = 2 * c.N; if (x + w > AW) { x = 0; y += rowH; rowH = 0; } this.slots.push([x, y]); x += w; rowH = Math.max(rowH, h); }
  }
  setLever(v: number) { const x = Math.max(0, Math.min(1, v)); this.sigma = SIGMA[0] + (SIGMA[1] - SIGMA[0]) * x; this.gain = 0.6 + 0.8 * x; }
  active() { return this.cr.filter((c) => c.t0 <= this.ph); }
  progress() { return Math.min(1, this.ph / (PG + PD)); }
  /** Every face and edge of every crystal is a point sink worth the volume it takes up each tick (what it is growing at: a starved edge takes less); the image in the floor stops the flow. */
  private sinks: number[] = [];
  private gather(act: Crystal[]) {
    this.sinks = []; const e = Math.max(this.ticks - this.upT, 1);
    for (const c of act) {
      const w = c.W0 + DL * c.rim(), soft = 0.3 * w, vc = (2 * w / c.N) ** 2 * DL * K.alpha, N = c.N;
      for (let f = 0; f < 6; f++) { const k = f >> 1, u: V3 = [0, 0, 0]; u[k] = f & 1 ? -w : w; const p = c.world(u); this.sinks.push(p[0], p[1], p[2], vc * c.up[f]! / e, soft, c.id); }
      for (let e2 = 0; e2 < 12; e2++) {
        const k = Math.floor(e2 / 4), u: V3 = [0, 0, 0]; u[(k + 1) % 3] = (e2 & 2 ? -1 : 1) * w; u[(k + 2) % 3] = (e2 & 1 ? -1 : 1) * w; const p = c.world(u);
        let sum = 0; for (let s = 0; s < N; s++) sum += c.edge[e2 * N + s]!;
        this.sinks.push(p[0], p[1], p[2], vc * 2 * K.ke * this.gain * c.rate * sum, soft, c.id);
      }
      c.up.fill(0);
    }
    this.upT = this.ticks;
  }
  /** The undercooling's shortfall at a point: a sink of strength q depletes exp(-r/lam)/r (the bath is stirred beyond lam), as does its image in the floor (z = 0). */
  depletion(p: V3, not = -1): number {   // `not`: a crystal whose sinks are left out (a crystal's own edges are fed by the bath, not starved by its own faces: the field is the neighbours' doing)
    let s = 0; const S = this.sinks, rc2 = (4 * K.lam) ** 2, il = 1 / K.lam;
    for (let i = 0; i < S.length; i += 6) {
      if (S[i + 5] === not) continue;
      const dx = p[0] - S[i]!, dy = p[1] - S[i + 1]!, a2 = S[i + 4]! ** 2, dz = p[2] - S[i + 2]!, ez = p[2] + S[i + 2]!, q = S[i + 3]!, l2 = dx * dx + dy * dy;
      let r2 = l2 + dz * dz + a2; if (r2 < rc2) { const r = Math.sqrt(r2); s += q * Math.exp(-r * il) / r; }
      r2 = l2 + ez * ez + a2; if (r2 < rc2) { const r = Math.sqrt(r2); s += q * Math.exp(-r * il) / r; }
    }
    return s;
  }
  /** Refresh one crystal's edge supply from the field: the bath's, over 1 plus the depletion at each of nine points along each of its twelve edges, joined by straight lines. */
  private edges(c: Crystal) {
    c.rimv = c.rim(); const half = c.half(c.rimv), N = c.N, w = c.W0 + DL * c.rimv; c.live = true;
    for (let e = 0; e < 12; e++) {
      const k = Math.floor(e / 4), smp: number[] = [];
      for (let q = 0; q <= 8; q++) {
        const u: V3 = [0, 0, 0]; u[k] = (q / 4 - 1) * half; u[(k + 1) % 3] = (e & 2 ? -1 : 1) * w; u[(k + 2) % 3] = (e & 1 ? -1 : 1) * w;
        smp.push(K.s0 * (K.fl + (1 - K.fl) / (1 + this.depletion(c.world(u), c.id))) * this.sigma);
      }
      for (let s = 0; s < N; s++) { const x = s / (N - 1) * 8, i0 = Math.min(7, Math.floor(x)); c.edge[e * N + s] = smp[i0]! + (smp[i0 + 1]! - smp[i0]!) * (x - i0); }
    }
  }
  /** A layer stops where it would run into the floor or another crystal: one face of one crystal looked at each tick (a round of all of them takes 144). */
  private scan(c: Crystal, f: number, act: Crystal[]) {
    const half = c.half(c.rimv), N = c.N, near = act.filter((o) => o !== c && Math.hypot(o.c[0] - c.c[0], o.c[1] - c.c[1], o.c[2] - c.c[2]) < 1.8 * (o.half(o.rimv) + half) * 1.7), hs = near.map((o) => o.half(o.rimv)), a = c.a as [V3, V3, V3], k = f >> 1, sg = f & 1 ? -1 : 1;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = f * N * N + j * N + i; if (c.blk[x]) continue;
      if (c.zOf(f, i, j, c.h[x]! + 1, half) < 0) { c.blk[x] = 2; continue; }
      const wn = sg * (c.W0 + DL * (c.h[x]! + 1)), la = ((i + 0.5) / N * 2 - 1) * half, lb = ((j + 0.5) / N * 2 - 1) * half, A = a[k]!, B = a[(k + 1) % 3]!, C = a[(k + 2) % 3]!;
      const px = c.c[0] + wn * A[0] + la * B[0] + lb * C[0], py = c.c[1] + wn * A[1] + la * B[1] + lb * C[1], pz = c.c[2] + wn * A[2] + la * B[2] + lb * C[2];
      for (let q = 0; q < near.length; q++) if (near[q]!.has(px, py, pz, hs[q]!)) { c.blk[x] = 1; break; }
    }
  }
  /** The melt level has fallen past some of a crystal's cells: they meet the air, and how sheltered each is (for its cooling) is known then. */
  private expose(c: Crystal) {
    const half = c.half(c.rimv), N = c.N;
    if (c.c[2] + half * c.E * 1.1 < this.level) return;
    for (let f = 0; f < 6; f++) {
      let rimMean = 0; for (let i = 0; i < N; i++) rimMean += c.h[f * N * N + i]!; rimMean /= N;
      const nrm = c.r[f >> 1]!, side = f & 1 ? -1 : 1;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = f * N * N + j * N + i; if (c.air[x]) continue;
        if (c.zOf(f, i, j, c.h[x]!, half) < this.level) continue;
        if (!c.nox) c.oxPh = this.ph; c.air[x] = this.ph; c.h2[x] = c.h[x]!; c.f2[x] = c.f[x]!; c.cs2[x] = c.cs[x]!; c.oxl[c.nox++] = x; const m = (N - 1) / 2, rad = 1 - Math.max(Math.abs(i - m), Math.abs(j - m)) / m;   // how sheltered: deep in the hopper, and (smoothly) toward the middle of the face; the draught takes the side it blows on
        let edge = 0; for (let d = 1; d <= 2; d++) if (i >= d && j >= d && i < N - d && j < N - d && (c.h[x - d]! !== c.h[x]! || c.h[x + d]! !== c.h[x]! || c.h[x - d * N]! !== c.h[x]! || c.h[x + d * N]! !== c.h[x]!)) { edge = 1.1 - 0.5 * d; break; }   // a tread's edge is a thin plate and cools fast
        c.shelter[x] = Math.min(1, Math.max(-0.8, 0.3 * (rimMean - c.h[x]!) / 12 + 0.7 * rad - 0.5 * Math.max(0, dot(nrm, this.wind) * side) - 0.5 * edge));
      }
    }
  }
  /** A child starts on the surface its parent really has by then: from the parent's centre out along the child's direction to where the parent's solid ends, then half the child's width back in. */
  private place(c: Crystal) {
    const p = c.parent!; c.placed = true; if (!p.live) return;
    const half = p.half(p.rimv), d = c.dir; let t = 0;
    while (t < 12 && p.has(p.c[0] + t * d[0], p.c[1] + t * d[1], p.c[2] + t * d[2], half)) t += 0.04;
    t = Math.max(0, t - 0.5 * c.W0); c.c = [p.c[0] + t * d[0], p.c[1] + t * d[1], Math.max(p.c[2] + t * d[2], 0.9 * c.W0 * c.E + 0.02)];
  }
  step(m = 1) {
    const g = this.gain, s = this.sigma;
    for (let t = 0; t < m && this.ph < PG + PD; t++) {
      const T = ++this.ticks; this.ph += g; const act = this.active(), pour = this.ph > PG;
      for (const c of act) if (c.parent && !c.placed) this.place(c);
      if (T % 48 === 1) this.gather(act);
      if (pour) this.level = this.zTop * (1 - Math.min(1, (this.ph - PG) / (PD * 0.4))) - 0.1;
      for (const c of act) {   // each crystal's slow chores on a tick of its own
        if (!c.live || (T + c.id) % 48 === 0) this.edges(c);
        if (pour && (T + c.id) % 6 === 0) this.expose(c);
        if (pour && c.nox && (T + c.id) % 4 === 0) c.oxidise(this.ph, this.kox, this.draught);
        c.tick(g, s);
      }
      const slot = T % 144, sc = this.cr[Math.floor(slot / 6)]; if (sc?.live) this.scan(sc, slot % 6, act);
    }
  }
  /** Fill the atlas the chip reads: for each crystal a shelf of its six faces, a cell being (height with the layer in progress, smoothed over the neighbouring cells so a step front that
   *  runs across the grid is a line and not a staircase of cells; oxide nm; solute; unused). */
  pack(buf: Float32Array) {
    this.active().forEach((c) => {
      const n = c.N, [sx, sy] = this.slots[c.id]!, p = SC.p, q = SC.q;
      for (let f = 0; f < 6; f++) {
        for (let x = 0; x < n * n; x++) p[x] = c.h[f * n * n + x]! + c.f[f * n * n + x]!;
        for (let pass = 0; pass < SMOOTH; pass++) {   // [1 2 1] along rows then along columns; only the fraction within a layer is taken from it, so a layer is never drawn lower than the model has it
          for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = j * n + i; q[x] = (p[x - (i ? 1 : 0)]! + 2 * p[x]! + p[x + (i < n - 1 ? 1 : 0)]!) / 4; }
          for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = j * n + i; p[x] = (q[x - (j ? n : 0)]! + 2 * q[x]! + q[x + (j < n - 1 ? n : 0)]!) / 4; }
        }
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = f * n * n + j * n + i, o = ((sy + Math.floor(f / 3) * n + j) * AW + sx + (f % 3) * n + i) * 4; const hb = c.h[x]!; buf[o] = hb + Math.min(0.999, Math.max(0, p[j * n + i]! - hb)); buf[o + 1] = c.air[x] ? Cluster.thick(c.ox[x]!) : 0; buf[o + 2] = c.cs[x]!; }
      }
    });
  }
  /** What the shader needs about the whole specimen: for each crystal its centre, widths, reciprocal axes and place in the atlas (into cr); where to look, and how big it is. */
  frame(cr: Float32Array) {
    const act = this.active(); let wsum = 0, cx = 0, cy = 0, cz = 0, ex = 1;
    act.forEach((c) => { const wd = c.W0 + DL * c.rim(); wsum += wd * wd; cx += c.c[0] * wd * wd; cy += c.c[1] * wd * wd; cz += c.c[2] * wd * wd; });
    cx /= wsum; cy /= wsum; cz /= wsum;
    act.forEach((c, ci) => {
      const half = c.half(c.rim()), o = ci * 20, hm = [0, 0, 0], [sx, sy] = this.slots[c.id]!;
      for (let f = 0; f < 6; f++) { let m = 0; const n2 = c.N * c.N; for (let x = f * n2; x < (f + 1) * n2; x++) if (c.h[x]! > m) m = c.h[x]!; hm[f >> 1] = Math.max(hm[f >> 1]!, m); }
      cr.set([c.c[0], c.c[1], c.c[2], c.W0, half, c.W0 + DL * (hm[0]! + 1), c.W0 + DL * (hm[1]! + 1), c.W0 + DL * (hm[2]! + 1), ...c.r[0]!, c.N, ...c.r[1]!, sx, ...c.r[2]!, sy], o);
      ex = Math.max(ex, Math.hypot(c.c[0] - cx, c.c[1] - cy, c.c[2] - cz) + Math.max(cr[o + 5]!, cr[o + 6]!, cr[o + 7]!) * 1.45);
    });
    return { inc: act.length, tgt: [cx, cy, cz * 0.8] as V3, ex };
  }
  /** Oxide thickness in nm of a cell: the parabolic law's root, with a nanometre or two of native film. */
  static thick(ox: number) { return 2 + Math.sqrt(ox); }
}
