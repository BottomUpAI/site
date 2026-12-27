// The cuts a page can use: their built addresses (Vite hashes the files; only a page that uses one fetches it) and their sizes, read from the file's own header.
import { readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import type { Cuts } from "./render";

const urls = import.meta.glob("./cuts/*.webp", { eager: true, query: "?url", import: "default" }) as Record<string, string>;

/** Width and height of a lossless WebP (what the newsroom's make_cuts.py writes), read from its header. */
export function webpSize(b: Uint8Array): { w: number; h: number } {
  const s = (a: number, z: number) => String.fromCharCode(...b.slice(a, z));
  if (s(0, 4) !== "RIFF" || s(8, 12) !== "WEBP" || s(12, 16) !== "VP8L" || b[20] !== 0x2f) throw new Error("not a lossless WebP");
  const bits = b[21]! | (b[22]! << 8) | (b[23]! << 16) | (b[24]! << 24);
  return { w: (bits & 0x3fff) + 1, h: ((bits >>> 14) & 0x3fff) + 1 };
}

/** Every cut in src/paper/cuts/ (his engraved picture, sailor.webp, is there only once it has been added). */
export function cutFiles(): Cuts {
  return Object.fromEntries(Object.entries(urls).map(([file, src]) => {
    const name = basename(file, ".webp");
    try { return [name, { src, ...webpSize(readFileSync(resolve("src/paper/cuts", `${name}.webp`))) }]; } catch (err) { throw new Error(`${file}: ${(err as Error).message}`); }
  }));
}
