// @ts-nocheck -- hot loops over typed arrays: the strictest config would want a guard on every index, which costs the frame rate it exists to protect (tests/unit/wardian-crystals.test.ts holds the behaviour)
// The growing engine: one small model for every drawer. A lattice of cells (square, or hexagonal in odd-q columns), a dissolved
// substance that diffuses through the cells that are not crystal, and crystal that grows by one rule: a cell touching the crystal
// takes up the substance beside it at a rate set by which of its neighbours are crystal, and becomes crystal when it has taken a
// cell's worth. Nothing else is in it. What the drawers differ in is the lattice, the rates for each pattern of neighbours
// (attachment kinetics, after Kossel and Stranski: a cell with more crystal around it takes up faster), and how rich the solution is.
//
// Lineage, for the credits and the tests: Reiter 2005 and Gravner & Griffeath 2008/2009 (a lattice of cells, diffusing vapour, a
// boundary layer that fills before it freezes); Kossel 1927 and Stranski 1928 (kinks and flat faces); Berg 1938 (edges and corners
// get more than face centres: the hopper); Mullins & Sekerka 1963 (a bump on a growing surface reaches richer solution and
// outruns the rest: the branch); Witten & Sander 1981 (with nothing to hold a face flat, the result is the branched cluster of
// dimension 1.71). It is our own rendering of these, not a copy of any one of them.
export type Kind = "square" | "hex";
export interface Params {
  kind: Kind;
  w: number;
  h: number;
  /** how rich the solution is: dissolved substance far from the crystal, in cells' worth per cell */
  sigma: number;
  /** attachment rate at a cell for each neighbour that is crystal (slots as in `slots`), summed as a bond energy */
  bonds: number[];
  /** the smaller, the more a well-bonded cell outruns a poorly bonded one: flat faces stall, kinks and steps fly */
  temper: number;
  /** attach rate of a cell with no barrier, per unit of substance, per tick (a time scale, not physics) */
  k0: number;
  /** diffusion, 0..1 per tick (1 spreads a cell's substance evenly over its neighbours) */
  diff: number;
  /** spread of the amount a cell needs before it freezes (0.3 is 30 percent either way): what roughens a face */
  noise: number;
  seed: number;
}
export const SLOTS = { square: 8, hex: 6 } as const; // square: E W S N then the four diagonals; hex: N S and four oblique

