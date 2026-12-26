#!/usr/bin/env node
// Takes the finished weather-print page (one self-contained file, about 1.2 MB: code, the saved day and the outlines inline) and
// makes the site's copy of it, for /research/weather-map/:
//
//   node tools/weather-map/ingest.mjs <path to single.html>
//
//   - the saved day and the outlines become src/research/weather-map/{day,geo}.json: the bundler gives each a hashed name under
//     /_astro/ (cached for a year) and the script fetches them, after the page has painted;
//   - the script becomes src/research/weather-map/page.js, bundled into /_astro/ (the CSP allows no inline script). Its `?live`
//     mode, where the browser itself asks api.weather.gov, is cut out here: the site's page never calls a weather service. The
//     feed files (today.json, feed-status.json) are read from one place, FEED in src/research/weather-map/feed.ts; with no file
//     there the page falls back to the saved day, as the prototype's loadDay does. The page is always "set into a longer page"
//     (its ?embed mode), its marks (data-ready, data-stale, ...) go on the page's own .wm element, and the arrow and page keys
//     turn sheets only while the sheet's controls have the focus, so they still scroll the site's page;
//   - the style becomes src/research/weather-map/page.css, every rule scoped under .wm so it cannot reach the site's header or
//     footer (the rules for a full-window page, on html and body, are left out);
//   - the markup becomes src/research/weather-map/page.html;
//   - then still.mjs opens the original file in Chromium and writes the still picture of the newest sheet and its figures
//     (date line, synopsis, indications and the table of stations, as the page prints them) for readers with scripts off.
// Nothing here changes what the sheet says or draws. Run it again whenever the page is rebuilt.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "acorn";
import { still } from "./still.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const SRC = join(ROOT, "sites/apex/src/research/weather-map");

const input = process.argv[2];
if (!input) {
  console.error("usage: node tools/weather-map/ingest.mjs <path to single.html>");
  process.exit(2);
}
const html = readFileSync(input, "utf8");
const one = (re, what) => {
  const m = html.match(re);
  if (!m) throw new Error(`ingest: no ${what} in ${input}`);
  return m[1];
};
mkdirSync(SRC, { recursive: true });

// ---- the saved day and the outlines ----
const day = JSON.parse(one(/<script id="day" type="application\/json">([\s\S]*?)<\/script>/, "saved day"));
const geo = JSON.parse(one(/<script id="geo" type="application\/json">([\s\S]*?)<\/script>/, "outlines"));
writeFileSync(join(SRC, "day.json"), JSON.stringify(day));
writeFileSync(join(SRC, "geo.json"), JSON.stringify(geo));

// ---- the script ----
let code = one(/<script>([\s\S]*?)<\/script>\s*<\/body>/, "script").replace(/<\\\/script/g, "</script");
// (0) the comments go (the prototype keeps them; they would describe code cut below), then
// (1) the browser's own calls to the weather service: the live mode's three entry points give way to stubs, then every top-level
// declaration nothing else names any more (the live mode's helpers, the NWS reply parser it alone used) is dropped, until none is left.
const LIVE = ["liveWanted", "storedLiveDay", "fetchLiveDay"];
const top = () => parse(code, { ecmaVersion: "latest", sourceType: "script" }).body;
const cut = (nodes) => { for (const n of [...nodes].sort((a, b) => b.start - a.start)) code = code.slice(0, n.start) + code.slice(n.end); };
const comments = [];
parse(code, { ecmaVersion: "latest", sourceType: "script", onComment: comments });
cut(comments);
const names = (n) =>
  n.type === "FunctionDeclaration" || n.type === "ClassDeclaration" ? [n.id.name]
  : n.type === "VariableDeclaration" && n.declarations.every((d) => d.id.type === "Identifier") ? n.declarations.map((d) => d.id.name)
  : null;
