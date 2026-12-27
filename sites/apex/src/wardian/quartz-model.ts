// Quartz, the growth model (the picture is quartz.ts). A crystal is the intersection of half-spaces n . x <= d of every candidate face (the kinetic Wulff construction:
// each face moves out at its own speed, a fast one grows itself out of existence). What is new here is that every specimen has a history, and the history is stored:
//  * each face has its own speed: a spiral-growth term from the screw dislocations that happen to reach it (some faces have none) beside the layer-nucleation term
//    v = A exp(-B (1/sigma - 1)); a face with a dislocation is quick and so small; the seed pebble is not a regular one. Unequal prism faces, an apex off the axis, one big and two small r faces follow.
//  * the bath drifts (Fe and Al in it step at events and wander between), and runs richer early (the nucleation overshoot) and is used up as the crystal grows.
//  * every face takes up impurity at its own rate (Fe mostly in r, some in z, hardly in m; Al the other way) and the amount laid down is written, per face and per distance from the
//    centre, into a table: a point x of the crystal was laid down by the face for which the moment of arrival, tau_i(n_i . x), is the latest. So the table is the volume, and sector zoning,
//    growth bands and phantoms are the same lookup: nothing is stored per voxel.
//  * events (a surge of supersaturation, a pause in which dust settles on faces that look up, a crack that heals) are stamped into the table and the crack into a list.
// What is put on top afterwards, by the shader, is dose and heat: the colour is absorption by centres made from what was laid down (quartz-colour.ts).
import { type V, R, dir, localUV } from "./quartz-geom.ts";

export type Kind = "m" | "r" | "z" | "c" | "h" | "t" | "s" | "x" | "b";   // s and x: the small trapezohedral faces; b: a break
export interface Plane { n: V; kind: Kind; A: number; B: number; spiral: number; hill?: [number, number] }   // hill: where the dislocation comes out on the face (a growth hillock), in the face's own coordinates
export const ALPHA = 38.22;   // the angle between r (or z) and the prism face m, 38 degrees 13 minutes (Dana; Wikipedia's Quartz article gives the rhombohedral faces at this angle to the prism)
export const NBIN = 256, HMAX = 14;   // the table: NBIN distances from the centre, up to HMAX, for every face
export const NROW = 48;
export const NPLANE = 39;   // candidate faces, and room for two breaks
export const FE: Record<Kind, number> = { m: 0.04, r: 1, z: 0.4, c: 0.12, h: 0.3, t: 0.05, s: 0.5, x: 0.4, b: 0 };   // ours, from the reports that amethyst colour sits in the r sectors, less in z and hardly in m (Hebert, Caltech thesis; GIA on Boudi)
export const AL: Record<Kind, number> = { m: 1, r: 0.7, z: 0.5, c: 0.4, h: 0.6, t: 0.9, s: 0.6, x: 0.6, b: 0 };    // ours: Al-Li uptake differs between r and z (Jourdan 2009); the rest is a guess

/** The normal of the face (h k l) of quartz (a = 4.913, c = 5.405 angstrom; Wikipedia's Quartz article), azimuth turned so that m is at 0 degrees, as everywhere here. The 4-index form is (h k -h-k l). */
export function hkl(h: number, k: number, l: number, hand = 1): V {
  const a = 4.913, c = 5.405, s3 = Math.sqrt(3), g: V = [h / a, (h / s3 + (2 * k) / s3) / a, l / c], az = Math.atan2(g[1], g[0]) - Math.PI / 6, rho = Math.hypot(g[0], g[1]), n = Math.hypot(rho, g[2]);
  return [(rho / n) * Math.cos(az), (hand * (rho / n)) * Math.sin(az), g[2] / n];
}
/** A seeded random stream (mulberry32). */
export function rng(seed: number) { let a = seed >>> 0; const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; const g = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(6.2831853 * r()); return { r, g }; }

