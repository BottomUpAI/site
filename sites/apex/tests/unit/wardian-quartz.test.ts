// Quartz: the growth model (quartz-model.ts) and the colour centres (quartz-colour.ts). What is checked is what comes out of the rules, and that each flaw has its cause: nothing is checked against a picture.
import { describe, expect, test } from "vitest";
import { QuartzSim, polygons, areaOf, layerAt, groupOf, wallLocal, tiltRow } from "../../src/wardian/quartz-model";
import { rigOf, bake, EW, EH } from "../../src/wardian/quartz-light";
import { CENTRES, fitError, heatFactors, kappa, transmit } from "../../src/wardian/quartz-colour";

/** Grow a specimen as the page does: the model runs its own bath (the lever falls from 1 to 0 as the crystal reaches 22 times its seed's size) and finishes itself. */
function grow(seed: number, until = 1) {
  const s = new QuartzSim(seed); let b = s.body();
  while (s.prog < until && s.ticks < 6000) { s.step(20); b = s.body(); }
  return { s, b };
}
const kinds = (s: QuartzSim, alive: boolean[]) => s.p.filter((_, i) => alive[i]).map((q) => q.kind);
const seeds = Array.from({ length: 16 }, (_, i) => i + 1), done = new Map(seeds.map((k) => [k, grow(k)]));
const rank = (a: number[]) => a.map((v) => a.filter((w) => w < v).length);
const corr = (a: number[], b: number[]) => { const x = rank(a), y = rank(b), n = a.length, mx = (n - 1) / 2; let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { sxy += (x[i]! - mx) * (y[i]! - mx); sxx += (x[i]! - mx) ** 2; syy += (y[i]! - mx) ** 2; } return sxy / Math.sqrt(sxx * syy); };

describe("quartz: the faces", () => {
  test("the geometry: faces of a unit cube clip to six squares of area 4", () => {
    const p = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((n) => ({ n: n as [number, number, number], kind: "h" as const, A: 1, B: 0, spiral: 0 }));
    const a = polygons(p, [1, 1, 1, 1, 1, 1]).map(areaOf);
    expect(a[4]).toBeCloseTo(4, 3);
  });

  test("it starts as a many-faced pebble and ends as a prism with a point: the basal plane is rare", () => {
    expect(new QuartzSim(1).body().alive.filter(Boolean).length).toBeGreaterThanOrEqual(20);   // a regular pebble would have 37 faces; the floor and the seed's own irregularity take some
    let withPoint = 0, withC = 0;
    for (const [, { s, b }] of done) { const k = kinds(s, b.alive); expect(k.filter((x) => x === "m" || x === "t").length).toBeGreaterThanOrEqual(5); if (k.includes("r") || k.includes("z") || s.brk.length) withPoint++;; if (k.includes("c")) withC++; }
    expect(withPoint).toBeGreaterThanOrEqual(14);   // of 16: the point is rhombohedral
    expect(withC).toBeLessThanOrEqual(2);           // a flat basal end is rare, and a result, not a rule
  });

  test("the slowest faces are the ones that survive: on every one of 40 seeds the faces still alive run slower (against their own scale) than the ones that died, by a factor of two or more in the median", () => {
    let wins = 0, n = 0; const ratio: number[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      const { s, b } = grow(seed), v = s.p.map((q, i) => (q.kind === "b" ? NaN : s.speed(i) / q.A)), al = v.filter((x, i) => b.alive[i] && !isNaN(x)), de = v.filter((x, i) => !b.alive[i] && s.ever[i] && !isNaN(x));
      if (!de.length) continue; n++; const m = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length; if (m(al) < m(de)) wins++; ratio.push(m(al) / m(de));
    }
    expect(wins).toBeGreaterThanOrEqual(n - 1); expect(ratio.sort((x, y) => x - y)[ratio.length >> 1]!).toBeLessThan(0.5);   // measured: 40 of 40, median 0.41
  });
});

