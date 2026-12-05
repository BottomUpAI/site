// Converts a Jupyter notebook (nbformat 4) into what a notebook page renders:
// the title, each cell's HTML, each output, and the image files those outputs
// and the Markdown cells reference.
//
// A notebook may be anyone's, so the only thing that fails here is a file that
// isn't an nbformat 4 notebook. Whatever else can't be shown (an output type
// with no renderer, an image on another host, a link into the author's own
// machine) becomes a visible note on the page and a line in `warnings`.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, posix } from "node:path";
import { createMarkdownProcessor, rehypeHeadingIds, rehypeShiki } from "@astrojs/markdown-remark";
import type { Element, ElementContent, Root } from "hast";
import rehypeRaw from "rehype-raw";
import { z } from "astro/zod";
import { SHIKI } from "@bottomuplabs/ui/shiki";
import { isNotebook } from "./catalog.ts";
import { createSanitizer } from "./sanitize.ts";

// ---------- nbformat 4, the subset we read ----------

// nbformat stores multiline strings either whole or as a list of lines.
const multiline = z.union([z.string(), z.array(z.string())]).transform((v) => (Array.isArray(v) ? v.join("") : v));

const WIDGET = "application/vnd.jupyter.widget-view+json";
// A MIME bundle's values are text for the types rendered here, and anything
// at all (JSON objects, widget models) for the rest.
const mimeBundle = z.record(z.string(), z.unknown());

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
/** The `type` field of something that isn't one of the shapes nbformat defines. */
const typeOf = (key: string) => (value: unknown) => {
  const type = isObject(value) ? value[key] : undefined;
  return { [key]: "unknown" as const, was: typeof type === "string" ? type : "unknown" };
};

const outputSchema = z.union([
  z.discriminatedUnion("output_type", [
    z.object({ output_type: z.literal("stream"), name: z.enum(["stdout", "stderr"]), text: multiline }),
    z.object({ output_type: z.literal("execute_result"), data: mimeBundle }),
    z.object({ output_type: z.literal("display_data"), data: mimeBundle }),
    z.object({ output_type: z.literal("error"), traceback: z.array(z.string()) }),
  ]),
  z.unknown().transform(typeOf("output_type") as (value: unknown) => { output_type: "unknown"; was: string }),
]);

const cellSchema = z.union([
  z.discriminatedUnion("cell_type", [
    z.object({ cell_type: z.literal("markdown"), source: multiline, attachments: z.unknown().optional() }),
    z.object({ cell_type: z.literal("code"), source: multiline, outputs: z.array(outputSchema).default([]) }),
    z.object({ cell_type: z.literal("raw") }),
  ]),
  z.unknown().transform(typeOf("cell_type") as (value: unknown) => { cell_type: "unknown"; was: string }),
]);


// ---------- what a page renders ----------

export type Output =
  | { kind: "text"; text: string; stream: "stdout" | "stderr" | "result" | "error" }
  | { kind: "image"; file: string; width: number; height: number }
  | { kind: "widget" }
  /** Something with no renderer; the page says so. */
  | { kind: "unrendered"; types: string[] };

export type Cell =
  | { kind: "markdown"; html: string }
  | { kind: "code"; number: number; html: string; outputs: Output[] };

export type Image = { file: string; base64: string };

/** `title` is plain text (for <title> and sorting); `titleHtml` keeps the
 *  heading's inline Markdown (code, emphasis) for the page's <h1>. */
export type RenderedNotebook = {
  title: string;
  titleHtml: string;
  cells: Cell[];
  images: Image[];
  /** The first paragraph as plain text, at most 240 characters; "" if there is none. */
  summary: string;
  /** What couldn't be shown as written: "<where>: cell 12: …". */
  warnings: string[];
};

// ---------- helpers ----------

