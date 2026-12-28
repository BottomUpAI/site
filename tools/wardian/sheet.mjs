import sharp from "sharp"; import { readdirSync } from "node:fs";
const [dir, out, cols, tile, ...pick] = process.argv.slice(2); const C = +cols, T = +tile;
const files = (pick.length ? pick : readdirSync(dir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f))).slice(0, 40);
const rows = Math.ceil(files.length / C), tiles = await Promise.all(files.map(async (f, i) => ({ input: await sharp(`${dir}/${f}`).resize(T, T, { fit: "cover" }).toBuffer(), left: (i % C) * T, top: Math.floor(i / C) * T })));
await sharp({ create: { width: C * T, height: rows * T, channels: 3, background: "#000" } }).composite(tiles).jpeg({ quality: 82 }).toFile(out);
console.log(files.map((f, i) => i + ":" + f).join(" "));