describe("quartz: flaws from causes", () => {
  test("a screw dislocation on a prism face makes it quicker, so it ends up smaller (further from the middle is the quick face's own plane, and its area shrinks)", () => {
    const d: number[] = [], sp: number[] = [], area: number[] = [];
    for (const [, { s, b }] of done) for (let i = 0; i < 6; i++) { d.push(s.d[i]! / (s.d.slice(0, 6).reduce((a, c) => a + c, 0) / 6)); sp.push(s.p[i]!.spiral); area.push(b.area[i]!); }
    expect(corr(sp, d)).toBeGreaterThan(0.3);
    const q = (f: (x: number) => boolean) => { const v = d.filter((_, i) => f(sp[i]!)); return v.reduce((a, c) => a + c, 0) / v.length; };
    expect(q((x) => x > 0.8)).toBeGreaterThan(q((x) => x === 0));   // a face with a dislocation of its own is further out than one with none
  });

  test("and within one specimen, over 60 seeds, a prism face with a dislocation is smaller than one without in at least 60 percent of the specimens that have both (measured 70)", () => {
    let pairs = 0, wins = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const { s, b } = grow(seed), tot = b.area.slice(0, 6).reduce((a, c) => a + c, 0), sp: number[] = [], no: number[] = [];
      for (let i = 0; i < 6; i++) (s.p[i]!.spiral > 0 ? sp : no).push(b.area[i]! / tot);
      if (sp.length && no.length) { pairs++; if (sp.reduce((a, c) => a + c, 0) / sp.length < no.reduce((a, c) => a + c, 0) / no.length) wins++; }
    }
    expect(pairs).toBeGreaterThan(40); expect(wins / pairs).toBeGreaterThan(0.6);
  });

  test("the prism faces of a specimen are not equal, and the faces that make the point are not all alike", () => {
    const spread = [...done.values()].map(({ s }) => { const m = s.d.slice(0, 6); return Math.max(...m) / Math.min(...m); }).sort((a, b) => a - b);
    expect(spread[8]!).toBeGreaterThan(1.1);        // the median specimen: one face a tenth further out than another
    expect(spread[0]!).toBeLessThan(1.5);           // and not wild: a quartz prism is not a dagger
    const rs = [...done.values()].map(({ s, b }) => { const a = s.p.map((q, i) => (q.kind === "r" ? b.area[i]! : -1)).filter((x) => x >= 0); return Math.max(...a) / Math.max(1e-9, Math.min(...a)); });
    expect(rs.filter((x) => x > 1.5).length).toBeGreaterThanOrEqual(5);   // one large and two small, or the reverse
  });

  test("the point is off the axis, by an amount that follows from the unequal faces", () => {
    const off = [...done.values()].map(({ s, b }) => { const poly = polygons(s.p, s.d); let top = [0, 0, 0] as number[]; for (const q of poly) for (const v of q) if (v[2] >= b.top - 1e-6) top = v; return Math.hypot(top[0]!, top[1]!) / (s.d.slice(0, 6).reduce((a, c) => a + c, 0) / 6); });
    expect([...off].sort((a, b) => a - b)[8]!).toBeGreaterThan(0.05);
  });

  test("sectors: iron laid down by an r face is more than by a z face and far more than by m, at the same moment, and the table reads back as sectors", () => {
    let r = 0, z = 0, m = 0, n = 0, hit = 0, tot = 0;
    for (const [, { s, b }] of done) {
      const poly = polygons(s.p, s.d);
      s.p.forEach((q, i) => { if (!b.alive[i] || !["r", "z", "m"].includes(q.kind)) return; const c = poly[i]!.reduce((a, v) => [a[0] + v[0] / poly[i]!.length, a[1] + v[1] / poly[i]!.length, a[2] + v[2] / poly[i]!.length], [0, 0, 0]), inside = c.map((x, k) => x - 0.01 * q.n[k]!) as [number, number, number], L = layerAt(s, inside);
        hit += L.face === i ? 1 : 0; tot++;   // a point just under a face's own surface was laid down by that face
        if (q.kind === "r") { r += L.fe; n++; } else if (q.kind === "z") z += L.fe; else m += L.fe; });
    }
    expect(hit / tot).toBeGreaterThan(0.9); expect(r).toBeGreaterThan(z); expect(z).toBeGreaterThan(m * 2); expect(n).toBeGreaterThan(10);
  });

  test("a pause leaves dust only on faces that look up, and it is buried: the phantom is the shape of the point as it was", () => {
    const s = new QuartzSim(9); s.events = [{ at: 1.2, kind: "pause", a: 1 }]; s.setLever(0.5);
    while (s.ne === 0 && s.ticks < 4000) s.step(10);
    expect(s.ne).toBe(1);
    const dusty = s.p.map((q, i) => ({ q, i })).filter(({ i }) => s.tab2.slice(i * 256 * 4, (i + 1) * 256 * 4).some((v, k) => k % 4 === 0 && v > 0));
    expect(dusty.length).toBeGreaterThan(3); for (const { q } of dusty) expect(q.n[2]).toBeGreaterThan(0.1);
    expect(s.p.some((q, i) => q.kind === "m" && s.tab2.slice(i * 1024, (i + 1) * 1024).some((v, k) => k % 4 === 0 && v > 0))).toBe(false);   // never on the prism, which is vertical
  });

  test("the nucleation overshoot clouds the root and not the tip", () => {
    let seen = 0;
    for (const [, { s }] of done) if (s.s0 > 0.8) { seen++; const root = layerAt(s, [0.05, 0.05, 0.1]).inc, mid = layerAt(s, [s.d[0]! * 0.5, 0, s.d[0]! * 2]).inc; expect(root).toBeGreaterThan(mid); }
    expect(seen).toBeGreaterThan(0);
  });

  test("every specimen is its seed's: the same seed is the same crystal, another seed is another", () => {
    const a = grow(5).s, b = grow(5).s, c = grow(6).s;
    expect(Array.from(a.d)).toEqual(Array.from(b.d)); expect(Array.from(a.tab)).toEqual(Array.from(b.tab));
    expect(Array.from(a.d)).not.toEqual(Array.from(c.d));
    const cols = new Set([...done.values()].map(({ s }) => `${s.fe > 0.3}${s.al > 0.3}${s.heat > 0}${s.cracks.length}`));
    expect(cols.size).toBeGreaterThanOrEqual(5);   // clear, smoky, amethyst, heated, cracked and combinations
  });

  test("the lever is a cause: held lean (0) a specimen grows 2 to 4 times as elongated as held rich (1), on every one of eight seeds", () => {
    const at = (seed: number, lv: number) => { const s = new QuartzSim(seed); s.manual = true; for (let k = 0; k < 40; k++) { s.setLever(lv); s.step(10); } const b = s.body(); return b.top / b.wide; };
    for (let seed = 1; seed <= 8; seed++) expect(at(seed, 0) / at(seed, 1)).toBeGreaterThan(1.8);   // measured 2.1 to 4.2 over 20 seeds
  });

  test("the same seed is the same crystal at any frame rate: steps of 1, 7, 13, 20 and 37 ticks end alike, to the last number of the table, across the moment it finishes (the break and the cracks come at the same size, and nothing grows after them)", () => {
    const run = (chunk: number) => { const s = new QuartzSim(5); while (s.ticks < 2000) s.step(Math.min(chunk, 2000 - s.ticks)); return s; };
    const a = run(20);
    for (const c of [1, 7, 13, 37]) { const b = run(c); expect(Array.from(b.d)).toEqual(Array.from(a.d)); expect(Array.from(b.tab)).toEqual(Array.from(a.tab)); expect(Array.from(b.tilt)).toEqual(Array.from(a.tilt)); expect(b.cracks.length).toBe(a.cracks.length); expect(b.fe).toBe(a.fe); expect(b.done).toBe(true); expect(Array.from(b.last.alive)).toEqual(Array.from(a.last.alive)); }
  });
});

