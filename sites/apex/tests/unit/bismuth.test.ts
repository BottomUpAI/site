// Bismuth (round three): what comes out of the rules, one cause at a time. Each flaw is switched off by removing its cause and must go with it.
// What would show the model wrong is stated beside each test.
import { beforeAll, describe, expect, test } from "vitest";
import { Cluster, Crystal, K, N, PG } from "../../src/wardian/bismuth-model";
import { reflectance, biNK, oxideN } from "../../src/wardian/bismuth-film";

const grow = (seed: number, to = 1) => { const c = new Cluster(seed); while (c.progress() < to) { c.setLever(c.progress()); c.step(250); } return c; };
const single = (): number => { let s = 1; while (new Cluster(s).cr.length > 1) s++; return s; };
const rimOf = (k: Crystal, f: number) => { const n = k.N; let s = 0; for (let i = 0; i < n; i++) s += k.h[f * n * n + i]!; return s / n; };

describe("the specimens differ and repeat", () => {
  test("the seed makes different individuals: how many crystals, how they stand", () => {
    const a = Array.from({ length: 80 }, (_, i) => new Cluster(i + 1));
    const counts = new Set(a.map((c) => c.cr.length)); expect(counts.size).toBeGreaterThanOrEqual(5);        // shown wrong if every seed gives about the same cluster
    expect(Math.min(...a.map((c) => c.cr.length))).toBe(1); expect(Math.max(...a.map((c) => c.cr.length))).toBeGreaterThanOrEqual(8);
    expect(new Set(a.map((c) => c.cr[0]!.a[1]!.map((v) => v.toFixed(3)).join())).size).toBe(80);   // each stands in its own way
    expect(a.some((c) => c.cr.some((k) => k.twin))).toBe(true);
  });
  test("the same seed is the same specimen (the first crystal's heights, bit for bit)", () => { const a = grow(5, 0.4), b = grow(5, 0.4); expect(Array.from(a.cr[0]!.h)).toEqual(Array.from(b.cr[0]!.h)); });
  test("the cube is skewed: its axes are 87.6 degrees apart, as the pseudocubic cell of bismuth is", () => {
    const [x, y, z] = new Cluster(2).cr[0]!.a as unknown as [number[], number[], number[]], dot = (p: number[], q: number[]) => p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]!;
    for (const [p, q] of [[x, y], [y, z], [z, x]] as const) expect(Math.acos(dot(p, q)) * 180 / Math.PI).toBeCloseTo(87.6, 1);
  });
});

describe("the bath is a field, and a crystal is in it", () => {
  let one: Cluster, flat: Cluster;
  beforeAll(() => { const s = single(); one = grow(s, 0.7); const keep = K.alpha; K.alpha = 0; flat = grow(s, 0.7); K.alpha = keep; });
  test("a hollow: the rim stands well above the middle of each face and the stairs fall by a layer or two", () => {
    const k = one.cr[0]!, n = k.N; let lag = 0; for (let f = 0; f < 6; f++) lag += rimOf(k, f) - k.h[f * n * n + (n >> 1) * n + (n >> 1)]!;
    expect(lag / 6).toBeGreaterThanOrEqual(8);   // shown wrong if the faces fill flat
    for (let i = 1; i < n >> 1; i++) expect(Math.abs(k.h[n * n + (n >> 1) * n + i]! - k.h[n * n + (n >> 1) * n + i - 1]!)).toBeLessThanOrEqual(3);
  });
  test("the field slows the edges, and (a known defect) saturates: the supply sits at its floor of 0.55 sigma everywhere", () => {
    // predicted: corners above mid-edge, and edges that differ between neighbours. Measured: no spatial variation at all, in a lone crystal or a crowd. The depletion
    // (alpha 0.022) is past the clamp everywhere, so the field acts as a uniform slowdown. Left as built; see STUDY.md, "what failed".
    const crowd = grow(5, 0.5), all = crowd.cr.flatMap((k) => [...k.edge]);
    expect(Math.min(...all)).toBeGreaterThanOrEqual(0.55 * 0.6 - 1e-6); expect(Math.max(...all)).toBeLessThanOrEqual(1 + 1e-6);
    expect(Math.max(...all) - Math.min(...all)).toBeLessThan(0.02);
  });
  test("with the field off the supply is the bath's, the same at every edge cell", () => { const e = flat.cr[0]!.edge; expect(Math.max(...e) - Math.min(...e)).toBeLessThan(1e-6); });
});

describe("the lever", () => {
  test("a richer bath, at the same stage of the run, has laid more layers and dug a deeper hollow", () => {
    const at = (lever: number) => { const c = new Cluster(single()); c.setLever(lever); while (c.ph < 1000) c.step(100); const k = c.cr[0]!, n = k.N; let lag = 0; for (let f = 0; f < 6; f++) lag += (rimOf(k, f) - k.h[f * n * n + (n >> 1) * n + (n >> 1)]!) / 6; return { rim: k.rim(), lag }; };
    const lean = at(0), rich = at(1); expect(rich.rim).toBeGreaterThan(lean.rim * 1.3); expect(rich.lag).toBeGreaterThan(lean.lag);
  });
});

