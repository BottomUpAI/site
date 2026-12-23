#!/usr/bin/env node
// Fails while a built page has a hover or focus card but not the cards script,
// which is what lets Escape close it (WCAG 1.4.13; packages/ui/src/cards.ts).
// A page with cards uses <Cards /> (packages/ui/src/Cards.astro); this catches
// the page that renders a turn, an inline quote, a check mark or the grid of
// days without it. Pages with no card are left alone, so they stay at no script
// (the blog's and the wiki's article pages load it for their turns, always).
//
//   node check-cards.mjs <dir>
//
// Exit 1 if a page has a card and no cards script, 0 otherwise; 2 if <dir> is missing.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

/** A mark that has a card: any element named by `aria-describedby` and followed by a `.card` (home's cells, dots and lights, the timeline's dots), an inline quote, a check mark, a day's link square (the unlinked glyph has no card), or a turn with its card. */
const CARD_MARK = /<[a-z]+\b[^>]*\baria-describedby="[^"]+"[^>]*>(?:\s*<\/[a-z]+>)?\s*<span\b[^>]*\bclass="card"|<[a-z]+\b[^>]*\bclass="[^"]*\b(?:said-inline|check-mark)\b|<a\b[^>]*\bclass="[^"]*\bday-sq\b|<div\b[^>]*\bclass="turn\b[^"]*"[^>]*>\s*<span\b[^>]*\bclass="rail"[^>]*>[\s\S]{0,300}?<span\b[^>]*\bclass="card"/;
/** The script Cards.astro makes, as an external file. */
const CARDS_SCRIPT = /<script\b[^>]*\bsrc="[^"]*\/Cards\.astro_astro_type_script[^"]*\.js"/;

const [dir] = process.argv.slice(2);
if (!dir || !existsSync(dir)) {
  console.error(`check-cards: no such directory: ${dir}`);
  process.exit(2);
}

function* pages(root) {
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) yield* pages(path);
    else if (entry.name.endsWith(".html")) yield path;
  }
}

const bad = [];
for (const file of pages(dir)) {
  const html = readFileSync(file, "utf8");
  if (CARD_MARK.test(html) && !CARDS_SCRIPT.test(html)) bad.push(relative(dir, file));
}
for (const page of bad) console.error(`check-cards: ${page} has a card and no cards script (use <Cards /> from @bottomuplabs/ui/Cards.astro)`);
process.exit(bad.length > 0 ? 1 : 0);