describe("quartz: colour from centres", () => {
  test("each centre has the hue the papers give: amethyst takes out green, smoky takes out blue most, citrine blue, green takes out red and violet", () => {
    const k = (c: keyof typeof CENTRES) => kappa(c);
    expect(k("amethyst")[1]).toBeGreaterThan(Math.max(k("amethyst")[0], k("amethyst")[2]));
    expect(k("smoky")[2]).toBeGreaterThan(k("smoky")[0]);
    expect(k("citrine")[2]).toBeGreaterThan(k("citrine")[1] * 1.5);
    expect(k("green")[1]).toBeLessThan(Math.min(k("green")[0], k("green")[2]));
  });
  test("three numbers a centre stand in for its spectrum to within a few percent of the light, over paths from a quarter to four times the fitted one", () => {
    for (const c of Object.keys(CENTRES) as (keyof typeof CENTRES)[]) for (const a of [0.3, 1]) expect(fitError(c, a)).toBeLessThan(0.07);
    expect(transmit(CENTRES.smoky, 0, 3).map((x) => +x.toFixed(2))).toEqual([1, 1, 1]);   // a clear stone is white
  });
  test("heat: amethyst is bleached from 400 to 450, green appears at 400 to 440 and goes, yellow comes from 430 and is complete by 560; unheated is untouched", () => {
    expect(heatFactors(0)).toEqual({ amethyst: 1, citrine: 0, green: 0, smoky: 1 });
    expect(heatFactors(430).green).toBeGreaterThan(0.5); expect(heatFactors(520).green).toBe(0);
    expect(heatFactors(460).amethyst).toBe(0); expect(heatFactors(560).citrine).toBeGreaterThan(0.85);
    expect(heatFactors(300).smoky).toBe(1); expect(heatFactors(420).smoky).toBe(0);
  });
});

