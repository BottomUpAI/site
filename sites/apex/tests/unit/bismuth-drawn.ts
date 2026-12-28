// What is drawn, measured on the CPU: a port of the shader's inside test (hopper.ts: phi, marginOf, inC) reading the atlas that pack() fills, so the smoothing is in it. Used by the tests and tools/wardian/pieces.mjs.
import { Cluster, DL, AW, AH, type Crystal } from "../../src/wardian/bismuth-model.ts";

/** The shader's inC for crystal c: is the lattice point u inside the solid? `buf` is the packed atlas. */
export function drawnTest(cl: Cluster, c: Crystal, buf: Float32Array) {
  const n = c.N, [sx, sy] = cl.slots[c.id]!, half = c.half(c.rim());
  const cell = (f: number, i: number, j: number) => buf[((sy + Math.floor(f / 3) * n + j) * AW + sx + (f % 3) * n + i) * 4]!;
  const phi = (f: number, a: number, b: number) => {
    const qa = Math.min(n - 1, Math.max(0, (a / half * 0.5 + 0.5) * n - 0.5)), qb = Math.min(n - 1, Math.max(0, (b / half * 0.5 + 0.5) * n - 0.5)), ia = Math.floor(qa), ib = Math.floor(qb), ja = Math.min(ia + 1, n - 1), jb = Math.min(ib + 1, n - 1), wa = qa - ia, wb = qb - ib;
    const m = (x: number, y: number, t: number) => x + (y - x) * t;
    return m(m(cell(f, ia, ib), cell(f, ja, ib), wa), m(cell(f, ia, jb), cell(f, ja, jb), wa), wb);
  };
  const height = (f: number, a: number, b: number) => c.W0 + DL * Math.floor(phi(f, a, b) + 1e-3);
  const margin = (u: number[], k: number) => height(2 * k + (u[k]! < 0 ? 1 : 0), u[(k + 1) % 3]!, u[(k + 2) % 3]!) - Math.abs(u[k]!);
  return { half, height, inC: (u: number[]) => margin(u, 0) >= 0 && margin(u, 1) >= 0 && margin(u, 2) >= 0 };
}

const toU = (c: Crystal, p: number[]) => [0, 1, 2].map((k) => c.r[k]![0]! * (p[0]! - c.c[0]) + c.r[k]![1]! * (p[1]! - c.c[1]) + c.r[k]![2]! * (p[2]! - c.c[2]));