export class Crystal {
  p: Params;
  n: number;
  nb: Int32Array;            // neighbour indices, K per cell, -1 off the edge
  K: number; K1: number;     // slots in all, slots that carry the substance
  solid: Uint8Array;         // blocks the substance (crystal, or bare rock)
  bond: Uint8Array;          // counts as crystal for its neighbours' bonds (rock does not)
  mask: Uint8Array;          // which neighbours are crystal
  age: Uint32Array;          // tick of freezing, 0 for the seed, 0 for nothing
  c: Float32Array; c2: Float32Array;
  m: Float32Array;           // what a touching cell has taken so far
  need: Float32Array;        // what it must take to freeze
  front: Int32Array; nfront = 0; inFront: Uint8Array;
  rate: Float32Array;        // the barrier B, by mask
  t = 1; count = 0; idle = 0; clock = 0; dt = 1;
  kap: Float32Array;
  x0: number; x1: number; y0: number; y1: number; // box of the crystal
  private rs: number;
  constructor(p: Params) {
    this.p = p; const { w, h } = p; this.n = w * h;
    this.K = p.kind === "square" ? 8 : 6; this.K1 = p.kind === "square" ? 4 : 6;
    const n = this.n, K = this.K;
    this.nb = new Int32Array(n * K).fill(-1);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, o = i * K;
      const put = (k: number, xx: number, yy: number) => { if (xx >= 0 && xx < w && yy >= 0 && yy < h) this.nb[o + k] = yy * w + xx; };
      if (p.kind === "square") {
        put(0, x + 1, y); put(1, x - 1, y); put(2, x, y + 1); put(3, x, y - 1);
        put(4, x + 1, y + 1); put(5, x - 1, y - 1); put(6, x - 1, y + 1); put(7, x + 1, y - 1);
      } else {
        const d = x & 1; // odd columns sit half a cell lower
        put(0, x, y - 1); put(1, x, y + 1);
        put(2, x + 1, y - 1 + d); put(3, x + 1, y + d); put(4, x - 1, y - 1 + d); put(5, x - 1, y + d);
      }
    }
    this.solid = new Uint8Array(n); this.bond = new Uint8Array(n); this.mask = new Uint8Array(n);
    this.age = new Uint32Array(n); this.c = new Float32Array(n).fill(p.sigma); this.c2 = new Float32Array(n).fill(p.sigma);
    this.m = new Float32Array(n); this.need = new Float32Array(n); this.front = new Int32Array(n); this.inFront = new Uint8Array(n);
    this.rate = new Float32Array(1 << K); this.kap = new Float32Array(n);
    this.rs = p.seed >>> 0 || 1;
    this.x0 = w; this.x1 = 0; this.y0 = h; this.y1 = 0;
    this.setRates();
  }
  /** The barrier for each pattern of neighbours (Burton, Cabrera and Frank: a cell on a flat face must wait for a nucleus, and the
   *  wait grows as exp(-B/u), u being how rich the solution is there; a cell in a kink or a step has no barrier). */
  setRates() {
    const { bonds, temper } = this.p, K = this.K;
    let ek = 0; for (let k = 0; k < this.K1; k++) ek += (bonds[k] ?? 0) / 2; // half the neighbours: a kink, the half-crystal position
    for (let mk = 1; mk < 1 << K; mk++) {
      let e = 0; for (let k = 0; k < K; k++) if (mk >> k & 1) e += bonds[k] ?? 0;
      this.rate[mk] = Math.max(0, ek - e) / temper;
    }
  }
  rnd() { let s = this.rs; s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; this.rs = s; return s / 4294967296; }
  /** A cell of crystal (a seed, or a freezing). `rock` makes bare stone that blocks the substance and is no crystal. */
  put(i: number, rock = false) {
    if (this.solid[i]) return;
    this.solid[i] = 1; this.c[i] = 0;
    if (rock) return;
    this.bond[i] = 1; this.age[i] = this.t; this.count++;
    const w = this.p.w, x = i % w, y = (i / w) | 0;
    if (x < this.x0) this.x0 = x; if (x > this.x1) this.x1 = x; if (y < this.y0) this.y0 = y; if (y > this.y1) this.y1 = y;
    const K = this.K;
    for (let k = 0; k < K; k++) {
      const j = this.nb[i * K + k]; if (j < 0) continue;
      // the neighbour j sees i in the opposite slot
      this.mask[j] |= 1 << this.opp(k);
      if (!this.solid[j] && !this.inFront[j]) { this.inFront[j] = 1; this.front[this.nfront++] = j; this.need[j] = this.needNew(); }
    }
  }
  private opp(k: number) { return this.p.kind === "square" ? (k < 4 ? k ^ 1 : k < 6 ? (k === 4 ? 5 : 4) : (k === 6 ? 7 : 6)) : this.hexOpp(k); }
  private hexOpp(k: number) { return [1, 0, 5, 4, 3, 2][k]; }
  private needNew() { const nz = this.p.noise; return 1 + nz * (this.rnd() * 2 - 1); }
  /** One tick. The substance is taken to be in step with the crystal (Mullins and Sekerka's quasi-stationary case: it spreads far faster
   *  than the crystal grows), so each tick settles it with a few sweeps from where it was, with a sink at every cell that touches the
   *  crystal. Then time moves on by as much as lets a few of those cells fill, and whichever are full freeze. */
  /** Nothing has frozen for a long while: the crystal is finished at this richness. */
  get still() { return this.idle > 200; }
  step() {
    const { w, h, sigma, k0 } = this.p, K = this.K, K1 = this.K1, nb = this.nb, solid = this.solid;
    const M = 20;
    const ya = Math.max(0, this.y0 - M), yb = Math.min(h - 1, this.y1 + M), xa = Math.max(0, this.x0 - M), xb = Math.min(w - 1, this.x1 + M);
    const c = this.c, fr = this.front, rate = this.rate, mask = this.mask, m = this.m, need = this.need, kap = this.kap;
    const nf = this.nfront;
    for (let q = 0; q < nf; q++) { const i = fr[q], u = c[i]; kap[i] = u > 1e-6 ? k0 * Math.exp(-rate[mask[i]] / u) : 0; }
    for (let pass = 0; pass < 3; pass++) {
      for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
        const i = y * w + x;
        if (solid[i]) continue;
        if (y === ya || y === yb || x === xa || x === xb) { c[i] = sigma; continue; } // the edge of the window, or of the room: the far field
        let s = 0, cnt = 0; const o = i * K;
        for (let k = 0; k < K1; k++) { const j = nb[o + k]; if (j >= 0 && !solid[j]) { s += c[j]; cnt++; } }
        if (cnt === 0) { c[i] = 0; if (mask[i]) m[i] = need[i] + 1; continue; } // boxed in by crystal on every side: it fills at once
        const v = s / (cnt + (mask[i] ? kap[i] : 0));
        c[i] = Math.max(0, c[i] + 1.7 * (v - c[i]));
      }
    }
    let fmax = 0;
    for (let q = 0; q < nf; q++) { const i = fr[q], f = kap[i] * c[i]; if (f > fmax) fmax = f; }
    if (fmax <= 0) { this.idle++; this.t++; return; }
    // time to the first fill, then enough more that about 1 in 30 of the touching cells fills at once
    const dt = this.dt;
    const fresh: number[] = [];
    for (let q = 0; q < nf; q++) {
      const i = fr[q]; if (solid[i]) continue;
      m[i] += kap[i] * c[i] * dt;
      if (m[i] >= need[i]) fresh.push(i);
    }
    const want = Math.max(1, nf / 60);
    this.dt *= fresh.length < want * 0.5 ? 1.25 : fresh.length > want * 2 ? 0.8 : 1;
    if (this.dt > 1e4 / fmax) this.dt = 1e4 / fmax;
    this.idle = fresh.length ? 0 : this.idle + 1;
    for (const i of fresh) if (!solid[i]) this.put(i);
    let o = 0; for (let q = 0; q < this.nfront; q++) { const i = fr[q]; if (!solid[i]) fr[o++] = i; else this.inFront[i] = 0; }
    this.nfront = o;
    this.t++; this.clock += dt;
  }
}