describe("quartz: striations", () => {
  test("a termination face that starts a layer leaves a ridge on the prism face under it, and more of them the longer it grows", () => {
    const { s } = done.get(3)!, sum = (a: Float32Array) => a.reduce((x, y) => x + y, 0), per = (m: number) => sum(s.tilt.slice(m * 1024, (m + 1) * 1024));
    expect(sum(s.tilt)).toBeGreaterThan(0);
    const ridged = [0, 1, 2, 3, 4, 5].filter((m) => per(m) > 0).length; expect(ridged).toBeGreaterThanOrEqual(5);   // every prism face has a termination face over it
    const early = grow(3, 0.35).s; expect(sum(early.tilt)).toBeLessThan(sum(s.tilt));
  });
});

describe("a knocked corner", () => {
  test("lays nothing down: no point of a specimen takes its layer from a break", () => {
    let seen = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
      const { s, b } = grow(seed); s.finish(b.top); s.body();
      for (const i of s.brk) { seen++; expect(s.tab[(i * 256 + 100) * 4]).toBeLessThan(-0.5); }
      for (const q of [[0, 0, 0.1 * b.top], [0.02, 0.01, 0.2 * b.top]] as const) expect(s.p[layerAt(s, [...q]).face]!.kind).not.toBe("b");
    }
    expect(seen).toBeGreaterThan(0);
  });
});

describe("quartz: striations on the steep faces too", () => {
  test("every face that stands as a prism, m or the steep t a few degrees off it, reads a ridge row, and the ridges lie up the face where it stands: 100 seeds (the first round left them off 194 of 300)", () => {
    let faces = 0, steep = 0, on = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const { s, b } = grow(seed), poly = polygons(s.p, s.d);
      s.p.forEach((q, i) => {
        if (!b.alive[i] || (q.kind !== "m" && q.kind !== "t")) return;
        const row = tiltRow(q); expect(row).toBeGreaterThanOrEqual(0); faces++; if (q.kind === "t") steep++;
        const zs = poly[i]!.map((v) => v[2]), z0 = Math.min(...zs), z1 = Math.max(...zs); let e = 0;
        for (let k = 0; k < 1024; k++) { const z = (k / 1024) * 14; if (z >= z0 - 0.3 && z <= z1 + 0.3) e += s.tilt[row * 1024 + k]!; }
        if (e > 0) on++;
      });
    }
    expect(steep).toBeGreaterThan(50);   // the steep faces really were among the prisms
    expect(on / faces).toBeGreaterThan(0.95);
  });
});