describe("neighbours and the floor", () => {
  test("the face that looks at a neighbour has a lower rim than the mean of its crystal's faces in most pairs (cause: stopped layers, and the field only if it were not saturated; no field-off control)", () => {
    let lower = 0, total = 0;
    for (const seed of [2, 3, 4, 5, 6, 7, 9, 10]) {
      const c = grow(seed, 0.8); if (c.cr.length < 2) continue;
      const a = c.cr[0]!; let best = -2, bf = 0, near = c.cr[1]!;
      for (const o of c.cr.slice(1)) { if (Math.hypot(o.c[0] - a.c[0], o.c[1] - a.c[1], o.c[2] - a.c[2]) < Math.hypot(near.c[0] - a.c[0], near.c[1] - a.c[1], near.c[2] - a.c[2])) near = o; }
      const d = [near.c[0] - a.c[0], near.c[1] - a.c[1], near.c[2] - a.c[2]];
      for (let f = 0; f < 6; f++) { const nrm = a.r[f >> 1]!, s = (f & 1 ? -1 : 1) * (nrm[0]! * d[0]! + nrm[1]! * d[1]! + nrm[2]! * d[2]!); if (s > best) { best = s; bf = f; } }
      let mean = 0; for (let f = 0; f < 6; f++) mean += rimOf(a, f) / 6;
      total++; if (rimOf(a, bf) < mean) lower++;
    }
    expect(total).toBeGreaterThanOrEqual(5); expect(lower / total).toBeGreaterThan(0.6);   // shown wrong if a coin would do
  });
  test("two crystals meeting stop each other: some layers are stopped by a neighbour (overlap itself is not checked)", () => {
    const c = grow(6, 0.8); let blocked = 0; for (const k of c.cr) blocked += k.blk.reduce((s, v) => s + v, 0);
    expect(blocked).toBeGreaterThan(0);
  });
});

describe("dislocations", () => {
  test("a pair of screw dislocations is a step source: take the cut away and the hill it grew is gone", () => {
    let seed = 1; while (!new Cluster(seed).cr[0]!.cut.some((v) => v)) seed++;
    const withCut = grow(seed, 0.5), without = new Cluster(seed); without.cr[0]!.cut.fill(0); while (without.progress() < 0.5) { without.setLever(without.progress()); without.step(250); }
    const a = withCut.cr[0]!, b = without.cr[0]!; let gain = 0; for (let x = 0; x < a.n; x++) if (a.cut[x]) gain = Math.max(gain, a.h[x]! - b.h[x]!);
    expect(gain).toBeGreaterThanOrEqual(2);
  });
});

describe("the pouring off and the oxide", () => {
  let c: Cluster;
  beforeAll(() => { c = grow(4, 0.2); });
  test("nothing is oxidised while the crystal is in the melt; every cell that met the air stops growing", () => {
    for (const k of c.cr) for (let x = 0; x < k.n; x++) { expect(k.air[x]).toBe(0); }
    const mid = grow(4, 0.8), k = mid.cr[0]!, was = Int16Array.from(k.h), inAir = Array.from(k.air).map((v) => v > 0);
    expect(inAir.some((v) => v)).toBe(true);
    while (mid.progress() < 1) mid.step(250);
    for (let x = 0; x < k.n; x++) if (inAir[x]) expect(k.h[x]).toBe(was[x]);   // a cell that met the air has not laid a layer since
  });
  test("a sheltered cell is thicker in oxide than an exposed one (it cools more slowly), and (the draught's side is not tested)", () => {
    const done = grow(4, 1), k = done.cr[0]!; let lo = 0, nl = 0, hi = 0, nh = 0;
    for (let x = 0; x < k.n; x++) if (k.air[x]) { const t = Cluster.thick(k.ox[x]!); if (k.shelter[x]! < 0.15) { lo += t; nl++; } else if (k.shelter[x]! > 0.6) { hi += t; nh++; } }
    expect(nl).toBeGreaterThan(20); expect(nh).toBeGreaterThan(20); expect(hi / nh).toBeGreaterThan(lo / nl * 1.15);
  });
  test("the film runs from over 50 to under 300 nm across a specimen: the colours of first and second order", () => {
    const done = grow(4, 1), t: number[] = []; for (const k of done.cr) for (let x = 0; x < k.n; x++) if (k.air[x]) t.push(Cluster.thick(k.ox[x]!)); t.sort((p, q) => p - q);
    expect(t[Math.floor(t.length * 0.05)]!).toBeGreaterThan(50); expect(t[Math.floor(t.length * 0.95)]!).toBeLessThan(300);
  });
});

describe("the colour is the film's", () => {
  test("bare metal reflects what Fresnel says it does", () => {
    const [n, k] = biNK(550); expect(reflectance(0, 550, 1)).toBeCloseTo(((n - 1) ** 2 + k ** 2) / ((n + 1) ** 2 + k ** 2), 3);
  });
  test("the reflectance repeats as the film thickens by half a wavelength in the oxide", () => {
    const p = 550 / (2 * oxideN(550)); expect(reflectance(70 + p, 550, 1)).toBeCloseTo(reflectance(70, 550, 1), 3);
    expect(Math.abs(reflectance(70, 550, 1) - reflectance(70 + p / 2, 550, 1))).toBeGreaterThan(0.05);   // and is not flat: the colour is there
  });
  test("energy is not made: reflectance stays between 0 and 1 at any thickness and angle", () => {
    for (const d of [0, 30, 90, 150, 300]) for (const c of [1, 0.7, 0.3, 0.05]) for (const l of [420, 520, 640]) { const r = reflectance(d, l, c); expect(r).toBeGreaterThanOrEqual(0); expect(r).toBeLessThanOrEqual(1); }
  });
});
void N; void PG;