// Terminal colour codes (uv, pip, tracebacks) and other CSI sequences.
const ANSI = /\x1b\[[0-?]*[ -/]*[@-~]/g;

/** Plain text as a terminal would leave it: no escape codes, and a carriage
 *  return overwrites its line (progress bars keep only their last state). */
export function terminalText(text: string): string {
  return text
    .replace(ANSI, "")
    .split("\n")
    .map((line) => line.slice(line.lastIndexOf("\r") + 1))
    .join("\n")
    .trimEnd();
}

/** Width and height from a PNG's IHDR chunk. */
export function pngSize(png: Buffer): { width: number; height: number } {
  const signature = "89504e470d0a1a0a";
  if (png.length < 24 || png.subarray(0, 8).toString("hex") !== signature || png.toString("ascii", 12, 16) !== "IHDR") {
    throw new Error("image/png output is not a PNG");
  }
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

/** An image's file extension (by its bytes, not its name) and, where the
 *  format records it, its size. */
export function imageInfo(bytes: Buffer): { ext: string; width?: number | undefined; height?: number | undefined } | undefined {
  // A truncated or mislabelled file reads past its end or fails its signature:
  // then it isn't an image this can describe.
  try {
    return readImageInfo(bytes);
  } catch {
    return undefined;
  }
}

function readImageInfo(bytes: Buffer): { ext: string; width?: number | undefined; height?: number | undefined } | undefined {
  const ascii = (start: number, end: number) => bytes.toString("ascii", start, end);
  if (ascii(1, 4) === "PNG") return { ext: "png", ...pngSize(bytes) };
  if (ascii(0, 4) === "GIF8") return { ext: "gif", width: bytes.readUInt16LE(6), height: bytes.readUInt16LE(8) };
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") {
    const chunk = ascii(12, 16);
    if (chunk === "VP8X") return { ext: "webp", width: 1 + bytes.readUIntLE(24, 3), height: 1 + bytes.readUIntLE(27, 3) };
    if (chunk === "VP8L") {
      const bits = bytes.readUInt32LE(21);
      return { ext: "webp", width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (chunk === "VP8 ") return { ext: "webp", width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
    return { ext: "webp" };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    // Walk the segments to the frame header (SOFn, but not DHT, JPG or DAC).
    for (let i = 2; i + 9 < bytes.length; ) {
      if (bytes[i] !== 0xff) break;
      const marker = bytes[i + 1]!;
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { ext: "jpg", height: bytes.readUInt16BE(i + 5), width: bytes.readUInt16BE(i + 7) };
      }
      i += 2 + bytes.readUInt16BE(i + 2);
    }
    return { ext: "jpg" };
  }
  const svg = /<svg\b[^>]*>/.exec(bytes.toString("utf8", 0, 4096))?.[0];
  if (svg !== undefined) {
    const px = (name: string) => {
      const value = new RegExp(`\\s${name}="(\\d+)(?:px)?"`).exec(svg)?.[1];
      return value === undefined ? undefined : Number(value);
    };
    return { ext: "svg", width: px("width"), height: px("height") };
  }
  return undefined;
}

export type RenderOptions = {
  /** The page's URL directory, which images are served from: "/notebooks/<slug>/". */
  base?: string;
  /** Reads a file by its path relative to the notebook's directory, or undefined if there isn't one. */
  readFile?: (path: string) => Buffer | undefined;
  /** The title from index.yaml, which wins over the notebook's own. */
  title?: string | undefined;
  /** The title when neither index.yaml nor the notebook has one: its file name. */
  fallbackTitle?: string | undefined;
};

/** A `readFile` for RenderOptions: files under `dir`, the notebook's directory. */
export function readFrom(dir: string): (path: string) => Buffer | undefined {
  return (path) => {
    const file = join(dir, path);
    return existsSync(file) && statSync(file).isFile() ? readFileSync(file) : undefined;
  };
}

type FoundImage = { src: string; width?: number | undefined; height?: number | undefined } | { missing: string };

const text = (value: string): ElementContent => ({ type: "text", value });
const element = (tagName: string, properties: Element["properties"], children: ElementContent[]): Element => ({
  type: "element",
  tagName,
  properties,
  children,
});

/** Rehype plugin: points each <img> in a Markdown cell at its file, which
 *  `image` reads from the notebook's directory and stores. An image that can't
 *  be served (the production CSP allows only same-origin images) is replaced
 *  by a note naming it. */
function rehypeLocalImages(image: (src: string) => FoundImage) {
  const walk = (node: Root | Element, inLink: boolean) => {
    node.children = node.children.map((child) => {
      if (child.type !== "element") return child;
      if (child.tagName !== "img") {
        walk(child, inLink || child.tagName === "a");
        return child;
      }
      const found = image(String(child.properties.src ?? ""));
      if ("missing" in found) {
        const linked = /^https?:\/\//i.test(found.missing) && !inLink;
        return element("span", { className: ["not-shown"] }, [
          text("Image not shown: "),
          linked ? element("a", { href: found.missing }, [text(found.missing)]) : text(found.missing),
        ]);
      }
      child.properties.src = found.src;
      if (found.width !== undefined && found.height !== undefined) {
        child.properties.width = found.width;
        child.properties.height = found.height;
      }
      child.properties.loading = "lazy";
      child.properties.decoding = "async";
      return child;
    }) as typeof node.children;
  };
  return () => (tree: Root) => walk(tree, false);
}

/** Rehype plugin: keeps links that work on the site (web addresses, mail,
 *  fragments of the page) and replaces any other with its text. A relative
 *  link pointed at a file beside the notebook on its author's machine. */
function rehypeWebLinks(removed: (href: string) => void) {
  const walk = (node: Root | Element) => {
    const kept: (typeof node.children)[number][] = [];
    for (const child of node.children) {
      if (child.type === "element") walk(child);
      const href = child.type === "element" && child.tagName === "a" ? child.properties.href : undefined;
      const target = href === undefined ? "#" : String(href).trim();
      if (child.type !== "element" || target.startsWith("#") || /^(https?:\/\/|mailto:)/i.test(target)) {
        kept.push(child);
        continue;
      }
      removed(String(href));
      kept.push(...child.children);
    }
    node.children = kept as typeof node.children;
  };
  return () => (tree: Root) => walk(tree);
}

/** Rehype plugin: a table column's alignment as a class ("align-right"). GFM
 *  tables write it as the `align` attribute, which HTML has dropped. */
function rehypeTableAlign() {
  const walk = (node: Root | Element) => {
    for (const child of node.children) {
      if (child.type !== "element") continue;
      const align = child.properties["align"];
      if ((child.tagName === "td" || child.tagName === "th") && typeof align === "string" && /^(left|center|right)$/.test(align)) {
        child.properties["className"] = [`align-${align}`];
      }
      delete child.properties["align"];
      walk(child);
    }
  };
  return (tree: Root) => walk(tree);
}

/** Rehype plugin: names a task list's checkboxes ("Done", "Not done"). GFM
 *  writes them with no label, which a screen reader announces as just "checkbox". */
function rehypeTaskLabels() {
  const walk = (node: Root | Element) => {
    for (const child of node.children) {
      if (child.type !== "element") continue;
      if (child.tagName === "input" && child.properties["type"] === "checkbox") {
        child.properties["ariaLabel"] = child.properties["checked"] === true ? "Done" : "Not done";
      }
      walk(child);
    }
  };
  return (tree: Root) => walk(tree);
}

/** Rehype plugin: every id in a notebook is unique. Cells are rendered one at
 *  a time, so two headings with the same text would otherwise share an id; the
 *  second becomes "<id>-2". Links within the cell follow a renamed id. */
function rehypeUniqueIds(seen: Set<string>) {
  return () => (tree: Root) => {
    const renamed = new Map<string, string>();
    const links: Element[] = [];
    const walk = (node: Root | Element) => {
      for (const child of node.children) {
        if (child.type !== "element") continue;
        const id = child.properties.id;
        if (typeof id === "string" && id !== "") {
          let unique = id;
          for (let n = 2; seen.has(unique); n++) unique = `${id}-${n}`;
          seen.add(unique);
          if (unique !== id) {
            child.properties.id = unique;
            if (!renamed.has(id)) renamed.set(id, unique);
          }
        }
        if (child.tagName === "a") links.push(child);
        walk(child);
      }
    };
    walk(tree);
    for (const link of links) {
      const href = link.properties.href;
      const target = typeof href === "string" && href.startsWith("#") ? renamed.get(href.slice(1)) : undefined;
      if (target !== undefined) link.properties.href = `#${target}`;
    }
  };
}

/** A fence longer than any backtick run in the code, so code can't close it. */
function fence(code: string, lang: string): string {
  const longest = Math.max(2, ...[...code.matchAll(/`+/g)].map((m) => m[0].length));
  const ticks = "`".repeat(longest + 1);
  return `${ticks}${lang}\n${code}\n${ticks}\n`;
}

/** The page's <h1> is the notebook title, so any other top-level heading in a
 *  cell becomes an <h2>. */
function rehypeDemoteH1() {
  const walk = (node: Root | Element) => {
    for (const child of node.children) {
      if (child.type !== "element") continue;
      if (child.tagName === "h1") child.tagName = "h2";
      walk(child);
    }
  };
  return (tree: Root) => walk(tree);
}

const TITLE = /^#[ \t]+(.+?)[ \t#]*$/m;

const escapeHtml = (value: string) => value.replace(/&/g, "&#x26;").replace(/</g, "&#x3C;").replace(/>/g, "&#x3E;");

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** Text content of an HTML fragment: tags dropped, character references decoded. */
export function htmlToText(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (ref, name: string) => {
      if (name[0] === "#") {
        const code = name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
        return String.fromCodePoint(code);
      }
      return ENTITIES[name.toLowerCase()] ?? ref;
    });
}

// ---------- conversion ----------

const SUMMARY_LENGTH = 240;

/** The first paragraph with any words in it, as plain text. */
function summarize(cells: Cell[]): string {
  for (const cell of cells) {
    if (cell.kind !== "markdown") continue;
    for (const [, inner] of cell.html.matchAll(/<p>([\s\S]*?)<\/p>/g)) {
      const words = htmlToText(inner!.replace(/<span class="not-shown">[\s\S]*?<\/span>/g, ""))
        .replace(/\s+/g, " ")
        .trim();
      if (words === "") continue;
      if (words.length <= SUMMARY_LENGTH) return words;
      const cut = words.slice(0, SUMMARY_LENGTH - 1);
      return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[\s.,;:–—-]+$/, "")}…`;
    }
  }
  return "";
}

/** A MIME bundle entry as text, if it is text. */
function mimeText(data: Record<string, unknown>, type: string): string | undefined {
  const value = data[type];
  if (typeof value === "string") return value;
  if (Array.isArray(value) && value.every((line) => typeof line === "string")) return value.join("");
  return undefined;
}

/**
 * @param json the .ipynb file's text
 * @param where a name for error messages and warnings
 * @throws if the file isn't JSON or isn't an nbformat 4 notebook; nothing else
 */
export async function renderNotebook(json: string, where: string, options: RenderOptions = {}): Promise<RenderedNotebook> {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error(`${where}: not valid JSON`);
  }
  // The same test the catalog (and so the commit check) applies: whatever
  // passes it renders, with anything unshowable left out and warned about.
  if (!isNotebook(data)) throw new Error(`${where}: not an nbformat 4 notebook`);
  const notebook = { cells: data.cells.map((cell) => cellSchema.parse(cell)) };
  const metadata = isObject(data["metadata"]) ? data["metadata"] : {};
  const languageInfo = isObject(metadata["language_info"]) ? metadata["language_info"]["name"] : undefined;
  // It goes into a code fence, so it has to look like a language's name.
  const language = typeof languageInfo === "string" && /^[\w+#.-]+$/.test(languageInfo) ? languageInfo : "python";

  let number = 0; // the cell being rendered, for warnings
  const warnings: string[] = [];
  const warn = (message: string) => warnings.push(`${where}: cell ${number}: ${message}`);

  // The title: index.yaml's, else the first cell's leading "# heading", else
  // the first such heading anywhere, else the file's name. A leading heading
  // is dropped from the body either way, since the page shows the title as its <h1>.
  const first = notebook.cells[0];
  const firstSource = first?.cell_type === "markdown" ? first.source.trimStart() : "";
  const leading = TITLE.exec(firstSource);
  const leadingTitle = leading !== null && firstSource.indexOf(leading[0]) === 0 ? leading : null;
  const anyTitle = () => {
    for (const cell of notebook.cells) {
      const found = cell.cell_type === "markdown" ? TITLE.exec(cell.source) : null;
      if (found !== null) return found[1];
    }
    return undefined;
  };
  const titleSource = options.title ?? leadingTitle?.[1] ?? anyTitle();

  const images = new Map<string, Image>();
  /** Stores an image's bytes under a content-hash name, and says where it's served. */
  const store = (bytes: Buffer, ext: string) => {
    const file = `${createHash("sha256").update(bytes).digest("hex").slice(0, 16)}.${ext}`;
    images.set(file, { file, base64: bytes.toString("base64") });
    return file;
  };

  let attachments: unknown; // the Markdown cell being rendered's
  const markdownImage = (src: string): FoundImage => {
    const missing = (why: string): FoundImage => {
      warn(`image ${src} not shown (${why})`);
      return { missing: src };
    };
    let bytes: Buffer | undefined;
    let name = src;
    if (src.startsWith("attachment:")) {
      const bundle = isObject(attachments) ? attachments[src.slice("attachment:".length)] : undefined;
      const base64 = isObject(bundle) ? Object.keys(bundle).map((type) => mimeText(bundle, type)).find((v) => v !== undefined) : undefined;
      if (base64 === undefined) return missing("no such attachment");
      bytes = Buffer.from(base64.replace(/\s/g, ""), "base64");
    } else {
      try {
        name = posix.normalize(decodeURI(src));
      } catch {
        // A malformed escape: look for the file as written.
      }
      if (name === "" || /^[a-z][a-z\d+.-]*:|^\/|^\.\.(\/|$)/i.test(name)) {
        return missing("the site serves only images stored beside the notebook");
      }
      bytes = options.readFile?.(name);
      if (bytes === undefined) return missing("no such file beside the notebook");
    }
    const info = imageInfo(bytes);
    if (info === undefined) return missing("not a PNG, JPEG, GIF, WebP or SVG image");
    return { src: `${options.base ?? ""}${store(bytes, info.ext)}`, width: info.width, height: info.height };
  };

  const sanitizer = createSanitizer();
  const ids = new Set<string>();
  const markdown = await createMarkdownProcessor({
    // Highlighting is done below, after raw HTML has been parsed and cut down,
    // so nothing written in a cell can pass for highlighted code.
    syntaxHighlight: false,
    rehypePlugins: [
      sanitizer.mark,
      // rehype-raw here, so HTML written inline in a cell (an <img> tag, say)
      // is elements the plugins after it see, not an opaque string. Astro runs
      // it again last, when there's nothing left for it to do.
      rehypeRaw,
      sanitizer.sanitize((removed) => warn(`removed from raw HTML: ${removed.join(", ")}`)),
      [rehypeShiki, SHIKI],
      rehypeDemoteH1,
      rehypeTableAlign,
      rehypeTaskLabels,
      rehypeWebLinks((href) => warn(`link to ${href} removed (only web addresses and #fragments work on the site)`)),
      rehypeLocalImages(markdownImage),
      rehypeHeadingIds,
      rehypeUniqueIds(ids),
    ],
  });
  const html = async (source: string) => (await markdown.render(source)).code;

  // Rendered as a paragraph (so it isn't demoted or given an id), then unwrapped.
  // A leading "00." or "- " would start a list, so it's escaped. A file name
  // isn't Markdown, so it's shown as it is.
  const fallbackTitleHtml = escapeHtml(options.fallbackTitle ?? where);
  let titleHtml = fallbackTitleHtml;
  if (titleSource !== undefined) {
    try {
      const rendered = (await html(titleSource.replace(/^(\d+)([.)])/, "$1\\$2").replace(/^([-+*])(\s)/, "\\$1$2")))
        .trim()
        .replace(/^<p>([\s\S]*)<\/p>$/, "$1");
      // A title with no words left (it was only markup) is no title.
      if (htmlToText(rendered).trim() !== "") titleHtml = rendered;
    } catch {
      // Unrenderable: the file's name stands in.
    }
  }

  const cells: Cell[] = [];
  for (const [index, cell] of notebook.cells.entries()) {
    number = index + 1;
    // One cell that can't be rendered (markup nested thousands deep, say)
    // costs that cell, not the notebook or the build.
    try {
      if (cell.cell_type === "raw") continue;
      if (cell.cell_type === "unknown") {
        warn(`unknown cell type ${cell.was} skipped`);
        continue;
      }

      if (cell.cell_type === "markdown") {
        attachments = cell.attachments;
        const source = index === 0 && leadingTitle !== null ? cell.source.trimStart().slice(leadingTitle[0].length) : cell.source;
        if (source.trim() !== "") cells.push({ kind: "markdown", html: await html(source) });
        continue;
      }

      if (cell.source.trim() === "" && cell.outputs.length === 0) continue;
      const outputs: Output[] = [];
      const unrendered = (types: string[]) => {
        warn(`output not shown (${types.join(", ")})`);
        outputs.push({ kind: "unrendered", types });
      };
      for (const output of cell.outputs) {
        if (output.output_type === "unknown") {
          unrendered([output.was]);
        } else if (output.output_type === "stream") {
          const shown = terminalText(output.text);
          if (shown !== "") outputs.push({ kind: "text", text: shown, stream: output.name });
        } else if (output.output_type === "error") {
          outputs.push({ kind: "text", text: terminalText(output.traceback.join("\n")), stream: "error" });
        } else if (output.data[WIDGET] !== undefined) {
          // A live widget needs a kernel and JavaScript; the static page notes
          // that it was there rather than showing its text/plain repr.
          outputs.push({ kind: "widget" });
        } else {
          const picture = mimeText(output.data, "image/png") ?? mimeText(output.data, "image/jpeg");
          const bytes = picture === undefined ? undefined : Buffer.from(picture.replace(/\s/g, ""), "base64");
          const info = bytes === undefined ? undefined : imageInfo(bytes);
          const plain = mimeText(output.data, "text/plain");
          if (bytes !== undefined && info?.width !== undefined && info.height !== undefined) {
            outputs.push({ kind: "image", file: store(bytes, info.ext), width: info.width, height: info.height });
          } else if (plain !== undefined) {
            const shown = terminalText(plain);
            if (shown !== "") outputs.push({ kind: "text", text: shown, stream: "result" });
          } else {
            unrendered(Object.keys(output.data));
          }
        }
      }
      cells.push({ kind: "code", number, html: await html(fence(cell.source.trimEnd(), language)), outputs });
    } catch (error) {
      const reason = error instanceof Error ? error.message.split("\n")[0]! : String(error);
      warn(`could not be shown (${reason})`);
      cells.push({ kind: "markdown", html: '<p><span class="not-shown">This cell could not be shown.</span></p>' });
    }
  }

  return { title: htmlToText(titleHtml), titleHtml, cells, images: [...images.values()], summary: summarize(cells), warnings };
}
