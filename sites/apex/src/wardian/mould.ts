// The slime mould's body: Jones's agent model (2010), run on the processor. Thousands of walkers in a round dish; each senses the trail
// at three points ahead (left, centre, right), turns toward the stronger, steps one cell and leaves trail; the trail spreads (a 3 x 3 mean)
// and fades. Oat flakes add to the trail where they lie, and light is a thing the walkers steer away from. A web is what that does.
// Nothing here knows a shape, and nothing here measures a path: tests/unit/wardian-mould.test.ts does that from outside.
//
// Jones's numbers (Artificial Life 16, 2010, and the restatement in Natural Computing 10, 2011; the 2010 text itself was not readable
// here): a 200 x 200 lattice, 15% of its cells as walkers, sensor angle 22.5 degrees and rotation 45 (ramifying), or both 45 (minimising),
// sensor offset 9, step 1, a 3 x 3 mean filter, damping. Ours differ: a round dish of 384 x 384 cells (about 102,000 of them) with 5% of
// them as walkers (tried once at 15% with his 45 and 45: a sheet that shrank to a lump and reached no other flake), his ramifying pair, 22.5 and 45 degrees, offset 9,
// a deposit of 5 and a loss of 10% a step (his deposit and damping are not in the text read, so these are ours, tuned), a flake that adds
// 12 a step to a disc 3 cells wide, and light, which is ours. And one thing more that is Jones's in kind and ours in its timing: he
// raised the sensor angle from 22.5 to 45 by hand when a web had formed, and the web then closed its loops and tightened (the 2011 text, the
// filamentous foraging method, calls the result minimising and Steiner-like; this does not claim to find any best network). Here the angle rises by itself, from 22.5 to 45 over steps 1500 to 3500 since anything last
// changed (a flake put down or moved, the lamp, a start), so that a new flake is foraged for and the web then tightens again.

export const SIDE = 384;
export const DISH = 180;                     // the dish's radius in cells
export const JONES = { sa: Math.PI / 8, tight: Math.PI / 4, ra: Math.PI / 4, so: 9, dep: 5, loss: 0.1, share: 0.05, food: 12, foodR: 3 };
export type Flake = { x: number; y: number };

