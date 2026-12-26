// recompress.mjs: make the shipped boards in ../art lighter without a visible change (Dec 26; compared at 3x on a phone, see the lead's notes).
//   node recompress.mjs alpha NAME-T [...]          keep the colour bitstream (VP8) byte for byte, re-encode only the alpha plane at alphaQuality 70
//                                                    (16 levels; 0 and 255 kept exactly; the boards' soft rims and the 252..254 noise inside sign and tab collapse)
//   node recompress.mjs size NAME WIDTH [q]          remake NAME-s at WIDTH from NAME-l (lanczos3), webp q (80) alphaQuality 70 smartSubsample effort 6.
//                                                    Only where NAME-s is wider than 3x of its widest draw on the small tier (6.4 px a u: 19.2 * w px).
//   node recompress.mjs recolour NAME-T q            re-encode the whole picture at q (alphaQuality 70, smartSubsample): for boards first saved at ~q90.
// Run from this folder. Applied Dec 26: alpha to every cut-out (both tiers); size wake 504, bow-wave 272, sailor-held 128; recolour tab-s 80, sun-s 85, moon-s 85.
import sharp from "sharp";
import { readFileSync, writeFileSync } from "node:fs";
const ART = new URL("../art/", import.meta.url).pathname;
const [mode, ...a] = process.argv.slice(2);
const chunks = (b) => { const r = []; for (let i = 12; i < b.length; ) { const t = b.toString("latin1", i, i + 4), n = b.readUInt32LE(i + 4); r.push({ t, d: b.subarray(i + 8, i + 8 + n) }); i += 8 + n + (n & 1); } return r; };
const riff = (cs) => { const body = []; for (const c of cs) { const h = Buffer.alloc(8); h.write(c.t, 0, "latin1"); h.writeUInt32LE(c.d.length, 4); body.push(h, c.d); if (c.d.length & 1) body.push(Buffer.alloc(1)); } const p = Buffer.concat(body), hd = Buffer.alloc(12); hd.write("RIFF", 0); hd.writeUInt32LE(p.length + 4, 4); hd.write("WEBP", 8); return Buffer.concat([hd, p]); };
const save = (f, b) => { const before = readFileSync(f).length; writeFileSync(f, b); console.log(f.split("/").pop(), before, "->", b.length); };
if (mode === "alpha") for (const n of a) {
  const f = `${ART}${n}.webp`, src = readFileSync(f), C = chunks(src);
  if (!C.some((c) => c.t === "ALPH")) { console.log(n, "has no alpha"); continue; }
  const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const A = chunks(await sharp(data, { raw: info }).webp({ quality: 50, alphaQuality: 70, effort: 6 }).toBuffer()).find((c) => c.t === "ALPH");
  const out = riff(C.map((c) => (c.t === "ALPH" ? A : c)));
  if (out.length < src.length) save(f, out);
} else if (mode === "size") {
  const [n, w, q = "80"] = a, l = `${ART}${n}-l.webp`, m = await sharp(l).metadata();
  save(`${ART}${n}-s.webp`, await sharp(l).resize(+w, Math.round((m.height * +w) / m.width), { kernel: "lanczos3", fit: "fill" }).webp({ quality: +q, alphaQuality: 70, smartSubsample: true, effort: 6 }).toBuffer());
} else if (mode === "recolour") {
  const [n, q] = a, f = `${ART}${n}.webp`;
  save(f, await sharp(readFileSync(f)).webp({ quality: +q, alphaQuality: 70, smartSubsample: true, effort: 6 }).toBuffer());
} else console.log("usage: node recompress.mjs alpha NAME-T... | size NAME WIDTH [q] | recolour NAME-T q");
