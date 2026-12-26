#!/usr/bin/env node
// [[Links]] to the wiki's pages and the blog's posts, from either site or
// from the apex (which has none of its own, so its links always go out).
//
//   [[Mathematics]]                  a page or post, by its title or file name
//   [[Mathematics|a long history]]   the same, with other words shown
//   [[Mathematics#School]]           a heading on it
//
// What a link becomes depends on what it names:
//
//   a published page or post   a link to it (to the other site, if it is there)
//   a draft                    its words, unlinked, until the draft is published
//   nothing at all             an error: the build fails, and nothing is published
//
// So a page must exist, at least as a draft, before another can point at it.
// When a page and a post share a title, a link means the one on its own site
// (from the apex, the wiki's page).
// [[WRITE: …]] placeholders are not links and are left alone.
//
// As a command, checks files without building anything:
//
//   node wikilinks.mjs check <wiki pages folder> <blog posts folder> [file.md ...]
//
// prints one line for each link to nothing and exits 1 if there are any. With
// no files named, every page and post that is not a draft is checked.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** @typedef {{ site: "wiki" | "blog", file: string, names: string[], title: string, draft: boolean, path: string }} WikiPage */

const ORIGIN = { wiki: "https://wiki.bottomuplabs.ai", blog: "https://blog.bottomuplabs.ai" };
const POST = /^(\d{4})-(\d{2})-(\d{2})-(.+)$/;

const LINK = /\[\[(?!WRITE:)([^\[\]|\n]+?)(?:\|([^\[\]\n]+?))?\]\]/g;

/** Case, accents and spacing aside; a file name's hyphens count as spaces. */
const key = (text) =>
  text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\s_-]+/g, " ")
    .trim();

/** A heading's id, as the Markdown renderer (github-slugger) makes it. */
const headingId = (text) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "")
    .replace(/ /g, "-");

function frontMatter(source) {
  return /^---\r?\n([\s\S]*?)\r?\n---/.exec(source)?.[1] ?? "";
}

function readFolder(site, dir) {
  if (dir === undefined || !existsSync(dir)) return [];
  /** @type {WikiPage[]} */
  const pages = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".md") || entry.name.startsWith(".") || entry.name.startsWith("_")) continue;
    const stem = entry.name.slice(0, -".md".length);
    const dated = POST.exec(stem);
    // A post is named for its day; anything else in the posts folder is not one.
    if (site === "blog" && dated === null) continue;
    const head = frontMatter(readFileSync(join(dir, entry.name), "utf8"));
    const title = /^title:\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^']|'')*)'|(.*?))\s*$/m.exec(head);
    pages.push({
      site,
      file: entry.name,
      // A post may be named with or without its date.
      names: dated === null || site === "wiki" ? [stem] : [dated[4], stem],
      title: (title?.[1]?.replace(/\\(.)/g, "$1") ?? title?.[2]?.replace(/''/g, "'") ?? title?.[3] ?? stem).trim(),
      draft: /^draft:\s*true\s*(#.*)?$/m.test(head),
      path: site === "wiki" ? `/${stem}/` : `/${dated[1]}/${dated[2]}/${dated[3]}/${dated[4]}/`,
    });
  }
  return pages.sort((a, b) => (a.file < b.file ? -1 : 1));
}

/** The wiki's pages that were removed on Dec 26, 2026 (the wiki became the agents'; they stay in git). A [[link]] to one, as in Nathan's posts,
 *  is shown as its words and is no error: it is known, like a draft, but never published. */
export const RETIRED = ["MathAcademy", "Mathematics", "Generative AI Policy"];

/** Every page and post, drafts included, with what a link needs to know. */
export function readPages({ wiki, blog }) {
  const retired = RETIRED.map((title) => ({ site: "wiki", file: `(retired) ${title}`, names: [title], title, draft: true, path: "/" }));
  return [...readFolder("wiki", wiki), ...readFolder("blog", blog), ...retired];
}

/** What a link names: by title first, then by file name; on `site` first. */
export function findPage(target, pages, site) {
  const wanted = key(target);
  const own = pages.filter((page) => page.site === site);
  const titled = (page) => key(page.title) === wanted;
  const named = (page) => page.names.some((name) => key(name) === wanted);
  return own.find(titled) ?? own.find(named) ?? pages.find(titled) ?? pages.find(named);
}

/**
 * The links in a run of text, in order, with the text between them.
 * @returns {Array<{ text: string } | { target: string, heading: string | undefined, shown: string, raw: string }>}
 */
export function splitLinks(text) {
  const parts = [];
  let last = 0;
  for (const match of text.matchAll(LINK)) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index) });
    const [name, ...rest] = match[1].split("#");
    const heading = rest.length > 0 ? rest.join("#").trim() : undefined;
    parts.push({ target: name.trim(), heading, shown: (match[2] ?? match[1]).trim(), raw: match[0] });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

