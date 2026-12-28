// Sets up a blind look: real photographs and our pictures, cut to the same square, the same size and the same JPEG quality, metadata gone, under numbered names in random order.
// The key (which is which) is written apart, where the looker is not told to go.
//   node tools/wardian/blind.mjs <photographs> <ours> <out dir> <key.json> [--n 10] [--seed 1]
import sharp from "sharp";
import { readdirSync, mkdirSync, writeFileSync } from "node:fs";
const [A, B, out, keyFile, ...rest] = process.argv.slice(2), opt = (k, d) => { const i = rest.indexOf(`--${k}`); return i < 0 ? d : +rest[i + 1]; };
const n = opt("n", 10); let s = opt("seed", 1) >>> 0; const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const list = (d) => readdirSync(d).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).map((f) => `${d}/${f}`);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const real = shuffle(list(A)).slice(0, n).map((f) => ({ f, real: true })), ours = shuffle(list(B)).slice(0, n).map((f) => ({ f, real: false }));
const all = shuffle([...real, ...ours]); mkdirSync(out, { recursive: true });
const key = [];
for (let i = 0; i < all.length; i++) {
  const name = `picture-${String(i + 1).padStart(2, "0")}.jpg`, m = await sharp(all[i].f).metadata(), side = Math.min(m.width, m.height);
  await sharp(all[i].f).extract({ left: Math.floor((m.width - side) / 2), top: Math.floor((m.height - side) / 2), width: side, height: side }).resize(768, 768).removeAlpha().jpeg({ quality: 88 }).toFile(`${out}/${name}`);
  key.push({ name, real: all[i].real, source: all[i].f });
}
writeFileSync(keyFile, JSON.stringify(key, null, 1)); console.log("wrote", all.length, "pictures to", out);
