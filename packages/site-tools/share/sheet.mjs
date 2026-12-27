#!/usr/bin/env node
// A contact sheet of the pictures in built sites: one of each distinct card, labelled with its file, at the size given.
//
//   node sheet.mjs <out.jpg> <cell-width> <columns> <dist>...
//
// Cell width 350 is what a phone shows a card at; 600 is for reading the lettering.
import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const sharp = createRequire(import.meta.url)("sharp");
const [out, cell, cols, ...dists] = process.argv.slice(2);
const cw = Number(cell), ch = Math.round((cw * 630) / 1200), C = Number(cols), label = cw >= 500 ? 22 : 0, gap = 6;
const files = dists.flatMap((d) => readdirSync(join(d, "share")).sort().map((f) => ({ d, f, site: join(d, "..").split("/").pop() })));
const rows = Math.ceil(files.length / C);
const esc = (s) => s.replace(/[&<]/g, "");
const comps = [];
for (let i = 0; i < files.length; i++) {
  const x = (i % C) * (cw + gap) + gap, y = Math.floor(i / C) * (ch + label + gap) + gap;
  comps.push({ input: await sharp(join(files[i].d, "share", files[i].f)).resize(cw, ch).toBuffer(), left: x, top: y });
  if (label) comps.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${cw}" height="${label}"><text x="2" y="15" font-size="13" fill="#ddd" font-family="sans-serif">${esc(files[i].site)}: ${esc(files[i].f.replace(/\.[0-9a-f]{8}\.jpg$/, ""))}</text></svg>`), left: x, top: y + ch });
}
await sharp({ create: { width: C * (cw + gap) + gap, height: rows * (ch + label + gap) + gap, channels: 3, background: "#1c1a18" } }).composite(comps).jpeg({ quality: 85 }).toFile(out);
console.log(`${files.length} pictures -> ${out}`);
