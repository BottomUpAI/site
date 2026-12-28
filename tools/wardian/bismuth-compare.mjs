// Numbers that can be measured on a photograph and on one of our pictures alike, so the two can be set side by side.
//   node tools/wardian/bismuth-compare.mjs <dir of photographs> <dir of ours> [out.json]
// Each picture is cut to the middle 70 percent, scaled to 384 pixels, and the specimen is taken to be where the picture is textured (local gradient well above the
// smooth background's), which is true of a hopper's stairs and of nothing behind it. Measures, over that region:
//   sat      mean saturation (HSV)           hueH   entropy of the hue (12 bins, 0 to 1 of the most possible), saturated pixels only
//   dark     share of pixels with value < 0.15   bright  share with value > 0.85    lstd  standard deviation of luminance
//   four     four-fold order of the edge directions: |sum w exp(4 i theta)| / sum w (1: all edges along two perpendicular lines; 0: no preferred direction)
//   smooth   among adjacent saturated pixel pairs, the share whose hue differs by less than 0.02 (colour that changes gradually, not in jumps)
//   beta     slope of the luminance power spectrum, radially averaged (an image of stairs is steeper or flatter than a smooth one)
//   edge     mean gradient magnitude over the region (how fine the structure is)
import sharp from "sharp";
import { readdirSync, writeFileSync } from "node:fs";
const S = 384, files = (d) => readdirSync(d).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).map((f) => `${d}/${f}`);
const hsv = (r, g, b) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d > 0) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h / 6, mx ? d / mx : 0, mx]; };
function fft(re, im, inv) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = (2 * Math.PI / len) * (inv ? -1 : 1), wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const u = i + k, v = u + len / 2, xr = re[v] * cr - im[v] * ci, xi = re[v] * ci + im[v] * cr; re[v] = re[u] - xr; im[v] = im[u] - xi; re[u] += xr; im[u] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } } }
async function measure(file) {
  const m = await sharp(file).metadata(), w0 = m.width, h0 = m.height, cw = Math.round(w0 * 0.7), ch = Math.round(h0 * 0.7);
  const { data } = await sharp(file).extract({ left: Math.round(w0 * 0.15), top: Math.round(h0 * 0.15), width: cw, height: ch }).resize(S, S, { fit: "cover" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const L = new Float32Array(S * S), px = new Float32Array(S * S * 3); for (let i = 0; i < S * S; i++) { for (let k = 0; k < 3; k++) px[i * 3 + k] = data[i * 3 + k] / 255; L[i] = 0.2126 * px[i * 3] + 0.7152 * px[i * 3 + 1] + 0.0722 * px[i * 3 + 2]; }
  const gx = new Float32Array(S * S), gy = new Float32Array(S * S), gm = new Float32Array(S * S);
  for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) { const i = y * S + x; gx[i] = (L[i + 1] - L[i - 1]) * 0.5; gy[i] = (L[i + S] - L[i - S]) * 0.5; gm[i] = Math.hypot(gx[i], gy[i]); }
  const bl = new Float32Array(S * S); for (let y = 3; y < S - 3; y++) for (let x = 3; x < S - 3; x++) { let a = 0; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) a += gm[(y + dy) * S + x + dx]; bl[y * S + x] = a / 49; }
  const fg = new Uint8Array(S * S); let nfg = 0; for (let i = 0; i < S * S; i++) if (bl[i] > 0.012) { fg[i] = 1; nfg++; }
  if (nfg < 2000) return null;
  let sat = 0, dark = 0, bright = 0, lm = 0, lm2 = 0, edge = 0; const hist = new Float64Array(12); let nh = 0, c4r = 0, c4i = 0, wsum = 0, sm = 0, smn = 0;
  const hue = new Float32Array(S * S).fill(-1);
  for (let i = 0; i < S * S; i++) if (fg[i]) {
    const [h, s, v] = hsv(px[i * 3], px[i * 3 + 1], px[i * 3 + 2]); sat += s; if (v < 0.15) dark++; if (v > 0.85) bright++; lm += L[i]; lm2 += L[i] * L[i]; edge += gm[i];
    if (s > 0.2 && v > 0.15) { hist[Math.min(11, Math.floor(h * 12))]++; nh++; hue[i] = h; }
    const th = Math.atan2(gy[i], gx[i]); c4r += gm[i] * Math.cos(4 * th); c4i += gm[i] * Math.sin(4 * th); wsum += gm[i];
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S - 1; x++) { const i = y * S + x; if (hue[i] >= 0 && hue[i + 1] >= 0) { smn++; let d = Math.abs(hue[i] - hue[i + 1]); d = Math.min(d, 1 - d); if (d < 0.02) sm++; } }
  let ent = 0; for (const c of hist) if (c) ent -= (c / nh) * Math.log(c / nh); ent /= Math.log(12);
  // power spectrum of the middle 256 x 256, Hann window
  const n = 256, re = new Float64Array(n * n), im = new Float64Array(n * n), o = (S - n) / 2; let mean = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) mean += L[(y + o) * S + x + o]; mean /= n * n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) re[y * n + x] = (L[(y + o) * S + x + o] - mean) * (0.5 - 0.5 * Math.cos(2 * Math.PI * x / n)) * (0.5 - 0.5 * Math.cos(2 * Math.PI * y / n));
  for (let y = 0; y < n; y++) { const r = re.subarray(y * n, y * n + n), q = im.subarray(y * n, y * n + n); fft(r, q, false); }
  for (let x = 0; x < n; x++) { const r = new Float64Array(n), q = new Float64Array(n); for (let y = 0; y < n; y++) { r[y] = re[y * n + x]; q[y] = im[y * n + x]; } fft(r, q, false); for (let y = 0; y < n; y++) { re[y * n + x] = r[y]; im[y * n + x] = q[y]; } }
  const rad = new Float64Array(n / 2), cnt = new Float64Array(n / 2); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const fy = y < n / 2 ? y : y - n, fx = x < n / 2 ? x : x - n, r = Math.round(Math.hypot(fx, fy)); if (r >= 1 && r < n / 2) { rad[r] += re[y * n + x] ** 2 + im[y * n + x] ** 2; cnt[r]++; } }
  let sx = 0, sy = 0, sxx = 0, sxy = 0, k = 0; for (let r = 4; r < 100; r++) { const lx = Math.log(r), ly = Math.log(rad[r] / cnt[r]); sx += lx; sy += ly; sxx += lx * lx; sxy += lx * ly; k++; }
  const beta = -(k * sxy - sx * sy) / (k * sxx - sx * sx);
  return { sat: sat / nfg, hueH: ent, dark: dark / nfg, bright: bright / nfg, lstd: Math.sqrt(lm2 / nfg - (lm / nfg) ** 2), four: Math.hypot(c4r, c4i) / wsum, smooth: smn ? sm / smn : 0, beta, edge: edge / nfg, fg: nfg / (S * S) };
}
const [dirA, dirB, out] = process.argv.slice(2), A = [], B = [];
for (const f of files(dirA)) { const m = await measure(f); if (m) A.push({ f, ...m }); }
for (const f of files(dirB)) { const m = await measure(f); if (m) B.push({ f, ...m }); }
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const ks = (a, b) => { const all = [...new Set([...a, ...b])].sort((x, y) => x - y); let d = 0; for (const v of all) d = Math.max(d, Math.abs(a.filter((x) => x <= v).length / a.length - b.filter((x) => x <= v).length / b.length)); return d; };
const keys = ["sat", "hueH", "dark", "bright", "lstd", "four", "smooth", "beta", "edge"];
console.log(`photographs ${A.length}, ours ${B.length}; median [quartiles] and the Kolmogorov-Smirnov distance (0 same, 1 never overlap)`);
const rows = {};
for (const k of keys) { const a = A.map((x) => x[k]), b = B.map((x) => x[k]); rows[k] = { real: [q(a, 0.25), q(a, 0.5), q(a, 0.75)], ours: [q(b, 0.25), q(b, 0.5), q(b, 0.75)], ks: ks(a, b) }; console.log(k.padEnd(7), "real", rows[k].real.map((v) => v.toFixed(3)).join(" "), "| ours", rows[k].ours.map((v) => v.toFixed(3)).join(" "), "| KS", rows[k].ks.toFixed(2)); }
if (out) writeFileSync(out, JSON.stringify({ A, B, rows }, null, 1));