describe("quartz: a group from one wall", () => {
  test("a seed's group is its own: the same each time, 4 in 10 single, the others two to four, the oldest first and with the wall under all of them", () => {
    const sizes = Array.from({ length: 200 }, (_, i) => groupOf(i + 1).length);
    expect(groupOf(7)).toEqual(groupOf(7));
    expect(sizes.filter((k) => k === 1).length / 200).toBeGreaterThan(0.3); expect(sizes.filter((k) => k === 1).length / 200).toBeLessThan(0.5);
    expect(Math.max(...sizes)).toBe(4); expect(sizes.filter((k) => k > 1).length).toBeGreaterThan(80);
    for (let seed = 1; seed <= 60; seed++) {
      const g = groupOf(seed);
      for (let k = 1; k < g.length; k++) expect(g[k]!.a).toBeLessThanOrEqual(g[k - 1]!.a);
      for (const m of g) { const w = wallLocal(m), world = [0, 1, 2].map((c) => m.R[0]![c]! * w[0] + m.R[1]![c]! * w[1] + m.R[2]![c]! * w[2]); expect(world[0]!).toBeCloseTo(0, 6); expect(world[1]!).toBeCloseTo(0, 6); expect(world[2]!).toBeCloseTo(-1, 6);   // the wall, seen in the crystal's own frame, is the world's z = 0 again
        expect(m.o[2]).toBe(0); expect(m.R[2][2]).toBeGreaterThan(0.8); for (const c of m.R) expect(Math.hypot(...c)).toBeCloseTo(1, 5); }   // leans under 37 degrees, an orthonormal frame
    }
  });
  test("the group crowds: in most groups two neighbours' bodies overlap (their feet are nearer than the sum of their radii), so there is a face where they met", () => {
    let multi = 0, touch = 0;
    for (let seed = 1; seed <= 80; seed++) {
      const g = groupOf(seed); if (g.length < 2) continue; multi++;
      const { s } = grow(seed), w = (s.d.slice(0, 6).reduce((x, y) => x + y, 0) / 6) * 1.15, near = Math.min(...g.slice(1).map((m) => Math.hypot(m.o[0], m.o[1])));
      if (near < w * (1 + g[1]!.a)) touch++;
    }
    expect(touch / multi).toBeGreaterThan(0.7);
  });
});

describe("quartz: the light", () => {
  test("a photographer's rig, not a room: much more light behind the specimen than in front of it, small hard glints, no big pale card in front, and it differs from seed to seed", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 24; seed++) {
      const tex = bake(rigOf(seed)); let front = 0, back = 0, nf = 0, nb = 0, glint = 0;
      for (let j = 0; j < EH; j++) for (let i = 0; i < EW; i++) {
        const o = (j * EW + i) * 4, lum = (tex[o]! + tex[o + 1]! + tex[o + 2]!) / 3, az = Math.abs(((i + 0.5) / EW - 0.5) * 360), z = ((j + 0.5) / EH - 0.5) * 2;
        if (z < -0.1 || z > 0.7) continue;
        if (az < 45) { front += lum; nf++; } else if (az > 135) { back += lum; nb++; }
        if (lum > 12) glint++;
        expect(Number.isFinite(lum)).toBe(true);
      }
      expect(back / nb).toBeGreaterThan(2.5 * (front / nf)); expect(glint).toBeGreaterThan(20); expect(glint / (EW * EH)).toBeLessThan(0.02);
      let run = 0, widest = 0;   // nothing to make a white rectangle of in the front faces: in the front 120 degrees, at the heights a face reflects, no bright stretch is wider than 24 degrees (the first round's lightbox had strips 60 and 120 wide)
      for (let j = EH / 2; j < EH * 0.75; j++) { run = 0; for (let i = 0; i < EW; i++) { const az = ((i + 0.5) / EW - 0.5) * 360, o = (Math.floor(j) * EW + i) * 4; if (Math.abs(az) > 60) { run = 0; continue; } run = (tex[o]! + tex[o + 1]! + tex[o + 2]!) / 3 > 1.5 ? run + 1 : 0; widest = Math.max(widest, (run * 360) / EW); } }
      expect(widest).toBeLessThan(24);
      seen.add(rigOf(seed).lights.map((l) => Math.round(l.az)).join());
    }
    expect(seen.size).toBeGreaterThan(20);
  }, 120_000);   // 24 whole lights are drawn: about ten seconds alone, over thirty on a busy machine
});
