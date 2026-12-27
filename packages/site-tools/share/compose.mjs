// Draws one 1200 x 630 link-preview picture from a spec (see rules.mjs):
// painted boards from the repo, laid out on a stage, and a name set large as a painted sign.
// No browser, no network, no clock: the same spec gives the same bytes on the same sharp.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { create as openFont } from "fontkitten";

const require = createRequire(import.meta.url);
const sharp = require("sharp");

export const W = 1200;
const FALLBACK_BG = "sites/apex/src/stage/art/sky-night-l.webp";
export const H = 630;
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

// The site's display face (Fraunces, the Latin subset the pages load), read from the package the site already ships.
const FONT = require.resolve("@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2");
const font = openFont(readFileSync(FONT));

/** The text with every character the font lacks left out (a name in another script would be boxes); empty if none is left. */
export function printable(text) {
  return [...text].filter((ch) => font.glyphForCodePoint(ch.codePointAt(0)).id !== 0 || /\s/.test(ch)).join("").replace(/\s+/g, " ").trim();
}

/** One line of lettering as an SVG path in a box of the font's own units, scaled to `size` px tall caps+. */
function line(text, size, tracking = 0.012) {
  const k = size / font.unitsPerEm;
  let x = 0;
  const parts = [];
  for (const ch of text) {
    const g = font.glyphForCodePoint(ch.codePointAt(0));
    parts.push(`<path transform="translate(${(x * k).toFixed(1)} 0) scale(${k} ${-k})" d="${g.path.toSVG()}"/>`);
    x += g.advanceWidth + tracking * font.unitsPerEm;
  }
  return { svg: parts.join(""), width: (x - tracking * font.unitsPerEm) * k };
}

/** The words broken into lines no wider than `maxW` at `size`, or null if that takes more than `maxLines` (or a word is too wide). */
function wrap(words, size, maxW, maxLines, maxH = 430) {
  const lines = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (cur && line(t, size).width > maxW) { lines.push(cur); cur = w; } else cur = t;
  }
  lines.push(cur);
  // The block must also stay in the space under the kicker and above the foot of the card.
  return lines.length <= maxLines && size * 0.7 + (lines.length - 1) * size * 1.02 <= maxH && lines.every((l) => line(l, size).width <= maxW) ? lines : null;
}

/** Break a name into at most `maxLines` lines no wider than `maxW`, as large as fits (between `max` and `min` px); a name too long
 *  for the smallest size is cut where it fits and ends in an ellipsis. */
export function layoutName(text, maxW, { max = 150, min = 58, maxLines = 4 } = {}) {
  const words = text.split(/\s+/).filter(Boolean);
  for (let size = max; size >= min; size -= 4) {
    const lines = wrap(words, size, maxW, maxLines);
    if (lines) return { size, lines };
  }
  // The longest start of the name that fits (fitting is monotone in length, so search for it).
  const all = words.join(" ");
  let lo = 1, hi = all.length, best = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const lines = wrap(`${all.slice(0, mid).trimEnd()}…`.split(" "), min, maxW, maxLines);
    if (lines) { best = lines; lo = mid + 1; } else hi = mid - 1;
  }
  if (best) return { size: min, lines: best };
  return { size: min, lines: [text.slice(0, 1)] };
}

const GOLD = `<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbe9a6"/><stop offset=".45" stop-color="#e3b650"/><stop offset=".55" stop-color="#c88f30"/><stop offset="1" stop-color="#9c6420"/></linearGradient>`;

/** The name as a painted sign: gold on an ink outline. `at` is the baseline-left of the first line (or the middle, with align "center"). */
function nameSvg(text, { x, y, maxW, align = "left", max, min }) {
  const { size, lines } = layoutName(printable(text).slice(0, 160) || "Bottom-Up Labs", maxW, { max, min });
  const lead = size * 1.02;
  // `y` is the middle of the block of lines (cap height about .7 of the size).
  const top = y - ((lines.length - 1) * lead + size * 0.7) / 2 + size * 0.7;
  const out = lines.map((l, i) => {
    const { svg, width } = line(l, size);
    const dx = align === "center" ? x - width / 2 : x;
    return `<g transform="translate(${dx.toFixed(1)} ${(top + i * lead).toFixed(1)})">${svg}</g>`;
  }).join("");
  const sw = size * 0.035;
  return {
    height: size + (lines.length - 1) * lead,
    svg: `<g filter="url(#sh)"><g fill="#160d06" stroke="#160d06" stroke-width="${(sw + size * 0.12).toFixed(1)}" stroke-linejoin="round">${out}</g></g>` +
         `<g fill="url(#g)" stroke="url(#g)" stroke-width="${sw.toFixed(1)}" stroke-linejoin="round">${out}</g>`,
  };
}

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const cache = new Map();
/** A board from the repo (path from the repo root), sized by `w` or `h` (or cover-cropped to w x h with `cover`), as raw pixels. */
async function board(file, { w, h, cover, flop, rotate, opacity, tint }) {
  const key = JSON.stringify([file, w, h, cover, flop, rotate, opacity, tint]);
  if (cache.has(key)) return cache.get(key);
  let img = sharp(ROOT + file).ensureAlpha();
  if (cover) img = img.resize(w, h, { fit: "cover", position: "centre" });
  else img = img.resize(w ? Math.round(w) : null, h ? Math.round(h) : null);
  if (flop) img = img.flop();
  if (tint) img = img.modulate(tint);
  if (rotate) img = img.rotate(rotate, { background: { r: 0, g: 0, b: 0, alpha: 0 } });
  let buf = await img.png().toBuffer();
  if (opacity != null && opacity < 1) buf = await sharp(buf).composite([{ input: Buffer.from([0, 0, 0, Math.round(opacity * 255)]), raw: { width: 1, height: 1, channels: 4 }, tile: true, blend: "dest-in" }]).png().toBuffer();
  const meta = await sharp(buf).metadata();
  const res = { buf, w: meta.width, h: meta.height };
  cache.set(key, res);
  return res;
}

