// usage: node tools/art-means.mts : the mean colour of each wave row's painted board (its opaque pixels in the 10 u under the crest), for lib/depth-light.ts ART.
import sharp from "sharp";
import { ROWS, ROW_W } from "../src/lib/stage.ts";
const out: number[][] = [];
for (const [k, r] of ROWS.entries()) {
  const depth = Math.min(10, Math.max(3, r.top - (ROWS[k + 1]?.top ?? 0)));
  const { data, info } = await sharp(new URL(`../src/stage/art/${r.art}-s.webp`, import.meta.url).pathname).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const rows = Math.round((depth * info.width) / ROW_W);
  const s = [0, 0, 0];
  let n = 0;
  for (let y = 0; y < Math.min(rows, info.height); y++) for (let x = 0; x < info.width; x++) {
    const o = (y * info.width + x) * 4;
    if (data[o + 3]! < 128) continue;
    for (let k = 0; k < 3; k++) s[k]! += data[o + k]!;
    n++;
  }
  out.push(s.map((v) => Math.round(v / n)));
}
console.log(JSON.stringify(out));