/** mulberry32: a small seeded generator, so a run is the same run and a different seed is a different mould. */
export function rng(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export class Mould {
  readonly n: number;
  x: Float32Array; y: Float32Array; a: Float32Array;       // where each walker is and which way it faces
  trail = new Float32Array(SIDE * SIDE); private tmp = new Float32Array(SIDE * SIDE);
  private occ = new Uint8Array(SIDE * SIDE);              // one walker to a cell
  readonly wall = new Uint8Array(SIDE * SIDE);            // outside the dish
  lit = new Float32Array(SIDE * SIDE);                    // 0 to 1: how much light a cell has when the lamp is on
  lamp = 0;                                               // 0 to 1: how strongly the lamp burns
  flakes: Flake[] = [];
  p = { ...JONES };
  ticks = 0; calm = 0;                                   // calm: steps since anything last changed; it sets the sensor angle
  private rand: () => number;

  readonly seed: number;
  constructor(seed: number, share = JONES.share) {
    this.seed = seed; this.rand = rng(seed);
    const c = SIDE / 2;
    for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) if (Math.hypot(i - c + 0.5, j - c + 0.5) > DISH) this.wall[j * SIDE + i] = 1;
    this.n = Math.round(share * Math.PI * DISH * DISH);
    this.x = new Float32Array(this.n); this.y = new Float32Array(this.n); this.a = new Float32Array(this.n);
  }

  /** Put the walkers down at random inside a disc round (cx, cy), one to a cell, facing any way. */
  sow(cx: number, cy: number, r: number) {
    this.occ.fill(0);
    for (let k = 0; k < this.n; k++) {
      let px = 0, py = 0, tries = 0;
      do { const t = this.rand() * 6.2832, d = r * Math.sqrt(this.rand()); px = Math.fround(cx + d * Math.cos(t)); py = Math.fround(cy + d * Math.sin(t)); tries++; if (tries % 20 === 0) r += 1; } while (!this.free(px, py));
      this.x[k] = px; this.y[k] = py; this.a[k] = this.rand() * 6.2832; this.occ[(py | 0) * SIDE + (px | 0)] = 1;
    }
  }
  /** A walker at each given place, facing the given way (the tests' set-ups). */
  place(k: number, px: number, py: number, a: number) { px = Math.fround(px); py = Math.fround(py); this.x[k] = px; this.y[k] = py; this.a[k] = a; this.occ[(py | 0) * SIDE + (px | 0)] = 1; }
  private free(px: number, py: number) { const i = (py | 0) * SIDE + (px | 0); return px >= 1 && py >= 1 && px < SIDE - 1 && py < SIDE - 1 && !this.wall[i] && !this.occ[i]; }

  /** Light a disc (a window's patch on the agar): the lamp then has something to burn on. */
  shine(cx: number, cy: number, r: number) {
    for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) { const d = Math.hypot(i - cx, j - cy); this.lit[j * SIDE + i] = d < r - 6 ? 1 : d < r + 6 ? (r + 6 - d) / 12 : 0; }
  }

  /** Something was changed (a flake moved, the lamp): the walkers forage again before they tighten. */
  disturb() { this.calm = 0; }
  /** The sensor angle at this age: Jones's 22.5 degrees while it forages, 45 when it has been left alone long enough, a smooth rise between. */
  senseAngle() { const u = Math.min(1, Math.max(0, (this.calm - 1500) / 2000)); return this.p.sa + (this.p.tight - this.p.sa) * u * u * (3 - 2 * u); }

  step(times = 1) { for (let t = 0; t < times; t++) { this.food(); this.walk(); this.spread(); this.ticks++; this.calm++; } }

  private food() {
    const { trail } = this, f = this.p.food, r = this.p.foodR;
    for (const fl of this.flakes) for (let j = Math.floor(fl.y - r); j <= fl.y + r; j++) for (let i = Math.floor(fl.x - r); i <= fl.x + r; i++) {
      if (i < 0 || j < 0 || i >= SIDE || j >= SIDE || (i - fl.x) ** 2 + (j - fl.y) ** 2 > r * r) continue;
      const k = j * SIDE + i; trail[k] = trail[k]! + f;
    }
  }

  private walk() {
    const { x, y, a, trail, occ, wall, lit, n } = this, { ra, so, dep } = this.p, sa = this.senseAngle(), lamp = this.lamp, rand = this.rand;
    // the light is read as trail below nothing: a walker facing a lit cell sees less there than in the dark
    const read = (px: number, py: number) => { const i = (py + 0.5 | 0) * SIDE + (px + 0.5 | 0); return px < 0 || py < 0 || px >= SIDE || py >= SIDE ? -50 : wall[i] ? -50 : trail[i]! - 60 * lamp * lit[i]!; };
    const start = Math.floor(rand() * n); let s = 1 + Math.floor(rand() * (n - 1)); while (gcd(s, n) !== 1) s++;   // a different order each step: a stride with no factor in common with n visits every walker once
    for (let k = 0, q = start; k < n; k++, q = (q + s) % n) {
      let h = a[q]!;
      const px = x[q]!, py = y[q]!;
      const f = read(px + so * Math.cos(h), py + so * Math.sin(h)), l = read(px + so * Math.cos(h - sa), py + so * Math.sin(h - sa)), r = read(px + so * Math.cos(h + sa), py + so * Math.sin(h + sa));
      if (f > l && f > r) { /* straight on */ } else if (f < l && f < r) h += rand() < 0.5 ? ra : -ra; else if (l < r) h += ra; else if (r < l) h -= ra;
      const nx = Math.fround(px + Math.cos(h)), ny = Math.fround(py + Math.sin(h)), oi = (py | 0) * SIDE + (px | 0), ni = (ny | 0) * SIDE + (nx | 0);
      if (nx < 1 || ny < 1 || nx >= SIDE - 1 || ny >= SIDE - 1 || wall[ni] || (ni !== oi && occ[ni])) { a[q] = rand() * 6.2832; continue; }   // blocked: no step, no trail, a new heading
      occ[oi] = 0; occ[ni] = 1; x[q] = nx; y[q] = ny; a[q] = h;
      trail[ni] = trail[ni]! + dep * (1 - lamp * lit[ni]!);
    }
  }

  /** A 3 x 3 mean (done as two passes of three), a loss of `loss` a step, none outside the dish, and the lamp burning what it lights. */
  private spread() {
    const { trail, tmp, wall, lit } = this, keep = (1 - this.p.loss) / 9, lamp = this.lamp;
    for (let j = 0; j < SIDE; j++) { const o = j * SIDE; for (let i = 1; i < SIDE - 1; i++) tmp[o + i] = trail[o + i - 1]! + trail[o + i]! + trail[o + i + 1]!; }
    for (let j = 1; j < SIDE - 1; j++) { const o = j * SIDE; for (let i = 1; i < SIDE - 1; i++) { const k = o + i; trail[k] = wall[k] ? 0 : (tmp[k - SIDE]! + tmp[k]! + tmp[k + SIDE]!) * keep * (1 - 0.3 * lamp * lit[k]!); } }
  }

  /** 8-bit picture of the trail for the painter: 0 to 255, a soft knee so thick tubes do not all go white. */
  pack(out: Uint8Array) { const t = this.trail; for (let k = 0; k < t.length; k++) out[k] = 255 * (1 - Math.exp(-t[k]! / 12)); }
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** The shortest way from one place to another along cells where the trail is at least `min`, in cells; Infinity if there is none. 8 neighbours. */
export function pathLength(trail: Float32Array, min: number, a: Flake, b: Flake, reach = 6): number {
  const dist = new Float64Array(SIDE * SIDE).fill(Infinity), heap: [number, number][] = [];
  const push = (d: number, k: number) => { heap.push([d, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p]![0] <= heap[i]![0]) break; [heap[p], heap[i]] = [heap[i]!, heap[p]!]; i = p; } };
  const pop = () => { const top = heap[0]!, last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { let m = i; const l = 2 * i + 1, r = l + 1; if (l < heap.length && heap[l]![0] < heap[m]![0]) m = l; if (r < heap.length && heap[r]![0] < heap[m]![0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i]!, heap[m]!]; i = m; } } return top; };
  for (let j = Math.floor(a.y - reach); j <= a.y + reach; j++) for (let i = Math.floor(a.x - reach); i <= a.x + reach; i++) if (trail[j * SIDE + i]! >= min) { dist[j * SIDE + i] = 0; push(0, j * SIDE + i); }
  while (heap.length) {
    const [d, k] = pop(); if (d > dist[k]!) continue;
    const i = k % SIDE, j = (k / SIDE) | 0;
    if ((i - b.x) ** 2 + (j - b.y) ** 2 <= reach * reach) return d;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue; const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= SIDE || nj >= SIDE) continue;
      const nk = nj * SIDE + ni; if (trail[nk]! < min) continue;
      const nd = d + (di && dj ? Math.SQRT2 : 1); if (nd < dist[nk]!) { dist[nk] = nd; push(nd, nk); }
    }
  }
  return Infinity;
}
