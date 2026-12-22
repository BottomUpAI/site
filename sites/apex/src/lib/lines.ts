import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import { parseTag } from "@bottomuplabs/ui/authorship/tags";
import { rehypeWriteMarkers } from "@bottomuplabs/ui/rehype-write-markers";
import { remarkWikiLinks } from "@bottomuplabs/site-tools/wikilinks.mjs";
import type { ElementContent, Root as HastRoot } from "hast";
import { contentDirs } from "./content-dirs.mjs";

// His line for the day. He writes it himself with `! today "…"`, which saves
// it as lines/YYYY-MM-DD.md: the line as he typed it plus a newline. No agent
// writes, edits or runs it. Home shows the newest file's line, read as inline
// Markdown, as his posts are (lineHtml).

/** A day file's name. Anything else in the folder (`_template.md`, notes,
 *  backups, a name like 2026-13-45.md that is no real date) is not a line. */
const DAY_FILE = /^(\d{4}-\d{2}-\d{2})\.md$/;

/** Whether `name` is a day file named for a real calendar date. */
function isDayFile(name: string): boolean {
  const date = DAY_FILE.exec(name)?.[1];
  if (date === undefined) return false;
  const t = Date.parse(`${date}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === date;
}

/** Where the lines are: src/content/pages/lines, unless LINES_DIR names
 *  another folder (the tests' fixtures: tests/fixtures/lines). */
export function linesDir(): string {
  const named = process.env["LINES_DIR"];
  return resolve(named === undefined || named === "" ? "src/content/pages/lines" : named);
}

/** The newest day's line: the file's text minus one final newline, nothing
 *  else trimmed. No folder, no day file or an empty one means no line. A file
 *  holding more than one line fails the build, naming the file. */
export function latestLine(dir: string = linesDir()): { date: string; text: string } | undefined {
  if (!existsSync(dir)) return undefined;
  const newest = readdirSync(dir)
    .filter(isDayFile)
    .sort()
    .at(-1);
  if (newest === undefined) return undefined;
  const file = join(dir, newest);
  const raw = readFileSync(file, "utf8");
  const text = raw.endsWith("\n") ? raw.slice(0, -1) : raw;
  if (/[\r\n]/.test(text)) throw new Error(`${file}: his line must be one line; this file holds more than one`);
  if (text === "") return undefined;
  return { date: DAY_FILE.exec(newest)![1]!, text };
}

/** Block constructs, which a one-line entry has no use for: off, so a line
 *  starting `# ` or `- ` or `> ` shows as typed. HTML (flow and inline) is off
 *  too, so `<b>` and a stray `<` are text, and an image is only a link to it.
 *  Inline Markdown
 *  stays: emphasis, links, autolinks, inline code, escapes. */
const OFF = [
  "blockQuote",
  "codeFenced",
  "codeIndented",
  "definition",
  "gfmFootnoteDefinition",
  "headingAtx",
  "htmlFlow",
  "htmlText",
  "labelStartImage",
  "list",
  "setextUnderline",
  "table",
  "thematicBreak",
];

/** A remark plugin turning the constructs above off in the parser. */
function inlineOnly(this: { data(key: "micromarkExtensions"): unknown[] | undefined; data(key: "micromarkExtensions", value: unknown[]): void }) {
  this.data("micromarkExtensions", [...(this.data("micromarkExtensions") ?? []), { disable: { null: OFF } }]);
}

/** A remark plugin: GFM makes a bare email address a mailto link (after the
 *  parser, so turning a construct off can't stop it); such a link, whose
 *  source starts with neither `[` nor `<`, goes back to its words. One he
 *  writes, `<a@b.c>` or `[a](mailto:…)`, stays. */
function noBareMailto() {
  type Node = { type: string; url?: string; position?: { start: { offset?: number } }; children?: Node[] };
  return (tree: Node, file: { value: unknown }) => {
    const source = String(file.value);
    const written = (link: Node) => {
      const at = link.position?.start.offset;
      return at !== undefined && (source[at] === "[" || source[at] === "<");
    };
    const walk = (node: Node): void => {
      if (!node.children) return;
      node.children = node.children.flatMap((child) => {
        walk(child);
        return child.type === "link" && child.url?.startsWith("mailto:") && !written(child) ? (child.children ?? []) : [child];
      });
    };
    walk(tree);
  };
}

const SAFE_LINK = /^(?:https?:|mailto:|[^:]*$)/i;

/** A rehype plugin: the one paragraph's contents, without the paragraph (Line
 *  draws its own <p>); a link to anything but http(s), mailto or a path on
 *  this site is shown as its words. */
function phrasing() {
  return (tree: HastRoot) => {
    const blocks = tree.children.filter((node) => !(node.type === "text" && node.value.trim() === ""));
    const [p] = blocks;
    if (blocks.length !== 1 || p?.type !== "element" || p.tagName !== "p") throw new Error("his line rendered as something other than one paragraph");
    const unlink = (nodes: ElementContent[]): ElementContent[] =>
      nodes.flatMap((node) => {
        if (node.type !== "element") return [node];
        node.children = unlink(node.children);
        return node.tagName === "a" && !SAFE_LINK.test(String(node.properties["href"] ?? "")) ? node.children : [node];
      });
    tree.children = unlink(p.children);
  };
}

/** His line as HTML: inline Markdown read as his posts are read (smart
 *  punctuation, [[links]] to the wiki and the blog, [[WRITE: …]] markers),
 *  with blocks and HTML shown as typed. The spaces around it are kept as they
 *  are (home.css shows them). An authorship tag in the line fails the build:
 *  the line is his alone, so nothing in it may bring in another voice. */
export async function lineHtml(text: string, dirs: { wiki: string; blog: string } = contentDirs(), file?: string): Promise<string> {
  for (const [comment] of text.matchAll(/<!--[\s\S]*?-->/g)) {
    let tag: unknown;
    try {
      tag = parseTag(comment);
    } catch {
      tag = comment;
    }
    if (tag !== null) throw new Error(`${file ?? "his line"}: his line holds an authorship tag (${comment}); the line is his words only`);
  }
  const [, before = "", middle = "", after = ""] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text) ?? [];
  if (middle === "") return text;
  const markdown = await createMarkdownProcessor({
    syntaxHighlight: false,
    remarkPlugins: [inlineOnly, noBareMailto, remarkWikiLinks({ site: "apex", ...dirs, lenient: process.argv.includes("dev") })],
    rehypePlugins: [rehypeWriteMarkers, phrasing],
  });
  // The file's path names it in an error (a [[link]] to nothing).
  const rendered = await markdown.render(middle, file === undefined ? {} : { fileURL: pathToFileURL(file) });
  return `${before}${rendered.code}${after}`;
}
