#!/usr/bin/env node
// Checks the links between sites that are built from this repo against what
// this same commit builds, not against what is live: so a change that breaks
// another site's link fails its own checks, and a link to something that is
// not live yet can pass.
//
//   node check-cross-links.mjs <host>=<dist folder> <host>=<dist folder> …
//   node check-cross-links.mjs bottomuplabs.ai=sites/apex/dist wiki.bottomuplabs.ai=sites/wiki/dist
//
// For every link in a site's pages that names one of the given hosts (its own
// included; http or https), the page must be in that host's build (as
// CloudFront would resolve it: /x and /x/ are x/index.html), and a #fragment
// must be an id (or an <a name>) on that page; a text fragment (:~:text=…) is
// left to the browser. Relative links, and links to hosts not given,
// are other checks' business.
//
// Exit 0 with "ok N cross-site links"; 1 with a line per broken link; 2 if
// misused, or if a build is not there.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const args = process.argv.slice(2);
const sites = new Map();
for (const arg of args) {
  const at = arg.indexOf("=");
  if (at > 0 && at < arg.length - 1) sites.set(arg.slice(0, at).toLowerCase(), arg.slice(at + 1));
}
if (args.length < 2 || sites.size !== args.length) {
  console.error("usage: check-cross-links.mjs <host>=<dist folder> <host>=<dist folder> …  (two sites or more)");
  process.exit(2);
}
for (const dir of sites.values()) {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    console.error(`check-cross-links: ${dir}: no such folder (build that site first)`);
    process.exit(2);
  }
}

const ENTITIES = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">" };
const decodeEntities = (text) =>
  text.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (whole, dec, hex, name) =>
    dec !== undefined ? String.fromCodePoint(Number(dec)) : hex !== undefined ? String.fromCodePoint(Number.parseInt(hex, 16)) : (ENTITIES[name] ?? whole),
  );
/** A page's markup without what only looks like markup: comments, scripts, styles. */
const markup = (html) => html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, "");
/** The values of an attribute, on any tag (or on tags of one name), in order. */
function attributes(html, attribute, tag = "[a-zA-Z][\\w:-]*") {
  // A tag: its name, then attributes whose quoted values may hold anything, > included.
  const tags = new RegExp(`<${tag}(?=[\\s/>])((?:[^<>"']|"[^"]*"|'[^']*')*)>`, "gi");
  const found = [];
  for (const [, inside] of markup(html).matchAll(tags)) {
    for (const [, name, double, single, bare] of inside.matchAll(/([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
      if (name.toLowerCase() === attribute) found.push(decodeEntities(double ?? single ?? bare ?? ""));
    }
  }
  return found;
}

function htmlFiles(root) {
  const found = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) walk(join(dir, entry.name));
      else if (entry.name.endsWith(".html")) found.push(relative(root, join(dir, entry.name)));
    }
  };
  walk(root);
  return found.sort();
}

const isFile = (path) => existsSync(path) && statSync(path).isFile();
/** The file a site serves at a path, as CloudFront resolves it; undefined if none. */
function served(dir, pathname) {
  let path;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    return undefined;
  }
  // Nothing outside the build: the address was already resolved, so a ".."
  // left here was spelt with escapes (..%2F), which no site serves as a way up.
  if (path.includes("\0") || path.split(/[\\/]/).includes("..")) return undefined;
  if (path.endsWith("/")) return isFile(join(dir, path, "index.html")) ? join(dir, path, "index.html") : undefined;
  if (isFile(join(dir, path))) return join(dir, path);
  return isFile(join(dir, path, "index.html")) ? join(dir, path, "index.html") : undefined;
}

const ids = new Map();
function idsOf(file) {
  if (!ids.has(file)) {
    const html = file.endsWith(".html") ? readFileSync(file, "utf8") : "";
    // An id on anything, or the older <a name>.
    ids.set(file, new Set([...attributes(html, "id"), ...attributes(html, "name", "a")]));
  }
  return ids.get(file);
}

const problems = [];
let checked = 0;
for (const [host, dir] of sites) {
  for (const file of htmlFiles(dir)) {
    for (const href of attributes(readFileSync(join(dir, file), "utf8"), "href", "a")) {
      // Only a link that names its host: a relative one is that site's own check's.
      if (!/^(https?:)?\/\//i.test(href)) continue;
      let url;
      try {
        url = new URL(href, "https://relative.invalid/");
      } catch {
        continue;
      }
      const target = sites.get(url.hostname);
      if (target === undefined || (url.port !== "" && url.port !== "443" && url.port !== "80")) continue;
      checked += 1;
      const shown = `${href.startsWith("//") ? "" : `${url.protocol}`}//${url.hostname}${url.pathname}${url.hash}`;
      const page = served(target, url.pathname);
      // A text fragment (#:~:text=…, or #heading:~:text=…) is a directive to
      // the browser, not part of the place linked to.
      let fragment = url.hash.slice(1).split(":~:")[0];
      try {
        fragment = decodeURIComponent(fragment);
      } catch {
        // Kept as written.
      }
      if (page === undefined) problems.push(`${host}: ${file}: ${shown}: no such page`);
      else if (fragment !== "" && !idsOf(page).has(fragment)) problems.push(`${host}: ${file}: ${shown}: no such heading`);
    }
  }
}

if (problems.length > 0) {
  for (const problem of problems) console.error(problem);
  console.error(`${problems.length} broken cross-site link${problems.length === 1 ? "" : "s"}`);
  process.exit(1);
}
console.log(`ok ${checked} cross-site links`);