export const missing = (file, raw) => `${file}: ${raw} links to no page or post. Create it first; a draft will do`;

/** Markdown with its code taken out: what is in code is not a link. */
const prose = (source) =>
  source
    .replace(/^---\r?\n[\s\S]*?\r?\n---/, "")
    .replace(/^(```|~~~)[\s\S]*?^\1[^\n]*$/gm, "")
    .replace(/`[^`\n]*`/g, "");

/** Where a link goes from `site`, or undefined to show its words alone: it
 *  names nothing, or a draft (which only the dev server links, on its own site). */
function hrefOf(part, page, site, lenient) {
  if (page === undefined || (page.draft && !(lenient && page.site === site))) return undefined;
  return `${page.site === site ? "" : ORIGIN[page.site]}${page.path}${part.heading === undefined ? "" : `#${headingId(part.heading)}`}`;
}

/**
 * Markdown with its links made ordinary: `[words](address)`, or the words
 * alone for a draft or for nothing. Code is left as it is. For copies of a
 * page that are not built from its HTML (the apex's /about.md and /about.txt);
 * the build has already failed on a link to nothing.
 */
export function plainLinks(markdown, pages, site) {
  return markdown
    .split(/(^(?:```|~~~)[\s\S]*?^(?:```|~~~)[^\n]*$|`[^`\n]*`)/m)
    .map((piece, i) =>
      i % 2 === 1
        ? piece
        : splitLinks(piece)
            .map((part) => {
              if ("text" in part) return part.text;
              const href = hrefOf(part, findPage(part.target, pages, site), site, false);
              return href === undefined ? part.shown : `[${part.shown}](${href})`;
            })
            .join(""),
    )
    .join("");
}

/** Every link in a Markdown file that names nothing, as lines to show. */
export function problemsIn(file, source, pages, site) {
  const problems = [];
  for (const part of splitLinks(prose(source))) {
    if ("target" in part && findPage(part.target, pages, site) === undefined) problems.push(missing(file, part.raw));
  }
  return problems;
}

/**
 * The remark plugin, for the site named (`wiki`, `blog` or `apex`). `wiki` and `blog`
 * are the two content folders. With `lenient` (the dev server) a draft on
 * this site is linked like any page, and a link to nothing is left as its
 * words: writing is not interrupted, publishing is.
 */
export function remarkWikiLinks({ site, wiki, blog, lenient = false }) {
  return () => (tree, file) => {
    const pages = readPages({ wiki, blog });
    const name = file.path ? basename(file.path) : "a page";
    // A draft is not published, so what it links to is not checked yet.
    const draft = file.data?.astro?.frontmatter?.draft === true;
    const problems = [];
    const walk = (node) => {
      if (!Array.isArray(node.children) || node.type === "link" || node.type === "linkReference") return;
      node.children = node.children.flatMap((child) => {
        if (child.type !== "text") {
          walk(child);
          return [child];
        }
        return splitLinks(child.value).map((part) => {
          if ("text" in part) return { type: "text", value: part.text };
          const page = findPage(part.target, pages, site);
          if (page === undefined && !lenient && !draft) problems.push(missing(name, part.raw));
          const url = hrefOf(part, page, site, lenient);
          if (url === undefined) return { type: "text", value: part.shown };
          return { type: "link", url, children: [{ type: "text", value: part.shown }] };
        });
      });
    };
    walk(tree);
    apostrophes(tree);
    if (problems.length > 0) throw new Error(problems.join("\n"));
  };
}

/**
 * An apostrophe straight after a link ("[[Small Council]]'s") starts a text node of its own, and the typographer, seeing no letter before it,
 * turns it into an opening quote (‘). It is an apostrophe: written as one here, before it can be mistaken.
 */
export function apostrophes(node) {
  if (!Array.isArray(node.children)) return;
  node.children.forEach((child, i) => {
    if (i > 0 && child.type === "text" && node.children[i - 1].type === "link" && /^'(?=\p{L})/u.test(child.value)) child.value = `\u2019${child.value.slice(1)}`;
    apostrophes(child);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, wiki, blog, ...files] = process.argv.slice(2);
  if (command !== "check" || wiki === undefined || blog === undefined) {
    console.error("usage: wikilinks.mjs check <wiki pages folder> <blog posts folder> [file.md ...]");
    process.exit(2);
  }
  const pages = readPages({ wiki, blog });
  const folder = { wiki: resolve(wiki), blog: resolve(blog) };
  const wanted = files.length === 0 ? undefined : new Set(files.map((file) => resolve(file)));
  const problems = pages
    .filter((page) => !page.draft && (wanted === undefined || wanted.has(join(folder[page.site], page.file))))
    .flatMap((page) => problemsIn(page.file, readFileSync(join(folder[page.site], page.file), "utf8"), pages, page.site));
  for (const problem of problems) console.log(problem);
  process.exit(problems.length > 0 ? 1 : 0);
}
