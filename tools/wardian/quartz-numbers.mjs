// The numbers of the quartz STUDY that need no picture: many seeds grown to the end on the processor by the page's own model, and the claims counted.
//   node tools/wardian/quartz-numbers.mjs [N=300]
import { QuartzSim, polygons, areaOf, layerAt, NBIN, HMAX } from "../../sites/apex/src/wardian/quartz-model.ts";

const N = +(process.argv[2] ?? 300), rows = [];
const rank = (a) => a.map((v) => a.filter((w) => w < v).length);
const corr = (a, b) => { const x = rank(a), y = rank(b), n = a.length, m = (n - 1) / 2; let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { sxy += (x[i] - m) * (y[i] - m); sxx += (x[i] - m) ** 2; syy += (y[i] - m) ** 2; } return sxy / Math.sqrt(sxx * syy); };
const spiral = [], dm = [], area = [];
let taperMain = 0, withPoint = 0, withS = 0, withX = 0, taper = 0, tipRicher = 0, tipN = 0, cloudyRoot = 0, tipDarker = 0;
const cnt = { r: 0, z: 0, m: 0 }, fePerSector = { r: 0, z: 0, m: 0 }, spread = [], rr = [], off = [], aspect = [];
for (let seed = 1; seed <= N; seed++) {
  const s = new QuartzSim(seed); s.finish = function () { this.done = true; };   // the claims are about the grown crystal: no knocked corner or cracks put on after it
  let b = s.body();
  while (!s.done && s.ticks < 8000) { s.step(20); b = s.body(); }
  const kinds = s.p.map((q, i) => (b.alive[i] ? q.kind : ""));
  if (kinds.includes("r") || kinds.includes("z")) withPoint++; if (kinds.includes("s")) withS++; if (kinds.includes("x")) withX++; if (kinds.includes("t")) taper++; if (kinds.filter((k) => k === "m").length <= 3 && kinds.filter((k) => k === "t").length >= 3) taperMain++;
  const dmean = s.d.slice(0, 6).reduce((a, c) => a + c, 0) / 6; spread.push(Math.max(...s.d.slice(0, 6)) / Math.min(...s.d.slice(0, 6)));
  for (let i = 0; i < 6; i++) { spiral.push(s.p[i].spiral); dm.push(s.d[i] / dmean); area.push(b.area[i]); }
  const ra = s.p.map((q, i) => (q.kind === "r" && b.alive[i] ? b.area[i] : -1)).filter((x) => x >= 0); if (ra.length > 1) rr.push(Math.max(...ra) / Math.max(1e-9, Math.min(...ra)));
  const poly = polygons(s.p, s.d); let top = [0, 0, 0]; for (const q of poly) for (const v of q) if (v[2] >= b.top - 1e-6) top = v; off.push(Math.hypot(top[0], top[1]) / dmean); aspect.push(b.top / (2 * dmean));
  // along the growth of an r face: iron laid down early (a third of the way out) against the last layer
  s.p.forEach((q, i) => { if (q.kind !== "r") return; const row = (k) => s.tab[(i * NBIN + k) * 4 + 1], kEnd = Math.floor((s.d[i] / HMAX) * NBIN) - 1, kMid = Math.floor((0.45 * s.d[i] / HMAX) * NBIN); if (row(kMid) > 1.2 || row(kEnd) <= 0) return; tipN++; if (row(kEnd) > row(kMid)) tipRicher++; });
  s.p.forEach((q, i) => { if (!b.alive[i] || !["r", "z", "m"].includes(q.kind)) return; const c = poly[i].reduce((a, v) => [a[0] + v[0] / poly[i].length, a[1] + v[1] / poly[i].length, a[2] + v[2] / poly[i].length], [0, 0, 0]); const L = layerAt(s, c.map((x, k) => x - 0.01 * q.n[k])); fePerSector[q.kind] += L.fe; cnt[q.kind]++; });
  if (s.s0 > 0.5) cloudyRoot++;
}
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], pc = (n) => (100 * n / N).toFixed(0) + "%";
console.log(JSON.stringify({
  seeds: N, pointIsRhombohedral: pc(withPoint), hasSFace: pc(withS), hasXFace: pc(withX), hasTaperFace: pc(taper), taperIsMostOfThePrism: pc(taperMain),
  prismFaceSpread_medianMaxOverMin: +med(spread).toFixed(3), dislocation_vs_distance_rankCorr: +corr(spiral, dm).toFixed(2), dislocation_vs_area_rankCorr: +corr(spiral, area).toFixed(2),
  rFaceSizeRatio_median: +med(rr).toFixed(2), rFaceSizeRatio_over1_5: pc(rr.filter((x) => x > 1.5).length * N / rr.length), apexOffAxis_median_inPrismRadii: +med(off).toFixed(3), apexOff_over_0_1: pc(off.filter((x) => x > 0.1).length), aspect_median: +med(aspect).toFixed(2),
  ironLastLayerRicherThanEarlyOnR: (tipN ? (100 * tipRicher / tipN).toFixed(0) + "%" : "n/a"), meanIronPerSector_r_z_m: ["r", "z", "m"].map((k) => +(fePerSector[k] / cnt[k]).toFixed(3)),
}, null, 1));