/** How many separate pieces the drawn metal is in: each active crystal's solid on a grid (voxel = one cell wide, 26-connected, above the floor), and a piece of a child that lies in its parent's solid joins the parent's. */
export function pieces(cl: Cluster, buf?: Float32Array) {
  buf ??= new Float32Array(AW * AH * 4); cl.pack(buf);
  const act = cl.active(), root: number[] = [], find = (a: number): number => (root[a] === a ? a : (root[a] = find(root[a]!)));
  const comps: { crystal: number; size: number; cells: Int32Array; label: number; box?: number[][] | undefined }[] = [], per = new Map<number, { lab: Int32Array; s: number; B: number[] }>();
  for (const c of act) {
    const { half, height } = drawnTest(cl, c, buf), s = 2 * half / c.N, B = [0, 1, 2].map((k) => { let m = 0; const n2 = c.N * c.N; for (let x = 2 * k * n2; x < (2 * k + 2) * n2; x++) if (c.h[x]! > m) m = c.h[x]!; return c.W0 + DL * (m + 1); });
    const d = B.map((b) => Math.ceil(2 * b / s) + 1), at = (i: number, j: number, k: number) => (i * d[1]! + j) * d[2]! + k, lab = new Int32Array(d[0]! * d[1]! * d[2]!).fill(-1), solid = new Uint8Array(lab.length);
    // inC over the whole grid: a face's height depends on two of the three coordinates, so each face's is worked out once for the grid (the same numbers as inC, in about half the time)
    const co = [0, 1, 2].map((a) => Float64Array.from({ length: d[a]! }, (_, i) => -B[a]! + (i + 0.5) * s));
    const tall = [0, 1, 2, 3, 4, 5].map((f) => { const p = co[((f >> 1) + 1) % 3]!, q = co[((f >> 1) + 2) % 3]!, t = new Float64Array(p.length * q.length); for (let a = 0; a < p.length; a++) for (let b = 0; b < q.length; b++) t[a * q.length + b] = height(f, p[a]!, q[b]!); return t; });
    for (let i = 0; i < d[0]!; i++) for (let j = 0; j < d[1]!; j++) for (let k = 0; k < d[2]!; k++) {
      const x = co[0]![i]!, y = co[1]![j]!, z = co[2]![k]!;
      if (tall[x < 0 ? 1 : 0]![j * d[2]! + k]! - Math.abs(x) >= 0 && tall[y < 0 ? 3 : 2]![k * d[0]! + i]! - Math.abs(y) >= 0 && tall[z < 0 ? 5 : 4]![i * d[1]! + j]! - Math.abs(z) >= 0) solid[at(i, j, k)] = 1;   // under the floor too: it is not drawn, but the metal there joins what stands on it (counted below)
    }
    for (let st = 0; st < solid.length; st++) {
      if (!solid[st] || lab[st]! >= 0) continue;
      const my = comps.length, stack = [st], list: number[] = []; lab[st] = my; let drawn = 0;
      while (stack.length) {
        const v = stack.pop()!, k = v % d[2]!, j = Math.floor(v / d[2]!) % d[1]!, i = Math.floor(v / (d[2]! * d[1]!)); list.push(v); { const q = [Math.floor(v / (d[2]! * d[1]!)), Math.floor(v / d[2]!) % d[1]!, v % d[2]!], uz = [0, 1, 2].map((a) => -B[a]! + (q[a]! + 0.5) * s); if (c.c[2] + uz[0]! * c.a[0]![2] + uz[1]! * c.a[1]![2] + uz[2]! * c.a[2]![2] >= 0) drawn++; }
        for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) for (let dk = -1; dk <= 1; dk++) {
          const a = i + di, b = j + dj, e = k + dk; if (a < 0 || b < 0 || e < 0 || a >= d[0]! || b >= d[1]! || e >= d[2]!) continue;
          const w = at(a, b, e); if (solid[w] && lab[w]! < 0) { lab[w] = my; stack.push(w); }
        }
      }
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const v of list) { const q = [Math.floor(v / (d[2]! * d[1]!)), Math.floor(v / d[2]!) % d[1]!, v % d[2]!]; for (let a = 0; a < 3; a++) { const x = -B[a]! + (q[a]! + 0.5) * s; lo[a] = Math.min(lo[a]!, x); hi[a] = Math.max(hi[a]!, x); } }
      comps.push({ crystal: c.id, size: drawn, cells: Int32Array.from(list), label: my, box: [lo.map((x) => +x.toFixed(2)), hi.map((x) => +x.toFixed(2))] }); root.push(my);
    }
    per.set(c.id, { lab, s, B });
  }
  // a piece of one crystal that lies in another's solid is one with that crystal's piece there: first with its parent, then (for what is still apart) with any other
  const link = (comp: (typeof comps)[number], pa: Crystal) => {
    const c = cl.cr[comp.crystal]!, me = per.get(c.id)!, pp = per.get(pa.id); if (!pp || pa === c) return;
    const dims = me.B.map((b) => Math.ceil(2 * b / me.s) + 1), pd = pp.B.map((b) => Math.ceil(2 * b / pp.s) + 1);
    for (const v of comp.cells) {
      const k = v % dims[2]!, j = Math.floor(v / dims[2]!) % dims[1]!, i = Math.floor(v / (dims[2]! * dims[1]!)), u = [-me.B[0]! + (i + 0.5) * me.s, -me.B[1]! + (j + 0.5) * me.s, -me.B[2]! + (k + 0.5) * me.s];
      const p = [0, 1, 2].map((q) => c.c[q]! + u[0]! * c.a[0]![q]! + u[1]! * c.a[1]![q]! + u[2]! * c.a[2]![q]!), up = toU(pa, p);
      const ii = Math.floor((up[0]! + pp.B[0]!) / pp.s), jj = Math.floor((up[1]! + pp.B[1]!) / pp.s), kk = Math.floor((up[2]! + pp.B[2]!) / pp.s);
      if (ii < 0 || jj < 0 || kk < 0 || ii >= pd[0]! || jj >= pd[1]! || kk >= pd[2]!) continue;
      const l = pp.lab[(ii * pd[1]! + jj) * pd[2]! + kk]!; if (l >= 0) { root[find(comp.label)] = find(l); return; }
    }
  };
  for (const comp of comps) { const c = cl.cr[comp.crystal]!; if (c.parent) link(comp, c.parent); }
  const big = comps.length ? find(comps.reduce((a, b) => (b.size > a.size ? b : a)).label) : -1;
  for (const comp of comps) if (find(comp.label) !== big) for (const o of act) if (find(comp.label) !== big) link(comp, o);
  const groups = new Map<number, { size: number; crystals: Set<number>; box?: number[][] | undefined }>(); for (const comp of comps) { const r = find(comp.label), g = groups.get(r) ?? { size: 0, crystals: new Set<number>(), box: comp.box }; g.size += comp.size; g.crystals.add(comp.crystal); groups.set(r, g); }
  const detail = [...groups.values()].filter((g) => g.size > 0).sort((a, b) => b.size - a.size).map((g) => ({ size: g.size, crystals: [...g.crystals], box: g.box })), sizes = detail.map((g) => g.size), total = sizes.reduce((a, b) => a + b, 0);
  return { pieces: sizes.length, stray: total - (sizes[0] ?? 0), total, sizes, detail };
}
