#!/usr/bin/env node
// Per-page byte budgets: each page's HTML plus everything it references
// (stylesheets, scripts, images, and the fonts those stylesheets reference).
// Sizes are uncompressed bytes on disk, so the real transfer is smaller.
// Scripts count with the chunks they load: a page's <script src> and <link rel="modulepreload"> files, and every file those import
// statically (`import ... from "./x.js"`, `import "./x.js"`, `export ... from "./x.js"`), each file once, so a bundler that splits
// shared code into a chunk cannot hide its bytes from the page's budget. A dynamic `import("./x.js")` with a literal path counts too, in
// any quotes, backticks included (a bundler writes `import(\`./x.js\`)`; a page that loads a chunk after it starts still pays for
// it); one whose path is computed (a template with `${…}`) cannot be followed, and is not counted.
// Images count each once: every <img src> (the largest candidate of a srcset, as a big or dense screen fetches it), every picture a page's stylesheets set with url() (a painted board, a tile)
// and every one a style attribute sets (a root-relative url() only),
// fonts aside, since a page that shows the rule fetches it.
//
//   node check-budgets.mjs <dir> [--config <file>]
//
// The budgets are the site's own, in KB, in ./budgets.json (or --config):
//   { "default": { "html": 30, "css": 30, "js": 0, "fonts": 170, "images": 100, "total": 250 },
//     "overrides": [{ "name": "…", "match": "<regex on the page path>", "budgets": { "html": 200 }, "warn": false }] }
// Exits 1, printing a per-page table, if any page is over a budget.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, posix, relative } from "node:path";

const KB = 1024;
const MEASURES = ["html", "css", "js", "fonts", "images", "total"];

let configPath = "budgets.json";
let dir;
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === "--config") configPath = args[++i];
  else if (arg.startsWith("--config=")) configPath = arg.slice("--config=".length);
  else if (arg.startsWith("-")) {
    console.error(`check-budgets: unknown option ${arg}`);
    process.exit(2);
  } else if (dir === undefined) dir = arg;
  else {
    console.error(`check-budgets: one directory at a time (got ${dir} and ${arg})`);
    process.exit(2);
  }
}
if (!dir || !existsSync(dir)) {
  console.error(`check-budgets: no such directory: ${dir}`);
  process.exit(2);
}
if (!configPath || !existsSync(configPath)) {
  console.error(`check-budgets: no budgets file: ${configPath} (each site keeps a budgets.json)`);
  process.exit(2);
}

// A set of budgets in KB, as written in the file, checked and turned into bytes.
function budgetsFrom(kb, where) {
  for (const key of Object.keys(kb)) {
    if (!MEASURES.includes(key)) {
      console.error(`check-budgets: ${configPath}: ${where} has an unknown measure "${key}" (known: ${MEASURES.join(", ")})`);
      process.exit(2);
    }
  }
  for (const [key, value] of Object.entries(kb)) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      console.error(`check-budgets: ${configPath}: ${where}: "${key}" must be a number of KB`);
      process.exit(2);
    }
  }
  return Object.fromEntries(Object.entries(kb).map(([key, value]) => [key, value * KB]));
}
const config = JSON.parse(readFileSync(configPath, "utf8"));
const BUDGETS = budgetsFrom(config.default ?? {}, "default");
for (const measure of MEASURES) {
  if (BUDGETS[measure] === undefined) {
    console.error(`check-budgets: ${configPath}: default has no "${measure}" budget`);
    process.exit(2);
  }
}
// Overrides replace individual measures for the pages their pattern matches;
// the first match wins. A "warn": true override reports a page over its
// budget without failing: for pages whose size isn't the site's to choose.
const OVERRIDES = (config.overrides ?? []).map((override) => {
  if (typeof override.match !== "string" || override.match === "") {
    console.error(`check-budgets: ${configPath}: override "${override.name}" has no "match" (a pattern for the pages it is for)`);
    process.exit(2);
  }
  return {
    name: override.name,
    match: new RegExp(override.match),
    warn: override.warn === true,
    budgets: { ...BUDGETS, ...budgetsFrom(override.budgets ?? {}, `override "${override.name}"`) },
  };
});
const overrideFor = (page) => OVERRIDES.find((override) => override.match.test(page));

