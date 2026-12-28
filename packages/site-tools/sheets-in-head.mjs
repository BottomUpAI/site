// An Astro integration: after a build, every stylesheet a page links in its body stands in its head instead, after the site's own, in the
// order it had (so which rule wins does not change). A component that brings its own sheet (home's stage, a notebook shelf) links it where it
// stands, and a sheet in the body does not hold the page back: while one is on its way WebKit draws the whole page bare. Filmed Dec 28, 2026 on
// home: the painted boards one under another at full size, then all of them snapping into place, and the curtains never seen.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** One page's HTML with its body's stylesheet links at the end of its head. A sheet inside <noscript> keeps its <noscript>. */
export function sheetsInHead(html) {
  const end = html.indexOf("</head>");
  if (end < 0) return html;
  const moved = [];
  const body = html.slice(end).replace(/<noscript>\s*(?:<link\b[^>]*\brel="stylesheet"[^>]*>\s*)+<\/noscript>|<link\b[^>]*\brel="stylesheet"[^>]*>/g, (link) => {
    if (!moved.includes(link)) moved.push(link);
    return "";
  });
  return moved.length > 0 ? html.slice(0, end) + moved.join("") + body : html;
}

export function sheetsInHeadIntegration() {
  return {
    name: "sheets-in-head",
    hooks: {
      "astro:build:done": ({ dir }) => {
        const root = fileURLToPath(dir);
        for (const f of readdirSync(root, { recursive: true, encoding: "utf8" })) {
          if (!f.endsWith(".html")) continue;
          const file = join(root, f), html = readFileSync(file, "utf8"), out = sheetsInHead(html);
          if (out !== html) writeFileSync(file, out);
        }
      },
    },
  };
}
