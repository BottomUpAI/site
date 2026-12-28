// Numbers that can be measured on a photograph and on our picture alike, for the quartz STUDY. Each image is cut to its crystal (ours: the mask the shader writes with --masks;
// a photograph: the pixels unlike its own border, by Otsu's threshold on colour distance, kept only if they fill 5 to 70 percent of the frame) and measured at 256 pixels.
//   node tools/wardian/quartz-compare.mjs manifest.json > stats.json      manifest: [{ id, set: "photo"|"ours", file, mask? }]
import sharp from "sharp";
import { readFileSync } from "node:fs";

const S = 256;   // the crystal's own box is cut out first and measured at this size, so a close-up and a distant shot are alike in pixels a crystal
async function load(file) { const { data, info } = await sharp(file).resize(S, S, { fit: "inside" }).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return { d: data, w: info.width, h: info.height }; }
function otsu(v) { const h = new Array(256).fill(0); for (const x of v) h[Math.min(255, Math.floor(x))]++; const n = v.length; let sum = 0; for (let i = 0; i < 256; i++) sum += i * h[i]; let sb = 0, wb = 0, best = 0, th = 0; for (let t = 0; t < 256; t++) { wb += h[t]; if (!wb) continue; const wf = n - wb; if (!wf) break; sb += t * h[t]; const m = sb / wb - (sum - sb) / wf, b = wb * wf * m * m; if (b > best) { best = b; th = t; } } return th; }
function maskOfPhoto({ d, w, h }) {
  const ring = []; const k = Math.round(0.04 * w); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < k || y < k || x >= w - k || y >= h - k) ring.push(y * w + x);
  const med = [0, 1, 2].map((c) => { const v = ring.map((i) => d[i * 3 + c]).sort((a, b) => a - b); return v[v.length >> 1]; });
  const dist = new Float32Array(w * h); for (let i = 0; i < w * h; i++) dist[i] = Math.hypot(d[i * 3] - med[0], d[i * 3 + 1] - med[1], d[i * 3 + 2] - med[2]) / 1.732;
  const th = otsu(dist); return Uint8Array.from(dist, (v) => (v > th ? 1 : 0));
}
const lumOf = (d, i) => (0.2126 * d[i * 3] + 0.7152 * d[i * 3 + 1] + 0.0722 * d[i * 3 + 2]) / 255;
function blur(a, w, h, r) { const o = new Float32Array(a.length), t = new Float32Array(a.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < w) { s += a[y * w + xx]; n++; } } t[y * w + x] = s / n; } for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < h) { s += t[yy * w + x]; n++; } } o[y * w + x] = s / n; } return o; }
const pct = (v, p) => { const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

function stats({ d, w, h }, m) {
  const L = new Float32Array(w * h); for (let i = 0; i < w * h; i++) L[i] = lumOf(d, i);
  // erode the mask by 3 pixels so the outline (a boundary against a different background) is not counted as detail
  const er = new Uint8Array(w * h); for (let y = 3; y < h - 3; y++) for (let x = 3; x < w - 3; x++) { let ok = 1; for (let dy = -3; dy <= 3 && ok; dy += 3) for (let dx = -3; dx <= 3; dx += 3) if (!m[(y + dy) * w + x + dx]) { ok = 0; break; } er[y * w + x] = ok; }
  const idx = []; for (let i = 0; i < w * h; i++) if (er[i]) idx.push(i);
  if (idx.length < 400) return null;
  const g = new Float32Array(w * h); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, gx = L[i + 1] - L[i - 1], gy = L[i + w] - L[i - w]; g[i] = Math.hypot(gx, gy) / 2; }
  const b1 = blur(L, w, h, 1), b3 = blur(L, w, h, 3), b9 = blur(L, w, h, 9);
  let mean = 0, fine = 0, mid = 0, coarse = 0, sat = [], hl = 0, flat = 0, edge = 0;
  for (const i of idx) { mean += L[i]; fine += Math.abs(L[i] - b1[i]); mid += Math.abs(b1[i] - b3[i]); coarse += Math.abs(b3[i] - b9[i]); const r = d[i * 3] / 255, gg = d[i * 3 + 1] / 255, b = d[i * 3 + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b); sat.push(mx ? (mx - mn) / mx : 0); if (L[i] > 0.92) hl++; if (g[i] < 0.012) flat++; if (g[i] > 0.06) edge++; }
  const n = idx.length; mean /= n; let sd = 0; for (const i of idx) sd += (L[i] - mean) ** 2; sd = Math.sqrt(sd / n);
  const lv = idx.map((i) => L[i]);
  // the outline's box, for the aspect
  let x0 = w, x1 = 0, y0 = h, y1 = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { area: +(m.reduce((a, b) => a + b, 0) / (w * h)).toFixed(3), aspect: +((y1 - y0 + 1) / (x1 - x0 + 1)).toFixed(2), lum: +mean.toFixed(3), lumSd: +sd.toFixed(3), p5: +pct(lv, 0.05).toFixed(3), p95: +pct(lv, 0.95).toFixed(3),
    sat: +(sat.reduce((a, b) => a + b, 0) / n).toFixed(3), sat90: +pct(sat, 0.9).toFixed(3), highlights: +(hl / n).toFixed(4), flat: +(flat / n).toFixed(3), edges: +(edge / n).toFixed(4),
    fineToMid: +(fine / mid).toFixed(3), midToCoarse: +(mid / coarse).toFixed(3), detail: +(fine / n * 100).toFixed(3) };
}
async function cut(it) {   // the image and its mask, cut to the crystal's box (5 percent margin) and brought to S pixels on the long side
  const big = await sharp(it.file).resize(640, 640, { fit: "inside" }).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const W = big.info.width, H = big.info.height, im = { d: big.data, w: W, h: H };
  let m; if (it.mask) { const mk = await sharp(it.mask).resize(W, H).removeAlpha().raw().toBuffer(); m = Uint8Array.from({ length: W * H }, (_, i) => (mk[i * 3] > 128 ? 1 : 0)); } else m = maskOfPhoto(im);
  let x0 = W, x1 = 0, y0 = H, y1 = 0, n = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m[y * W + x]) { n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const frac = n / (W * H), mg = Math.round(0.05 * Math.max(x1 - x0, y1 - y0)), l = Math.max(0, x0 - mg), t = Math.max(0, y0 - mg), cw = Math.min(W - l, x1 - x0 + 1 + 2 * mg), ch = Math.min(H - t, y1 - y0 + 1 + 2 * mg);
  const sub = (a, c) => { const o = new Uint8Array(cw * ch * c); for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) for (let k = 0; k < c; k++) o[(y * cw + x) * c + k] = a[((t + y) * W + l + x) * c + k]; return o; };
  const cd = sub(im.d, 3), cm = sub(m, 1);
  const rd = await sharp(cd, { raw: { width: cw, height: ch, channels: 3 } }).resize(S, S, { fit: "inside" }).raw().toBuffer({ resolveWithObject: true });
  const rm = await sharp(Buffer.from(cm.map((v) => v * 255)), { raw: { width: cw, height: ch, channels: 1 } }).resize(S, S, { fit: "inside" }).toColourspace("b-w").raw().toBuffer({ resolveWithObject: true });
  const rmd = rm.data, rmc = rm.info.channels;
  return { im: { d: rd.data, w: rd.info.width, h: rd.info.height }, m: Uint8Array.from({ length: rd.info.width * rd.info.height }, (_, i) => (rmd[i * rmc] > 128 ? 1 : 0)), frac };
}
const man = JSON.parse(readFileSync(process.argv[2], "utf8")), out = [];
for (const it of man) {
  const { im, m, frac } = await cut(it);
  if (!it.mask && (frac < 0.05 || frac > 0.7)) { out.push({ id: it.id, set: it.set, skipped: `mask fills ${frac.toFixed(2)}` }); continue; }
  out.push({ id: it.id, set: it.set, ...stats(im, m) });
}
console.log(JSON.stringify(out, null, 1));