export function candidates(rnd: { r(): number; g(): number }): Plane[] {
  const f: Plane[] = [], sp = () => (rnd.r() < 0.45 ? 0 : Math.exp(0.7 * rnd.g()));   // a dislocation reaches this face or not
  const hand = rnd.r() < 0.5 ? 1 : -1;   // quartz is left- or right-handed: the small s and x faces lean one way or the other
  for (let k = 0; k < 6; k++) f.push({ n: dir(60 * k, 0), kind: "m", A: 1, B: 3, spiral: sp() });
  const ratio = Math.exp(0.12 * rnd.g());   // how much quicker z is than r on this specimen
  for (let k = 0; k < 3; k++) { f.push({ n: dir(120 * k, ALPHA), kind: "r", A: 3.1, B: 0.7, spiral: sp() }); f.push({ n: dir(120 * k + 60, ALPHA), kind: "z", A: 3.5 * ratio, B: 0.7, spiral: sp() }); }
  f.push({ n: [0, 0, 1], kind: "c", A: 6, B: 0.3, spiral: 0 });
  for (const [az, el, A] of [[30, 20, 5.0], [30, 62, 5.6]] as const) for (let k = 0; k < 6; k++) f.push({ n: dir(60 * k + az, el), kind: "h", A, B: 0.2, spiral: 0 });
  // s {11-21} and x {51-61}: three of each at the top (the cyclic ones), their speed near r's. s survives on about one specimen in five; x almost never (1 in 100): reported in STUDY.md
  const ss = 0.8 + 0.4 * rnd.r(), xs = 0.8 + 0.4 * rnd.r();
  for (let k = 0; k < 3; k++) {
    for (const [h, kk, l, A, kind] of [[1, 1, 1, 3.45 * ss, "s"], [5, 1, 1, 3.4 * xs, "x"]] as const) { const n = hkl(h, kk, l, hand), az = (Math.atan2(n[1], n[0]) * 180) / Math.PI + 120 * k; f.push({ n: dir(az, (Math.asin(n[2]) * 180) / Math.PI), kind, A, B: 0.7, spiral: 0 }); }
  }
  // steep faces a few degrees off the prism: how quickly they grow against m sets whether the crystal tapers (the 'Tessin' habit) and how
  const tilt = 2 + 5 * rnd.r(), slow = rnd.r() < 0.3 ? 0.7 + 0.25 * rnd.r() : 1.25 + 0.3 * rnd.r();
  for (let k = 0; k < 6; k++) f.push({ n: dir(60 * k, tilt), kind: "t", A: slow * (0.9 + 0.2 * rnd.r()), B: 3, spiral: 0 });
  for (const q of f) if (q.spiral > 0) q.hill = [(rnd.r() - 0.5) * 3, (rnd.r() - 0.5) * 3];
  return f;
}

type Ev = { at: number; kind: "surge" | "pause" | "crack" | "bath"; a: number };
export interface Crack { n: V; c: number; p: V; R: number; tau: number; w: number; s: number; open: boolean; t0: number }   // a penny-shaped crack: plane n.x = c, centre p, radius R; healed (drops, w thick) or open (a gap of t0 nm at its middle, which makes rainbows)