const live = top().filter((n) => names(n)?.some((x) => LIVE.includes(x)));
const found = live.flatMap(names);
if (LIVE.some((x) => !found.includes(x)) || found.some((x) => !LIVE.includes(x))) throw new Error(`ingest: expected the live mode's ${LIVE.join(", ")} as top-level declarations, found ${found.join(", ") || "none"}`);
cut(live);
code = `const liveWanted = () => false, storedLiveDay = () => null, fetchLiveDay = async () => null;\n${code}`;
for (let dropped = 1; dropped;) {
  const dead = [];
  for (const n of top()) {
    const ns = names(n);
    if (!ns || ns.some((x) => LIVE.includes(x))) continue;
    const rest = code.slice(0, n.start) + code.slice(n.end);
    if (ns.every((x) => !new RegExp(`(?<![\\w$.])${x.replace(/\$/g, "\\$")}(?![\\w$])`).test(rest))) dead.push(n);
  }
  cut(dead);
  dropped = dead.length;
}
// (2) where the files are: the saved day and outlines are the bundler's hashed files, the feed's files sit at FEED
const files = new Set();
code = code.replace(/(['"`])data\/([\w.-]+\.json)\1/g, (_, q, f) => {
  files.add(f);
  return f === "day.json" ? "DAY" : f === "geo.json" ? "GEO" : `FEED + ${JSON.stringify(f)}`;
});
for (const f of ["day.json", "geo.json", "today.json"]) if (!files.has(f)) throw new Error(`ingest: the script no longer reads data/${f}`);
// (3) set into a longer page, always; its marks on the page's own element, not on the site's <html> or <body>
const swap = (from, to, what) => {
  if (!code.includes(from)) throw new Error(`ingest: no ${what} (${from}) in the script`);
  code = code.split(from).join(to);
};
swap("/[?&]embed\\b/.test(location.search)", "true", "?embed test");
swap("document.documentElement", "ROOT", "marks on <html>");
swap("document.body.dataset", "ROOT.dataset", "error mark on <body>");
swap("\naddEventListener('keydown'", "\ndesk.addEventListener('keydown'", "keys on the window");
code = code.trim();
const outside = [...code.matchAll(/https?:\/\/[^\s'"`)]+/g)].map((m) => m[0]).filter((u) => u !== "http://www.w3.org/2000/svg");
if (/api\.weather\.gov|aviationweather|open-meteo|localStorage/i.test(code) || /\bfetch\(\s*['"`]https?:/.test(code) || outside.length) {
  throw new Error(`ingest: the script still names an outside host or the live mode's store: ${outside.join(" ")}`);
}
writeFileSync(join(SRC, "page.js"), `// @ts-nocheck
// Made by tools/weather-map/ingest.mjs from the weather-print page's own script, without its comments and without its ?live mode
// (the site never asks a weather service from the browser); do not edit here.
import DAY from "./day.json?url";
import GEO from "./geo.json?url";
import { FEED } from "./feed";
const ROOT = document.querySelector(".wm");
${code}
`);

// ---- the markup ----
// its buttons get type="button", as the site's markup check asks (they sit in no form; nothing else changes)
const body = one(/<body>([\s\S]*?)<script/, "<body>").trim().replace(/<button(?![^>]*\btype=)/g, '<button type="button"');
if (!body.startsWith('<div id="desk">')) throw new Error("ingest: the page's markup no longer starts with #desk");
writeFileSync(join(SRC, "page.html"), body + "\n");

// ---- the style, scoped under .wm ----
const css = one(/<style>([\s\S]*?)<\/style>/, "style").replace(/\/\*[\s\S]*?\*\//g, "");
const scopeSel = (sel) =>
  sel.split(",").map((s) => {
    s = s.trim().replace(/^html\.embed\b/, "html"); // the page is always set into a longer one
    if (/^(html|body|html body)$/.test(s)) return null; // the full-window page's own rules
    if (s.startsWith("html")) return ".wm" + s.slice(4);
    if (s.startsWith("body")) throw new Error(`ingest: a rule on body (${s}) the scoper does not know`);
    return `.wm ${s}`;
  }).filter(Boolean).join(", ");
function scope(text) {
  let out = "", i = 0;
  while (i < text.length) {
    const open = text.indexOf("{", i);
    if (open < 0) break;
    const head = text.slice(i, open).trim();
    let depth = 1, j = open + 1;
    while (depth > 0) depth += text[j] === "{" ? 1 : text[j] === "}" ? -1 : 0, j++;
    const inner = text.slice(open + 1, j - 1);
    if (head.startsWith("@keyframes")) out += `${head} {${inner}}\n`;
    else if (head.startsWith("@")) out += `${head} {\n${scope(inner)}}\n`;
    else { const sel = scopeSel(head); if (sel) out += `${sel} {${inner}}\n`; }
    i = j;
  }
  return out;
}
// keyframe names get the page's prefix too, so no site animation of the same name meets them
const frames = [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]);
let scoped = scope(css);
for (const f of frames) scoped = scoped.replace(new RegExp(`(?<![\\w-])${f}(?![\\w-])`, "g"), `wm-${f}`);
writeFileSync(join(SRC, "page.css"), `/* Made by tools/weather-map/ingest.mjs from the page's own style, scoped under .wm; do not edit here. */\n${scoped}`);

// ---- the still and the figures, from the original file ----
const s = await still(resolve(input), SRC);
writeFileSync(join(SRC, "still.json"), JSON.stringify(s, null, 1) + "\n");
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
console.log(`day ${kb(JSON.stringify(day).length)}, outlines ${kb(JSON.stringify(geo).length)}, script ${kb(Buffer.byteLength(code))}; still ${s.still.src} (${kb(s.still.bytes)}), ${s.rows.length} table rows`);