/**
 * spec = { bg: file, bgTint?, layers: [{ file, x, y, w|h, anchor?: "c"|"b"|"br"..., flop, rotate, opacity }],
 *          scrim?: "left"|"bottom"|"none", name?: { text, x, y, maxW, align, max, min }, kicker?: string }
 * Returns a progressive JPEG buffer.
 */
export async function renderCard(spec) {
  const comps = [];
  // A picture that is not there (a new play with no poster yet) is left out; the card is still made.
  const there = (f) => existsSync(ROOT + f);
  const bg = await board(there(spec.bg) ? spec.bg : FALLBACK_BG, { w: W, h: H, cover: true, tint: spec.bgTint });
  for (const l of (spec.layers ?? []).filter((l) => there(l.file))) {
    const b = await board(l.file, l);
    const a = l.anchor ?? "tl";
    const left = Math.round(l.x - (a.includes("c") ? b.w / 2 : a.includes("r") ? b.w : 0));
    const top = Math.round(l.y - (a.includes("m") ? b.h / 2 : a.includes("b") ? b.h : 0));
    // sharp refuses a layer that hangs over the edge: crop what hangs.
    const cl = Math.max(0, -left), ct = Math.max(0, -top);
    const cw = Math.min(b.w - cl, W - Math.max(0, left)), ch = Math.min(b.h - ct, H - Math.max(0, top));
    if (cw <= 0 || ch <= 0) continue;
    const input = cl || ct || cw < b.w || ch < b.h ? await sharp(b.buf).extract({ left: cl, top: ct, width: cw, height: ch }).png().toBuffer() : b.buf;
    comps.push({ input, left: Math.max(0, left), top: Math.max(0, top) });
  }
  let overlay = `<defs>${GOLD}<filter id="sh" x="-5%" y="-10%" width="110%" height="130%"><feGaussianBlur in="SourceAlpha" stdDeviation="6"/><feOffset dy="6"/><feComponentTransfer><feFuncA type="linear" slope=".7"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>` +
    `<linearGradient id="sl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0a0706" stop-opacity=".88"/><stop offset=".55" stop-color="#0a0706" stop-opacity=".55"/><stop offset="1" stop-color="#0a0706" stop-opacity="0"/></linearGradient>` +
    `<linearGradient id="sb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0706" stop-opacity="0"/><stop offset="1" stop-color="#0a0706" stop-opacity=".85"/></linearGradient>` +
    `<radialGradient id="vg" cx=".5" cy=".5" r=".75"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient></defs>`;
  // The scrim goes over the art and under the lettering.
  const scrim = spec.scrim ?? "left";
  const under = scrim === "left" ? `<rect width="${W}" height="${H}" fill="url(#sl)"/>` : scrim === "bottom" ? `<rect width="${W}" height="${H}" fill="url(#sb)"/>` : "";
  const parts = [];
  if (spec.name) {
    const n = nameSvg(spec.name.text, spec.name);
    parts.push(n.svg);
  }
  if (spec.kicker) {
    const k = spec.kickerAt ?? { x: 64, y: 96 };
    const { svg } = line(spec.kicker.toUpperCase(), 40, 0.14);
    parts.push(`<g transform="translate(${k.x} ${k.y})" fill="#f0e2bd" opacity=".92">${svg}</g>`);
  }
  const vignette = `<rect width="${W}" height="${H}" fill="url(#vg)"/>`;
  const base = await sharp(bg.buf).flatten({ background: "#0d0a08" }).toBuffer();
  const svgOf = (body) => ({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${overlay}${body}</svg>`) });
  const out = await sharp(base)
    .composite([...comps, svgOf(under + vignette), svgOf(parts.join(""))])
    .jpeg({ quality: 80, progressive: true, mozjpeg: true, chromaSubsampling: "4:2:0" })
    .toBuffer();
  return out;
}

/** What a picture is made of: the spec, the bytes of every board and of the lettering's font, this file and sharp's version. Anything else changing cannot change the picture. */
const hashes = new Map();
const hashOf = (path) => {
  if (!hashes.has(path)) hashes.set(path, existsSync(path) ? createHash("sha256").update(readFileSync(path)).digest("hex") : "none");
  return hashes.get(path);
};
export function cardKey(spec) {
  const files = [spec.bg, FALLBACK_BG, ...(spec.layers ?? []).map((l) => l.file)].map((f) => hashOf(ROOT + f));
  return createHash("sha256").update(JSON.stringify([spec, files, hashOf(FONT), hashOf(fileURLToPath(import.meta.url)), sharp.versions])).digest("hex");
}
export const CACHE = join(ROOT, "node_modules/.cache/share-cards");
/** renderCard, or the same bytes kept from an earlier build in this checkout (the unit tests build the site a dozen times). */
export async function drawCard(spec, dir = CACHE) {
  const file = join(dir, `${cardKey(spec)}.jpg`);
  if (existsSync(file)) return readFileSync(file);
  const jpg = await renderCard(spec);
  mkdirSync(dir, { recursive: true });
  const part = `${file}.${process.pid}`;                  // two builds at once: each writes its own, and the last rename wins with the same bytes
  writeFileSync(part, jpg);
  renameSync(part, file);
  return jpg;
}
export { esc };