export class QuartzSim {
  seed: number; rnd: ReturnType<typeof rng>; p: Plane[]; d: number[]; ticks = 0; lever = 0.5; ell = 0.12; r0 = 0.5; dt = 0.002;
  next: number[]; rate: number[];   // when each face next starts a layer; the speed a face is running at
  // the history
  osc: number[] = []; fe: number; al: number; dose: number; heat: number; gdir: V; gamt: number; s0: number; tau0: number;   // what the specimen will be given: iron and aluminium in the bath, the dose after, the heat after
  events: Ev[]; ne = 0; surgeEnd = 0; surgeG = 1; cracks: Crack[] = []; tw: number; done = false; brk: number[] = [];
  tab = new Float32Array(NROW * NBIN * 4); tab2 = new Float32Array(NROW * NBIN * 4);   // (tau, Fe, Al, inclusions) and (dust, 0, 0, 0)
  lo: number[];   // the bin each face has filled up to
  tilt = new Float32Array(6 * 1024);   // ridges on the prism faces: tilt of the surface at height z (1024 over ZMAX), where a termination face's layer started
  eyes = new Array<boolean>(0);   // faces that have ever had an area (the shader reads only these)
  ever: boolean[];
  constructor(seed = 1) {
    this.seed = seed >>> 0; const rd = this.rnd = rng(seed * 2654435761 >>> 0 || 1); const { r, g } = rd;
    this.p = candidates(rd); const n = this.p.length;
    this.d = this.p.map(() => this.r0 * Math.exp(0.1 * g()));   // the seed is not a regular pebble
    this.fe = Math.exp(-2.8 + 1.3 * g()); this.al = Math.exp(-1.9 + 1.1 * g()); this.dose = Math.exp(-0.25 + 0.9 * g());
    this.heat = r() < 0.78 ? 0 : 400 + 200 * r();
    const gv = dir(360 * r(), 90 * (r() - 0.3)); this.gdir = gv; this.gamt = 0.5 * r();
    this.osc = [0.15 + 0.35 * r(), 3 + 6 * r(), 6.283 * r()]; this.s0 = r() < 0.5 ? 0 : 0.2 + 0.8 * r(); this.tau0 = 0.05 + 0.2 * r();   // the overshoot at nucleation, and how long it takes to relax
    this.events = []; let at = 0.9 + 0.2 * r();
    for (let k = 0, m = 2 + Math.floor(r() * 5); k < m; k++) { at += 0.12 + 0.35 * r(); const u = r(); this.events.push({ at, kind: u < 0.3 ? "surge" : u < 0.55 ? "pause" : u < 0.8 ? "crack" : "bath", a: r() }); }
    this.tw = 1;
    this.rate = this.p.map((_, i) => this.speed(i)); this.next = this.p.map((_, i) => r() * this.ell / this.rate[i]!);
    this.lo = this.p.map(() => 0); this.ever = this.p.map(() => false);
    for (let i = 0; i < n; i++) {   // the pebble: grown from a point, so its sectors run out from the centre (arrival is earlier nearer the middle)
      const d0 = this.d[i]!, k1 = Math.ceil((d0 / HMAX) * NBIN);
      for (let k = 0; k <= k1; k++) { this.fill(i, (k * HMAX) / NBIN, (k * HMAX) / NBIN, -0.3 * (1 - (k * HMAX) / NBIN / d0)); }
      this.lo[i] = k1;
    }
  }
  get spiralOn() { return 0.15; }
  sigma(t = this.ticks * this.dt) { return (0.6 + 0.9 * this.lever) * (1 + this.s0 * Math.exp(-t / this.tau0)) * (t < this.surgeEnd ? this.surgeG : 1); }
  setLever(v: number) { this.lever = Math.max(0, Math.min(1, v)); for (let i = 0; i < this.p.length; i++) this.rate[i] = this.p[i]!.kind === "b" ? 0 : this.speed(i); }
  speed(i: number) { const q = this.p[i]!, s = this.sigma(); return q.A * (Math.exp(-q.B * (1 / s - 1)) + q.spiral * this.spiralOn * s * s); }
  /** The mean prism face distance: the clock the events are keyed on (they happen at a size, not at a time, so a quick device and a slow one see the same crystal). */
  size() { let s = 0; for (let i = 0; i < 6; i++) s += this.d[i]!; return s / 6; }
  /** Write what face i lays down from distance a to b at time t into the table. */
  fill(i: number, a: number, b: number, t: number) {
    const q = this.p[i]!, s = this.sigma(Math.max(0, t)), u = this.rate[i]! / q.A, b0 = Math.floor((a / HMAX) * NBIN), b1 = Math.min(NBIN - 1, Math.ceil((b / HMAX) * NBIN));
    const F = 0.9 * Math.min(1, (this.size() / 3.2) ** 3), enrich = (1 - F) ** -0.7, enrichAl = (1 - F) ** -0.2, wave = Math.exp(this.osc[0]! * Math.sin(this.osc[1]! * Math.max(0, t) + this.osc[2]!)), sat = (x: number) => 1.6 * (1 - Math.exp(-x / 1.6)), fe = sat(this.fe * enrich * wave * FE[q.kind] * Math.sqrt(u)), al = sat(this.al * enrichAl * wave * AL[q.kind] * Math.sqrt(u));   // iron stays out of quartz, so what is left of the fluid is richer as the crystal takes up the rest: later layers are darker   // the bath pulses, so the layers are banded   // the lattice takes up only so much
    const inc = Math.min(1, 0.35 * Math.max(0, s / 1.25 - 1) ** 1.5 + (q.kind === "c" || q.kind === "h" ? 0.05 : 0));   // fluid is taken up where growth is quick (step bunching), so the overshoot at the start and the surges cloud the layers they lay
    for (let k = Math.max(0, b0); k <= b1; k++) { const o = (i * NBIN + k) * 4; this.tab[o] = t; this.tab[o + 1] = fe; this.tab[o + 2] = al; this.tab[o + 3] = inc; }
    this.lo[i] = b1;
  }
  step(m = 1) {
    for (let t = 0; t < m; t++) {
      this.ticks++; const now = this.ticks * this.dt, rn = this.rnd.r;
      for (let i = 0; i < this.p.length; i++) if (this.p[i]!.kind !== "b" && now >= this.next[i]!) {
        const a = this.d[i]!; this.d[i]! += this.ell; this.next[i]! = now + ((0.6 + 0.8 * rn()) * this.ell) / this.rate[i]!;
        this.fill(i, a, this.d[i]!, now);
        if (this.p[i]!.kind === "r" || this.p[i]!.kind === "z") this.ridge(i, now);
      }
      if (this.ticks % 20 === 0) { for (let i = 0; i < this.p.length; i++) if (this.p[i]!.kind !== "b") this.rate[i] = this.speed(i); this.fe *= Math.exp(0.03 * this.rnd.g()); this.al *= Math.exp(0.03 * this.rnd.g()); }   // the bath wanders
      const ev = this.events[this.ne];
      if (ev && this.size() >= ev.at) { this.ne++; this.happen(ev, now); }
      if (this.surgeEnd && now >= this.surgeEnd) { this.surgeEnd = 0; this.setLever(this.lever); }
    }
  }
  happen(ev: Ev, now: number) {
    const g = this.rnd.g;
    if (ev.kind === "surge") { this.surgeG = 1.5 + 1.2 * ev.a; this.surgeEnd = now + 0.15 + 0.3 * ev.a; this.setLever(this.lever); }
    else if (ev.kind === "pause") {   // dust settles on the faces that look up; it is laid on the surface as it was, and buried
      for (let i = 0; i < this.p.length; i++) { const q = this.p[i]!; if (q.n[2] < 0.12) continue; const d = this.d[i]!, b1 = Math.min(NBIN - 1, Math.floor((d / HMAX) * NBIN)); for (let k = Math.max(0, b1 - 2); k <= b1; k++) this.tab2[(i * NBIN + k) * 4] = (0.5 + 0.5 * ev.a) * q.n[2] * (k === b1 ? 1 : 0.6); }
      this.fe *= Math.exp(0.5 * g()); this.al *= Math.exp(0.5 * g());   // and the fluid that comes after is not the same fluid
    } else if (ev.kind === "bath") { this.fe *= Math.exp(1.0 * g()); this.al *= Math.exp(0.8 * g()); }
    else if (this.cracks.length < 3) {   // a crack through what is there, healed over by what follows: a sheet of drops along it, seen only in the older part
      const w = this.size(), n = dir(360 * this.rnd.r(), ev.a < 0.5 ? 90 * this.rnd.r() : 80 + 10 * this.rnd.r()), p: V = [(this.rnd.r() - 0.5) * w, (this.rnd.r() - 0.5) * w, (0.1 + 0.7 * this.rnd.r()) * w];
      this.cracks.push({ n, c: dot(n, p), p, R: (0.5 + this.rnd.r()) * w, tau: now, w: 0.05 + 0.04 * this.rnd.r(), s: 0.5 + 0.5 * this.rnd.r(), open: false, t0: 0 });
    }
  }
  /** When growth is over: a crystal that was heated has cracked from the shock (an open gap, rainbows), and one in three that was not has too. `top` is the crystal's height. */
  finish(top: number) {
    if (this.done) return; this.done = true; const { r } = this.rnd, w = this.size(), k = this.heat > 0 ? 1 + Math.floor(3 * r()) : r() < 0.35 ? 1 : 0;
    if (r() < 0.5) {   // and one in two has lost a corner or part of its point to a knock: a fresh surface, rough and rippled round where it was struck
      const poly = polygons(this.p, this.d), vs: V[] = []; for (const q of poly) for (const v of q) if (v[2] > 0.3 * top) vs.push(v);
      for (let b = 0; b < 1 + (r() < 0.3 ? 1 : 0) && vs.length; b++) {
        const v = vs[Math.floor(r() * vs.length)]!, n0: V = [v[0] + (r() - 0.5) * 0.5 * w, v[1] + (r() - 0.5) * 0.5 * w, v[2] - 0.35 * top + (r() - 0.5) * 0.3 * w], nl = Math.hypot(...n0), n = n0.map((x) => x / nl) as V, depth = (0.015 + 0.06 * r()) * w;
        this.p.push({ n, kind: "b", A: 0, B: 0, spiral: 0, hill: localUV(n, v) }); this.d.push(dot(n, v) - depth); this.rate.push(0); this.next.push(1e9); this.lo.push(0); this.ever.push(false); this.brk.push(this.p.length - 1); { const o = (this.p.length - 1) * NBIN * 4; for (let k = 0; k < NBIN; k++) this.tab[o + k * 4] = -1; }   // a break lays nothing down: arrival before the pebble's, so no layer takes its colour from it (the rest of its row stays zero)   // a break lays nothing down: arrival long ago, so no layer ever takes its colour from it
      }
    }
    for (let i = 0; i < k && this.cracks.length < 4; i++) { const n = dir(360 * r(), 90 * r()), p: V = [(r() - 0.5) * w, (r() - 0.5) * w, (0.15 + 0.7 * r()) * top]; this.cracks.push({ n, c: dot(n, p), p, R: (0.4 + 0.8 * r()) * w, tau: 1e9, w: 0.05, s: 1, open: true, t0: 250 + 500 * r() }); }
  }
  /** Ridges across the prism face beside a termination face: where the edge sat when that face started a layer. */
  ridge(i: number, now: number) {
    const q = this.p[i]!, m = this.p.findIndex((x) => x.kind === "m" && Math.abs(x.n[0] * q.n[1] - x.n[1] * q.n[0]) < 1e-6 && x.n[0] * q.n[0] + x.n[1] * q.n[1] > 0); if (m < 0) return;   // the prism face under this termination face: same azimuth
    const z = (this.d[i]! - this.d[m]! * Math.cos(R(ALPHA))) / Math.sin(R(ALPHA)); if (z <= 0 || z >= ZMAX) return;
    if (this.rnd.r() < 0.5) return;   // not every layer leaves a ridge: they come in bunches
    const k = Math.floor((z / ZMAX) * 1024 + 3 * (this.rnd.r() - 0.5)), amp = 0.03 * (1 + 2.5 * Math.max(0, this.sigma(now) / 1.25 - 1)) * (0.2 + 1.6 * this.rnd.r() ** 2);
    for (let j = -2; j <= 2; j++) if (k + j >= 0 && k + j < 1024) this.tilt[m * 1024 + k + j]! += amp * [0.4, 0.8, 1, 0.8, 0.4][j + 2]!;   // a riser a few pixels wide
  }
  /** The faces that have an area now (above a thousandth of a prism face's square), the highest point and widest. Also marks `ever`. */
  body(polys = polygons) {
    const poly = polys(this.p, this.d), area = poly.map(areaOf); let top = 0, wide = 0; for (const q of poly) for (const v of q) { top = Math.max(top, v[2]); wide = Math.max(wide, Math.hypot(v[0], v[1])); }
    const alive = this.p.map((_, i) => area[i]! > 1e-3 * this.d[0]! ** 2); alive.forEach((a, i) => { if (a) this.ever[i] = true; });
    return { area, top, wide, alive };
  }
}
export const ZMAX = 14;

