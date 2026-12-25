// No title, name or heading on any site may break inside a word when that word could fit on a line at a readable
// size (12 px). Runs on every page of the built sites at 320, 360, 390 and 430 px, with the real titles.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

const SITES = [
  { name: "apex", port: 4331 },
  { name: "blog", port: 4332 },
  { name: "wiki", port: 4333 },
  { name: "notebooks", port: 4334 },
];
const WIDTHS = [320, 360, 390, 430];
const MIN_PX = 12;

function pagesOf(dist: string, dir = ""): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(join(dist, dir))) {
    const rel = join(dir, entry);
    if (statSync(join(dist, rel)).isDirectory()) out.push(...pagesOf(dist, rel));
    else if (entry === "index.html" && !/http-equiv="?refresh/i.test(readFileSync(join(dist, rel), "utf8"))) out.push(`/${dir}${dir === "" ? "" : "/"}`);
  }
  return out;
}

// Runs in the page: every word of every text in a title-like element (headings, plates, cards, spines, figures) that the browser broke across lines although it fits.
function brokenWords(minPx: number): string[] {
  const TITLE = "h1,h2,h3,h4,h5,h6,figcaption,[class*=figure],[class*=stat],[class*=tally],[class*=title],[class*=name],[class*=spine],[class*=plate],[class*=card],[class*=head],[class*=bk-]";
  const bad = new Set<string>();
  const probe = document.createElement("span");
  probe.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;left:-9999px;top:0";
  document.body.append(probe);
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const el = node.parentElement;
    if (el === null || !el.closest(TITLE) || el.closest("script,style,noscript,pre,code,svg,[hidden]")) continue;
    // Inside a closed <details> (a data table behind "Table") nothing is on screen.
    const closed = el.closest("details:not([open])");
    if (closed !== null && !el.closest("summary")) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none" || el.getClientRects().length === 0) continue;
    const text = node.textContent ?? "";
    const vertical = !cs.writingMode.startsWith("horizontal");
    // A word is a run without spaces or hyphens: breaking after a hyphen is a fair break.
    for (const m of text.matchAll(/[^\s\-\u2010-\u2015\/]{3,}/g)) {
      const r = document.createRange();
      r.setStart(node, m.index ?? 0);
      r.setEnd(node, (m.index ?? 0) + m[0].length);
      const lines = new Set([...r.getClientRects()].filter((q) => q.width > 0.5 && q.height > 0.5).map((q) => Math.round(vertical ? q.left : q.top)));
      // Letters on one line sit at the same top; allow 3 px for inline-block sub/superscripts.
      const spread = [...lines].sort((a, b) => a - b).filter((v, i, all) => i === 0 || v - all[i - 1]! > 3);
      if (spread.length < 2) continue;
      // Could it fit whole at minPx? Natural width at the font's size, scaled down, against the room its box has.
      probe.style.font = cs.font;
      probe.style.letterSpacing = cs.letterSpacing;
      probe.style.textTransform = cs.textTransform;
      probe.style.writingMode = "horizontal-tb";
      probe.textContent = m[0];
      const natural = probe.getBoundingClientRect().width;
      let blk: Element = el;
      while (getComputedStyle(blk).display === "inline" && blk.parentElement !== null) blk = blk.parentElement;
      const box = blk.getBoundingClientRect();
      const pad = (k: string) => parseFloat(cs.getPropertyValue(k)) || 0;
      const room = vertical ? box.height - pad("padding-top") - pad("padding-bottom") : box.width - pad("padding-left") - pad("padding-right");
      const size = parseFloat(cs.fontSize);
      if (natural * Math.min(1, minPx / size) <= room + 0.5) {
        bad.add(`${m[0]} (${el.tagName.toLowerCase()}.${el.className.toString().split(" ")[0] ?? ""}, ${Math.round(natural)}px word, ${Math.round(room)}px room, ${size}px type)`);
      }
    }
  }
  probe.remove();
  return [...bad];
}

for (const site of SITES) {
  test(`${site.name}: no title breaks inside a word (320, 360, 390, 430)`, async ({ page }) => {
    const paths = pagesOf(join(import.meta.dirname, "../../sites", site.name, "dist"));
    expect(paths.length, "the site is built").toBeGreaterThan(0);
    const found: string[] = [];
    for (const path of paths) {
      await page.setViewportSize({ width: WIDTHS[0]!, height: 800 });
      await page.goto(`http://localhost:${site.port}${path}`, { waitUntil: "load" });
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 800 });
        for (const w of await page.evaluate(brokenWords, MIN_PX)) found.push(`${path} @${width}: ${w}`);
      }
    }
    expect(found).toEqual([]);
  });
}
