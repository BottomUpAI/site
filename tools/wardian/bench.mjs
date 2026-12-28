// What a bismuth tick costs, seed by seed, worst tick included, with the machine's load beside it (the numbers mean little without it).
//   node tools/wardian/bench.mjs --seeds 1-60 [--model path/to/bismuth-model.ts] [--vs other/model.ts] [--pack] [--out file.json]
// --pack: also fill the atlas after every tick, as the page does after every batch of ticks (the page asks for about one tick a frame)
// --vs:   run a second model on every seed straight after the first, so that both meet the same load (the machine is shared and its load wanders)
import { loadavg, cpus } from "node:os";
import { writeFileSync } from "node:fs";
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const [a, b] = opt("seeds", "1-20").split("-").map(Number), pack = args.includes("--pack");
const paths = [opt("model", new URL("../../sites/apex/src/wardian/bismuth-model.ts", import.meta.url).pathname), ...(opt("vs", "") ? [opt("vs", "")] : [])];
const models = await Promise.all(paths.map(async (p) => ({ p, M: await import(p), rows: [] })));
const cr = new Float32Array(480);
for (let seed = a; seed <= (b ?? a); seed++) for (const m of models) {
  const { M } = m, old = pack && !M.AW, buf = pack ? (m.buf ??= new Float32Array(144 * 2048 * (old ? 2 : 4))) : null;   // (a model without pack() is round one's: its page packed the atlas in draw(), as below)
  const c = new M.Cluster(seed), t = []; let n = 0; const L0 = loadavg()[0];
  while (c.progress() < 1) {
    c.setLever(c.progress()); const t0 = performance.now(); c.step(1);
    if (old) { let sx = 0, sy = 0, rh = 0; for (const k of c.active()) { const n = k.N; if (sx + 3 * n > 144) { sx = 0; sy += rh; rh = 0; } for (let f = 0; f < 6; f++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = f * n * n + j * n + i, o = ((sy + Math.floor(f / 3) * n + j) * 144 + sx + (f % 3) * n + i) * 2; buf[o] = k.h[x] + k.f[x]; buf[o + 1] = k.air[x] ? M.Cluster.thick(k.ox[x]) : 0; } sx += 3 * n; rh = Math.max(rh, 2 * n); } }
    else if (buf) { c.pack(buf); c.frame(cr); }
    t.push(performance.now() - t0); n++;
  }
  const s = [...t].sort((x, y) => x - y), sum = t.reduce((x, y) => x + y, 0), at = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  m.rows.push({ seed, crystals: c.cr.length, ticks: n, meanMs: +(sum / n).toFixed(2), p99Ms: +at(0.99).toFixed(1), worstMs: +s.at(-1).toFixed(1), totalS: +(sum / 1000).toFixed(1), paceMs: +(45000 / n).toFixed(1), load: +((L0 + loadavg()[0]) / 2).toFixed(1) });
  console.log(models.length > 1 ? (m === models[0] ? "A " : "B ") : "", JSON.stringify(m.rows.at(-1)));
}
const out = models.map((m) => {
  const rows = m.rows, f = (k) => rows.map((r) => r[k]).sort((x, y) => x - y), q = (k, p) => f(k)[Math.min(rows.length - 1, Math.floor(p * rows.length))];
  const sum = { model: m.p, seeds: rows.length, cpus: cpus().length, loadMean: +(rows.reduce((x, r) => x + r.load, 0) / rows.length).toFixed(1), meanMs: { median: q("meanMs", 0.5), p90: q("meanMs", 0.9), max: q("meanMs", 1 - 1e-9) }, worstMs: { median: q("worstMs", 0.5), p90: q("worstMs", 0.9), max: q("worstMs", 1 - 1e-9) }, overPace: rows.filter((r) => r.meanMs > r.paceMs).length, over8ms: rows.filter((r) => r.worstMs > 8).length };
  console.log("SUMMARY " + JSON.stringify(sum)); return { sum, rows };
});
const o = opt("out", ""); if (o) writeFileSync(o, JSON.stringify({ pack, runs: out }, null, 1));