/** The shader's lookup on the processor: which face laid down the point x (the one whose arrival is latest) and what that layer holds. For the tests and the STUDY's numbers. */
export function layerAt(s: QuartzSim, x: V) {
  let bt = -Infinity, bi = -1, bk = 0;
  for (let i = 0; i < s.p.length; i++) {
    if (!s.ever[i]) continue;
    const h = dot(s.p[i]!.n, x), f = (h / HMAX) * NBIN - 0.5, k = Math.max(0, Math.min(NBIN - 1, Math.round(f))), t = s.tab[(i * NBIN + k) * 4]!;
    if (t > bt) { bt = t; bi = i; bk = k; }
  }
  const o = (bi * NBIN + bk) * 4;
  return { face: bi, kind: s.p[bi]!.kind, tau: bt, fe: s.tab[o + 1]!, al: s.tab[o + 2]!, inc: s.tab[o + 3]!, dust: s.tab2[o]! };
}

export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** The convex body (all faces plus the floor z >= 0) as a polygon for each face, clipped by all the others. */
export function polygons(p: Plane[], d: number[]): V[][] {
  const out: V[][] = [];
  for (let i = 0; i < p.length; i++) {
    const n = p[i]!.n, u: V = Math.abs(n[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
    const a0 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]] as V, al = Math.hypot(...a0), a = a0.map((x) => x / al) as V;
    const b: V = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]], c = d[i]!, B = 1e3;
    let poly: V[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [n[0] * c + B * (s! * a[0] + t! * b[0]), n[1] * c + B * (s! * a[1] + t! * b[1]), n[2] * c + B * (s! * a[2] + t! * b[2])] as V);
    const clip = (m: V, e: number) => {
      const r: V[] = [];
      for (let k = 0; k < poly.length; k++) {
        const P = poly[k]!, Q = poly[(k + 1) % poly.length]!, sp = dot(m, P) - e, sq = dot(m, Q) - e;
        if (sp <= 0) r.push(P);
        if ((sp < 0 && sq > 0) || (sp > 0 && sq < 0)) { const t = sp / (sp - sq); r.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1]), P[2] + t * (Q[2] - P[2])]); }
      }
      poly = r;
    };
    for (let j = 0; j < p.length && poly.length; j++) if (j !== i) clip(p[j]!.n, d[j]!);
    if (poly.length) clip([0, 0, -1], 0);
    out.push(poly);
  }
  return out;
}
export const areaOf = (poly: V[]) => { let s: V = [0, 0, 0]; for (let k = 1; k + 1 < poly.length; k++) { const a = poly[0]!, b = poly[k]!, c = poly[k + 1]!, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; s = [s[0] + u[1]! * v[2]! - u[2]! * v[1]!, s[1] + u[2]! * v[0]! - u[0]! * v[2]!, s[2] + u[0]! * v[1]! - u[1]! * v[0]!]; } return Math.hypot(...s) / 2; };
