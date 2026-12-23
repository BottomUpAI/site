// Points a preview's links between the sites at the other previews (site#103).
// Run by preview.yaml over the gathered builds, never on a production build:
//
//   node preview-origins.mjs preview bottomuplabs.ai=https://pr-7.preview.bottomuplabs.ai …
//
// Only <a href> moves. Canonical and og:url addresses, text and exports keep
// naming production.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** `host=https://preview-host` arguments as a map from production origin to preview origin. */
export function parseOrigins(pairs) {
  if (pairs.length === 0) throw new Error("preview-origins: no origins given");
  return new Map(
    pairs.map((pair) => {
      const match = /^([a-z0-9.-]+)=(https:\/\/[a-z0-9.-]+)$/.exec(pair);
      if (!match) throw new Error(`preview-origins: not host=https://host: ${pair}`);
      return [`https://${match[1]}`, match[2]];
    }),
  );
}

// An <a> tag up to its href's value; quoted attributes before it may hold ">".
const LINK = /(<a(?=\s)(?:[^>"']|"[^"]*"|'[^']*')*?\s(?:xlink:)?href=")(https:\/\/[^"/?#]+)(?=["/?#])/g;

export function rewriteLinks(html, origins) {
  let count = 0;
  const out = html.replace(LINK, (whole, before, origin) => {
    const preview = origins.get(origin);
    if (preview === undefined) return whole;
    count += 1;
    return before + preview;
  });
  return { html: out, count };
}

/** Rewrites every HTML file under `dir`; returns how many links moved. */
export function rewriteFolder(dir, origins) {
  let total = 0;
  for (const name of readdirSync(dir, { recursive: true })) {
    if (!name.endsWith(".html")) continue;
    const file = join(dir, name);
    const { html, count } = rewriteLinks(readFileSync(file, "utf8"), origins);
    if (count > 0) writeFileSync(file, html);
    total += count;
  }
  return total;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dir, ...pairs] = process.argv.slice(2);
  const total = rewriteFolder(dir, parseOrigins(pairs));
  console.log(`preview-origins: ${total} links moved`);
  if (total === 0) process.exit(1);
}
