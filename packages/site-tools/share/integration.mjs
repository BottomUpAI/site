// An Astro integration: after a build, gives every page a link-preview picture. For each built page it reads the host (from `site`),
// the path and the page's name (its <h1>, else its og:title), asks rules.mjs which picture it gets, draws each distinct picture once
// into dist/share/, and writes the og:image / twitter:card tags into the page's <head>. A page that already has an og:image is left alone.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { renderCard, W, H } from "./compose.mjs";
import { cardFor } from "./rules.mjs";

const unesc = (s) => s.replace(/&(amp|lt|gt|quot|#39|#x27);/g, (_, e) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", "#x27": "'" })[e]);
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const strip = (s) => unesc(s.replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();

function* htmlFiles(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== "share" && e.name !== "_astro") yield* htmlFiles(p); } else if (e.name.endsWith(".html")) yield p;
  }
}

/** The name a page's picture carries: the first h1, else the first part of the title ("Isobath · Bottom-Up Labs" gives "Isobath"). */
export function nameOf(html) {
  const h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/.exec(html);
  const t = /<meta property="og:title" content="([^"]*)"/.exec(html);
  const title = t ? unesc(t[1]).split(" · ")[0].trim() : "";
  const h = h1 ? strip(h1[1]) : "";
  return h && h.length <= 48 ? h : title;
}

export function shareTags({ url, alt, type = "image/jpeg" }) {
  const m = (k, v, attr = "property") => `<meta ${attr}="${k}" content="${esc(v)}">`;
  return [m("og:image", url), m("og:image:type", type), m("og:image:width", String(W)), m("og:image:height", String(H)), m("og:image:alt", alt),
    m("twitter:card", "summary_large_image", "name"), m("twitter:image", url, "name"), m("twitter:image:alt", alt, "name")].join("");
}

/** Draw and write every page's picture under `dir` for the site at `origin`. Returns { pages, pictures, bytes }. */
export async function shareSite(dir, origin) {
  const host = new URL(origin).host;
  const out = join(dir, "share");
  mkdirSync(out, { recursive: true });
  const made = new Map();
  let pages = 0, bytes = 0;
  // First every page's address and name (a card may carry its section's name), then the pictures.
  const found = [];
  for (const file of htmlFiles(dir)) {
    const html = readFileSync(file, "utf8");
    if (!html.includes('property="og:title"') || html.includes('property="og:image"')) continue;
    const rel = relative(dir, file).split(sep).join("/");
    found.push({ file, html, path: "/" + rel.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, "/"), name: nameOf(html) });
  }
  const names = new Map(found.map((f) => [f.path, f.name]));
  const nameAt = (p) => names.get(p) ?? "";
  for (const { file, html, path, name } of found) {
    const spec = cardFor({ host, path, name, nameAt });
    let pic = made.get(spec.key);
    if (!pic) {
      const jpg = await renderCard(spec);
      const fname = `${spec.key.replace(/[^a-z0-9-]+/gi, "-").toLowerCase()}.${createHash("sha256").update(jpg).digest("hex").slice(0, 8)}.jpg`;
      writeFileSync(join(out, fname), jpg);
      bytes += jpg.length;
      pic = { url: `${origin.replace(/\/$/, "")}/share/${fname}`, alt: spec.alt };
      made.set(spec.key, pic);
    }
    writeFileSync(file, html.replace("</head>", `${shareTags(pic)}</head>`));
    pages++;
  }
  return { pages, pictures: made.size, bytes };
}

export function shareCards() {
  let site;
  return {
    name: "share-cards",
    hooks: {
      "astro:config:done": ({ config }) => { site = config.site; },
      "astro:build:done": async ({ dir, logger }) => {
        const t = Date.now();
        const r = await shareSite(fileURLToPath(dir), site);
        logger.info(`share: ${r.pictures} pictures for ${r.pages} pages, ${(r.bytes / 1024).toFixed(0)} KB, ${((Date.now() - t) / 1000).toFixed(1)} s`);
      },
    },
  };
}
