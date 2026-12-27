// Makes the still picture of each drawer: the engine run to the end with the lever left to drift, painted as the page paints it.
// The page shows these with scripts off and with reduced motion. Run from the repository root:
//   node tools/wardian/stills.mjs [id ...]
import { MINERALS, specimen, sigmaAt, progress } from "../../sites/apex/src/wardian/minerals.ts";
import { makeMap, paintCells, blit } from "../../sites/apex/src/wardian/paint.ts";
import sharp from "sharp";
import { fileURLToPath } from "node:url";

const out = fileURLToPath(new URL("../../sites/apex/src/wardian/art/", import.meta.url));
const only = process.argv.slice(2);
for (const m of MINERALS) {
  if (only.length && !only.includes(m.id)) continue;
  const c = specimen(m, 0);
  while (!c.still && c.t < 30000) {
    const pr = progress(m, c);
    if (pr >= 1) break;
    c.p.sigma = sigmaAt(m, pr);
    c.step();
  }
  const { W, H, map } = makeMap(m.kind, m.w, m.h, m.scale, m.stretch);
  const cells = new Uint32Array(c.n), px = new Uint32Array(W * H);
  paintCells(c, m.mat, cells, { stairs: m.stairs, light: [-0.7, -0.7], glow: 1 });
  blit(map, null, cells, px);
  await sharp(Buffer.from(px.buffer), { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 82, alphaQuality: 90 }).toFile(`${out}still-${m.id}.webp`);
  console.log(m.id, W, H, c.count);
}
