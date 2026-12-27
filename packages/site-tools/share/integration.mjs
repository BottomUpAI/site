// An Astro integration: after a build, gives every page a link-preview picture. For each built page it reads the host (from `site`),
// the path and the page's name (its <h1>, else its og:title), asks rules.mjs which picture it gets, draws each distinct picture once
// into dist/share/, and writes the og:image / twitter:card tags into the page's <head>. A page that already has an og:image is left alone.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { cardFor } from "./rules.mjs";

const W = 1200, H = 630;

const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—" };
const unesc = (s) => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (all, d, h, n) => (n ? NAMED[n.toLowerCase()] : String.fromCodePoint(d ? +d : parseInt(h, 16))) ?? all);
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const strip = (s) => unesc(s.replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();

function* htmlFiles(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== "share" && e.name !== "_astro") yield* htmlFiles(p); } else if (e.name.endsWith(".html")) yield p;
  }
}

/** The name a page's picture carries: the first h1, else the first part of the title ("Isobath · Bottom-Up Labs" gives "Isobath"). */
export function nameOf(html) {
  const h1 = [...html.matchAll(/<h1\b([^>]*)>([\s\S]*?)<\/h1>/g)].find((m) => !/sr-only|visually-hidden/.test(m[1]) && strip(m[2]));
  const t = /<meta property="og:title" content="([^"]*)"/.exec(html);
  const title = t ? unesc(t[1]).split(" · ")[0].trim() : "";
  const h = h1 ? strip(h1[2]) : "";
  return h && h.length <= 48 ? h : title;
}

export function shareTags({ url, alt, type = "image/jpeg" }) {
  const m = (k, v, attr = "property") => `<meta ${attr}="${k}" content="${esc(v)}">`;
  return [m("og:image", url), m("og:image:type", type), m("og:image:width", String(W)), m("og:image:height", String(H)), m("og:image:alt", alt),
    m("twitter:card", "summary_large_image", "name")].join("");  // twitter falls back to the og: tags for the rest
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
  const { drawCard } = await import("./compose.mjs");   // not at load: astro dev and the type checks never need sharp
  const failed = [];
  // Pages with the same picture share the file: the picture, not the rule's key, says which (two pages may share a key and differ in name).
  const todo = new Map();
  for (const f of found) {
    const spec = cardFor({ host, path: f.path, name: f.name, nameAt });
    const id = JSON.stringify(spec);
    if (!todo.has(id)) todo.set(id, { spec, pages: [] });
    todo.get(id).pages.push(f);
  }
  const queue = [...todo.entries()];
  const work = async () => {
    for (let next; (next = queue.shift()); ) {
      const [id, { spec, pages }] = next;
      let jpg;
      try { jpg = await drawCard(spec); } catch (e) { failed.push(...pages.map((f) => `${f.path}: ${e.message}`)); continue; }
      const fname = `${spec.key.replace(/[^a-z0-9-]+/gi, "-").toLowerCase()}.${createHash("sha256").update(jpg).digest("hex").slice(0, 8)}.jpg`;
      writeFileSync(join(out, fname), jpg);
      bytes += jpg.length;
      made.set(id, { url: `${origin.replace(/\/$/, "")}/share/${fname}`, alt: spec.alt });
    }
  };
  await Promise.all(Array.from({ length: 4 }, work));
  for (const [id, pic] of made) for (const { file, html } of todo.get(id).pages) {
    writeFileSync(file, html.replace("</head>", () => `${shareTags(pic)}</head>`));
    pages++;
  }
  return { pages, pictures: made.size, bytes, failed };
}

export function shareCards() {
  let site;
  return {
    name: "share-cards",
    hooks: {
      "astro:config:done": ({ config }) => { site = config.site; },
      // In a process of its own: Astro runs a config's code through Vite, whose module loader is closed by now, and sharp has no business inside it.
      "astro:build:done": ({ dir }) => {
        execFileSync(process.execPath, [fileURLToPath(new URL("./cli.mjs", import.meta.url)), fileURLToPath(dir), site], { stdio: "inherit" });
      },
    },
  };
}
