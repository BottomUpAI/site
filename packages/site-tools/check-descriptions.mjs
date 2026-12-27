#!/usr/bin/env node
// Fails a built page whose meta description is missing, shorter than three words, the same as its title, or over 200 characters
// (what a stranger sees under the link in a search result; see docs/descriptions.md).
//
//   node check-descriptions.mjs <dir>
//
// Exit 1 if any page fails, 0 otherwise; 2 if <dir> is missing.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

export const MAX = 200;
export const MIN_WORDS = 3;

const ENTITIES = { "&amp;": "&", "&quot;": '"', "&#39;": "'", "&#x27;": "'", "&lt;": "<", "&gt;": ">", "&nbsp;": " " };
const text = (s) => s.replace(/&(?:amp|quot|#39|#x27|lt|gt|nbsp);/g, (e) => ENTITIES[e]).trim();
const plain = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** What is wrong with a built page's description, as short sentences; [] when it is fine. */
export function problems(html) {
  // A redirect stub (a moved page's old address) is never read, only followed.
  if (/<meta\b[^>]*\bhttp-equiv="refresh"/i.test(html)) return [];
  const tag = /<meta\b[^>]*\bname="description"[^>]*>/.exec(html)?.[0];
  const raw = tag && /(?<![\w-])content=(?:"([^"]*)"|'([^']*)')/.exec(tag);
  if (!raw) return ["has no description"];
  const d = text(raw[1] ?? raw[2] ?? "");
  const out = [];
  if (d === "") return ["has an empty description"];
  const words = d.split(/\s+/).length;
  if (words < MIN_WORDS) out.push(`description is ${words === 1 ? "one word" : `only ${words} words`}: ${JSON.stringify(d)}`);
  if (d.length > MAX) out.push(`description is ${d.length} characters (the most is ${MAX})`);
  const title = text(/<title>([^<]*)<\/title>/.exec(html)?.[1] ?? "");
  const parts = title.split(" · ");
  const same = new Set([title, parts[0], parts.slice(0, -1).join(" · "), parts.slice(0, 2).join(" · ")].filter(Boolean).map(plain));
  if (same.has(plain(d))) out.push(`description repeats the title: ${JSON.stringify(d)}`);
  return out;
}

function* pages(root) {
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) yield* pages(path);
    else if (entry.name.endsWith(".html")) yield path;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dir] = process.argv.slice(2);
  if (!dir || !existsSync(dir)) {
    console.error(`check-descriptions: no such directory: ${dir}`);
    process.exit(2);
  }
  let bad = 0;
  let seen = 0;
  for (const file of pages(dir)) {
    seen += 1;
    for (const p of problems(readFileSync(file, "utf8"))) {
      console.error(`check-descriptions: ${relative(dir, file)} ${p}`);
      bad += 1;
    }
  }
  if (seen === 0) {
    console.error(`check-descriptions: no pages in ${dir}`);
    process.exit(2);
  }
  process.exit(bad > 0 ? 1 : 0);
}
