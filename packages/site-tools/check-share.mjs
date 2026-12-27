#!/usr/bin/env node
// Fails while a built page has no link-preview picture, or a bad one: every page needs og:image (an absolute https address on the
// page's own site), og:image:alt, og:image:width/height of 1200 x 630, og:image:type and twitter:card, and the address must point
// at a file in the build that is really that type and size, under 900 KB (Bluesky's card thumbnail limit is 1,000,000 bytes).
// A new page gets its picture from packages/site-tools/share (the build writes the tags); this is what notices when it did not.
//
//   node check-share.mjs <dir>
//
// Exit 1 if any page fails, 0 otherwise; 2 if <dir> is missing.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const MAX = 900_000;
const [dir] = process.argv.slice(2);
if (!dir || !existsSync(dir)) {
  console.error(`check-share: no such directory: ${dir}`);
  process.exit(2);
}

/** Type and size of a JPEG or PNG from its first bytes. */
export function imageInfo(buf) {
  if (buf.length > 24 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { type: "image/png", width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const m = buf[i + 1];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { type: "image/jpeg", height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  return null;
}

/** The content of each <meta property|name=… content=…> in the head, first one wins. */
function metas(html) {
  const out = {};
  for (const m of html.matchAll(/<meta\s+(?:property|name)="([^"]+)"\s+content="([^"]*)"/g)) out[m[1]] ??= m[2];
  return out;
}

function* pages(root) {
  for (const e of readdirSync(root, { withFileTypes: true })) {
    const p = join(root, e.name);
    if (e.isDirectory()) yield* pages(p);
    else if (e.name.endsWith(".html")) yield p;
  }
}

export function checkPage(html, dir) {
  const problems = [];
  const m = metas(html);
  // A bare redirect (Astro's own, no title of its own) is never shown as a card.
  if (!m["og:title"] && /<meta http-equiv="refresh"/i.test(html)) return problems;
  const url = m["og:image"];
  if (!url) return ["no og:image"];
  let u;
  try { u = new URL(url); } catch { return [`og:image is not an address: ${url}`]; }
  if (u.protocol !== "https:") problems.push("og:image is not https");
  // The picture lives on the site being built; the canonical may be another site's (a page that has moved), so the home page's address is the guide.
  const home = /<link rel="canonical" href="(https:\/\/[^/"]+)/.exec(readFileSync(join(dir, "index.html"), "utf8"))?.[1];
  if (home && u.origin !== home) problems.push(`og:image is on ${u.origin}, not ${home}`);
  if (!m["og:image:alt"]?.trim()) problems.push("no og:image:alt");
  if (m["og:image:width"] !== "1200" || m["og:image:height"] !== "630") problems.push("og:image:width/height are not 1200 and 630");
  if (m["twitter:card"] !== "summary_large_image") problems.push("twitter:card is not summary_large_image");
  if (m["twitter:image"] !== url) problems.push("twitter:image is not og:image");
  const file = join(dir, decodeURIComponent(u.pathname));
  if (!existsSync(file)) problems.push(`${u.pathname} is not in the build`);
  else {
    const buf = readFileSync(file);
    const info = imageInfo(buf);
    if (!info) problems.push(`${u.pathname} is not a JPEG or PNG`);
    else {
      if (info.width !== 1200 || info.height !== 630) problems.push(`${u.pathname} is ${info.width} x ${info.height}`);
      if (info.type !== m["og:image:type"]) problems.push(`og:image:type says ${m["og:image:type"]}, the file is ${info.type}`);
    }
    if (statSync(file).size > MAX) problems.push(`${u.pathname} is over ${MAX} bytes`);
  }
  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let bad = 0, count = 0;
  for (const file of pages(dir)) {
    count++;
    const problems = checkPage(readFileSync(file, "utf8"), dir);
    if (problems.length) { bad++; console.error(`${relative(dir, file)}: ${problems.join("; ")}`); }
  }
  if (bad) {
    console.error(`check-share: ${bad} of ${count} page(s) have no good link-preview picture`);
    process.exit(1);
  }
  console.log(`check-share: all ${count} page(s) have a link-preview picture`);
}
