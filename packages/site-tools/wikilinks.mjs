#!/usr/bin/env node
// [[Wiki links]] between the wiki's pages.
//
//   [[Mathematics]]                  a page, by its title or its file name
//   [[Mathematics|a long history]]   the same, with other words shown
//   [[Mathematics#School]]           a heading on it
//
// What a link becomes depends on the page it names:
//
//   a published page    a link to it
//   a draft             its words, unlinked, until the draft is published
//   no page at all      an error: the build fails, and nothing is published
//
// So a page must exist, at least as a draft, before another can point at it.
// [[WRITE: …]] placeholders are not links and are left alone.
//
// As a command, checks files without building anything:
//
//   node wikilinks.mjs check <pages folder> [file.md ...]
//
// prints one line for each link to no page and exits 1 if there are any. With
// no files named, every page that is not a draft is checked.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

/** @typedef {{ slug: string, title: string, draft: boolean }} WikiPage */

const LINK = /\[\[(?!WRITE:)([^\[\]|\n]+?)(?:\|([^\[\]\n]+?))?\]\]/g;

/** Case, accents and spacing aside; a file name's hyphens count as spaces. */
const key = (text) =>
  text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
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

/** Every page in a folder, drafts included, with what a link needs to know. */
export function readPages(dir) {
  if (!existsSync(dir)) return [];
  /** @type {WikiPage[]} */
  const pages = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".md") || entry.name.startsWith(".") || entry.name.startsWith("_")) continue;
    const head = frontMatter(readFileSync(join(dir, entry.name), "utf8"));
    const slug = entry.name.slice(0, -".md".length);
    const title = /^title:\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^']|'')*)'|(.*?))\s*$/m.exec(head);
    pages.push({
      slug,
      title: (title?.[1]?.replace(/\\(.)/g, "$1") ?? title?.[2]?.replace(/''/g, "'") ?? title?.[3] ?? slug).trim(),
      draft: /^draft:\s*true\s*(#.*)?$/m.test(head),
    });
  }
  return pages.sort((a, b) => (a.slug < b.slug ? -1 : 1));
}

/** The page a link names: by title first, then by file name. */
export function findPage(target, pages) {
  const wanted = key(target);
  return pages.find((page) => key(page.title) === wanted) ?? pages.find((page) => key(page.slug) === wanted);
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

export const missing = (file, raw) => `${file}: ${raw} links to no page. Create the page first; a draft will do`;

/** Markdown with its code taken out: what is in code is not a link. */
const prose = (source) =>
  source
    .replace(/^---\r?\n[\s\S]*?\r?\n---/, "")
    .replace(/^(```|~~~)[\s\S]*?^\1[^\n]*$/gm, "")
    .replace(/`[^`\n]*`/g, "");

/** Every link in a Markdown file that names no page, as lines to show. */
export function problemsIn(file, source, pages) {
  const problems = [];
  for (const part of splitLinks(prose(source))) {
    if ("target" in part && findPage(part.target, pages) === undefined) problems.push(missing(file, part.raw));
  }
  return problems;
}

/**
 * The remark plugin. `dir` is the pages folder. With `lenient` (the dev
 * server) a draft is linked like any page, and a link to no page is left as
 * its words: writing is not interrupted, publishing is.
 */
export function remarkWikiLinks({ dir, lenient = false }) {
  return () => (tree, file) => {
    const pages = readPages(dir);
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
          const page = findPage(part.target, pages);
          if (page === undefined && !lenient && !draft) problems.push(missing(name, part.raw));
          if (page === undefined || (page.draft && !lenient)) return { type: "text", value: part.shown };
          const url = `/${page.slug}/${part.heading === undefined ? "" : `#${headingId(part.heading)}`}`;
          return { type: "link", url, children: [{ type: "text", value: part.shown }] };
        });
      });
    };
    walk(tree);
    if (problems.length > 0) throw new Error(problems.join("\n"));
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, dir, ...files] = process.argv.slice(2);
  if (command !== "check" || dir === undefined) {
    console.error("usage: wikilinks.mjs check <pages folder> [file.md ...]");
    process.exit(2);
  }
  const pages = readPages(dir);
  const drafts = new Set(pages.filter((page) => page.draft).map((page) => `${page.slug}.md`));
  const names = files.length > 0 ? files.map((file) => basename(file)) : pages.filter((page) => !page.draft).map((page) => `${page.slug}.md`);
  const problems = names
    .filter((file) => !drafts.has(file) && existsSync(join(dir, file)))
    .flatMap((file) => problemsIn(file, readFileSync(join(dir, file), "utf8"), pages));
  for (const problem of problems) console.log(problem);
  process.exit(problems.length > 0 ? 1 : 0);
}