function* htmlFiles(root) {
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) yield* htmlFiles(path);
    else if (entry.name.endsWith(".html")) yield path;
  }
}

// A referenced file that isn't there is a failure, not 0 bytes: a budget
// can't pass for a file it never measured.
const missing = [];
const size = (url, page) => {
  const file = join(dir, url.split(/[?#]/)[0]);
  if (existsSync(file)) return statSync(file).size;
  missing.push(`${page} references ${url}, which is not in ${dir}`);
  return 0;
};
const local = (url) => url.startsWith("/") && !url.startsWith("//");
// A font url as the browser resolves it against its stylesheet's path:
// relative urls are relative to the stylesheet; other origins are not ours.
const fontPath = (font, cssUrl) => {
  if (/^[a-z][a-z0-9+.-]*:/i.test(font) || font.startsWith("//")) return undefined;
  return new URL(font, `http://site${cssUrl}`).pathname;
};

/** The scripts and every file they import statically, as site-absolute urls, each once. */
function importGraph(roots) {
  const seen = new Set();
  const todo = [...roots];
  while (todo.length > 0) {
    const url = todo.pop();
    if (seen.has(url)) continue;
    seen.add(url);
    const file = join(dir, url);
    if (!existsSync(file) || !/\.m?js$/.test(url)) continue;
    const code = readFileSync(file, "utf8");
    // a static import or export may follow a statement end, a block, a space or a closing block comment (`*/import"./x.js"`)
    const specs = [
      ...[...code.matchAll(/(?:^|[;}\s/])(?:import|export)\s*(?:[\w*${},\s]*?\s*from\s*)?["']([^"']+)["']/g)].map((m) => m[1]),
      ...[...code.matchAll(/\bimport\(\s*(["'`])([^"'`$]+)\1\s*\)/g)].map((m) => m[2]),
    ];
    for (const spec of specs) {
      if (!spec.startsWith("./") && !spec.startsWith("../") && !spec.startsWith("/")) continue;
      const next = spec.startsWith("/") ? spec : posix.normalize(posix.join(posix.dirname(url), spec));
      todo.push(next.split(/[?#]/)[0]);
    }
  }
  return seen;
}

function measure(htmlPath, page) {
  const html = readFileSync(htmlPath, "utf8");
  const sizes = { html: Buffer.byteLength(html), css: 0, js: 0, fonts: 0, images: 0 };
  const fonts = new Set();
  const images = new Set();
  for (const [, url] of html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)) {
    if (!local(url)) continue;
    const cssBytes = size(url, page);
    sizes.css += cssBytes;
    const cssFile = join(dir, url.split(/[?#]/)[0]);
    if (!existsSync(cssFile)) continue;
    const css = readFileSync(cssFile, "utf8");
    for (const [, font] of css.matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g)) {
      const path = fontPath(font, url.split(/[?#]/)[0]);
      if (path !== undefined) fonts.add(path);
    }
    for (const [, pic] of css.matchAll(/url\(\s*["']?([^"')]+?\.(?:webp|avif|png|jpe?g|gif|svg))(?:[?#][^"')]*)?["']?\s*\)/gi)) {
      const path = fontPath(pic, url.split(/[?#]/)[0]);
      if (path !== undefined) images.add(path);
    }
  }
  for (const font of fonts) sizes.fonts += size(font, page);
  const scripts = new Set();
  for (const [, url] of html.matchAll(/<script\b[^>]*src="([^"]+)"/g)) if (local(url)) scripts.add(url.split(/[?#]/)[0]);
  for (const [, tag] of html.matchAll(/<link\b([^>]*)>/g)) {
    const href = /\brel="modulepreload"/.test(tag) ? /\bhref="([^"]+)"/.exec(tag)?.[1] : undefined;
    if (href && local(href)) scripts.add(href.split(/[?#]/)[0]);
  }
  for (const url of importGraph(scripts)) sizes.js += size(url, page);
  sizes.js += [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].reduce((n, m) => n + (m[1]?.length ?? 0), 0);
  // each picture once, as scripts and fonts: a browser fetches a repeated one a single time
  // a picture with a srcset counts its largest candidate (the one a big or dense screen fetches), not its src; a <source>'s too
  const largest = (srcset) => {
    let best, size = -1;
    for (const part of srcset.split(",")) {
      const [url, d = "1x"] = part.trim().split(/\s+/);
      const n = parseFloat(d) * (/w$/.test(d) ? 1 : 10000);
      if (url && Number.isFinite(n) && n > size) { size = n; best = url; }
    }
    return best;
  };
  for (const [tag] of html.matchAll(/<(?:img|source)\b[^>]*>/g)) {
    const srcset = /\ssrcset="([^"]+)"/.exec(tag)?.[1], src = /\ssrc="([^"]+)"/.exec(tag)?.[1];
    const url = srcset ? largest(srcset) : src;
    if (url && local(url)) images.add(url.split(/[?#]/)[0]);
  }
  // and every picture a style attribute sets with url() (a still chosen by the stylesheet's container queries, each its own element)
  for (const [, style] of html.matchAll(/\sstyle="([^"]*)"/g)) {
    for (const [, pic] of style.replaceAll("&quot;", '"').replaceAll("&#39;", "'").matchAll(/url\(\s*["']?([^"')]+?\.(?:webp|avif|png|jpe?g|gif|svg))(?:[?#][^"')]*)?["']?\s*\)/gi)) {
      if (local(pic) && pic.startsWith("/")) images.add(pic.split(/[?#]/)[0]);
    }
  }
  for (const url of images) sizes.images += size(url, page);
  sizes.total = sizes.html + sizes.css + sizes.js + sizes.fonts + sizes.images;
  return sizes;
}

let over = false;
const rows = [];
const warnings = [];
for (const path of [...htmlFiles(dir)].sort()) {
  const page = relative(dir, path).split("\\").join("/");
  const sizes = measure(path, page);
  const override = overrideFor(page);
  const budgets = override?.budgets ?? BUDGETS;
  const failed = Object.keys(budgets).filter((k) => sizes[k] > budgets[k]);
  if (failed.length > 0 && override?.warn) {
    warnings.push(`warn: ${page} is over its ${failed.join(", ")} budget (${override.name})`);
  } else {
    over ||= failed.length > 0;
  }
  rows.push({
    page,
    ...Object.fromEntries(Object.entries(sizes).map(([k, v]) => [k, `${(v / KB).toFixed(1)}`])),
    over: failed.join(",") || "-",
  });
}
console.table(rows);
const describe = (budgets) => MEASURES.map((k) => `${k} ${budgets[k] / KB}`).join(", ");
console.log(`budgets (KB): ${describe(BUDGETS)}`);
for (const override of OVERRIDES) console.log(`${override.name} (KB${override.warn ? ", warn only" : ""}): ${describe(override.budgets)}`);
for (const warning of warnings) console.log(warning);
for (const line of missing) console.log(`missing: ${line}`);
// Last, so that it is what a reader of a long log sees.
for (const row of rows.filter((r) => r.over !== "-")) {
  console.log(`over budget: ${row.page}: ${row.over} (html ${row.html}, css ${row.css}, js ${row.js}, fonts ${row.fonts}, images ${row.images}, total ${row.total})`);
}
// Not process.exit(): it drops what a pipe has not taken yet, and a big site's table is long.
process.exitCode = over || missing.length > 0 ? 1 : 0;
