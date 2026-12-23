// Pure pieces of the hover: no VS Code API here, so node --test can run them.
// The store layout and front matter are those of packages/ui/src/authorship/store.ts;
// this file parses the simple `key: value` front matter itself so the extension
// needs no build step and no dependencies.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;
const QUOTE_TAG = /<!--\s*quote:\s*([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s*-->/g;
const MAX_BODY_LINES = 20;

// The YAML 1.2 double-quoted escapes with a fixed meaning; \x \u \U carry hex digits.
const ESCAPES = {
  0: "\0", a: "\x07", b: "\b", t: "\t", "\t": "\t", n: "\n", v: "\v", f: "\f", r: "\r", e: "\x1b",
  " ": " ", '"': '"', "/": "/", "\\": "\\", N: "\x85", _: "\xa0", L: "\u2028", P: "\u2029",
};
const HEX_ESCAPE = { x: 2, u: 4, U: 8 };

// Decodes the inside of a double-quoted scalar, or undefined for an escape it does not know.
const unescape = (inner) => {
  let out = "";
  for (let i = 0; i < inner.length; i++) {
    if (inner[i] !== "\\") {
      out += inner[i];
      continue;
    }
    const c = inner[++i];
    if (c in HEX_ESCAPE) {
      const digits = inner.slice(i + 1, i + 1 + HEX_ESCAPE[c]);
      if (digits.length !== HEX_ESCAPE[c] || !/^[0-9a-fA-F]+$/.test(digits)) return undefined;
      const code = parseInt(digits, 16);
      if (code > 0x10ffff) return undefined;
      out += String.fromCodePoint(code);
      i += digits.length;
    } else if (Object.hasOwn(ESCAPES, c)) {
      out += ESCAPES[c];
    } else {
      return undefined;
    }
  }
  return out;
};
const BLOCK_SCALAR = /^[|>][+-]?\d?[+-]?$/;

// One-line values only: plain, "double-quoted" (YAML escapes) or 'single-quoted'.
// Returns undefined for anything else (block scalars, values that run onto another line).
const readValue = (raw) => {
  const value = raw.trim();
  if (BLOCK_SCALAR.test(value)) return undefined;
  if (value.startsWith('"')) {
    const quoted = /^"((?:[^"\\]|\\[\s\S])*)"$/.exec(value);
    if (!quoted) return undefined;
    return unescape(quoted[1]);
  }
  if (value.startsWith("'")) {
    const quoted = /^'((?:[^']|'')*)'$/.exec(value);
    return quoted ? quoted[1].replace(/''/g, "'") : undefined;
  }
  return value;
};

/** Parses a store file into a StoreEntry-shaped object, or undefined if it has no front matter, no `by`, or metadata that is not one line per key. */
export const parseEntry = (source) => {
  const match = FRONT_MATTER.exec(source);
  if (!match) return undefined;
  const fields = {};
  for (const line of match[1].split(/\r?\n/)) {
    if (/^\s/.test(line)) return undefined; // indented continuation: folded or nested YAML
    const pair = /^([A-Za-z_]+):([\s\S]*)$/.exec(line);
    if (!pair) continue;
    const value = readValue(pair[2]);
    if (value === undefined) return undefined;
    fields[pair[1]] = value;
  }
  if (!fields.by) return undefined;
  const entry = { id: fields.id ?? "", by: fields.by, body: match[2].trim() };
  for (const key of ["model", "source", "made"]) if (fields[key]) entry[key] = fields[key];
  return entry;
};

/** The Markdown shown in the hover: the metadata, then the first 20 lines of the body. */
export const hoverText = (entry) => {
  const meta = [`**By:** ${entry.by}`];
  if (entry.model) meta.push(`**Model:** ${entry.model}`);
  if (entry.source) meta.push(`**Source:** ${entry.source}`);
  if (entry.made) meta.push(`**Made:** ${entry.made}`);
  const lines = entry.body.split("\n");
  const shown = lines.slice(0, MAX_BODY_LINES).join("\n");
  const rest = lines.length - MAX_BODY_LINES;
  return `${meta.join("  \n")}\n\n---\n\n${shown}${rest > 0 ? `\n\n… ${rest} more lines` : ""}`;
};

/** The uuid and column span ({ id, start, end }) of the quote tag covering this column of the line, if any. */
export const tagAt = (line, character) => {
  for (const match of line.matchAll(QUOTE_TAG)) {
    const end = match.index + match[0].length;
    if (character >= match.index && character < end) return { id: match[1], start: match.index, end };
  }
  return undefined;
};

/** Walks up from a document to the folder that holds content/store/ and returns that store directory. */
export const findStore = (documentPath) => {
  let dir = dirname(documentPath);
  for (;;) {
    const candidate = join(dir, "content", "store");
    if (existsSync(candidate)) return candidate;
    const parent = dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
};

/** The hover text for one id as seen from one document. Never throws. */
export const hoverFor = (documentPath, id) => {
  const missing = `No store entry for ${id}`;
  try {
    const store = findStore(documentPath);
    if (!store) return missing;
    const file = join(store, id.charAt(0), id.charAt(1), `${id}.md`);
    if (!existsSync(file)) return missing;
    const entry = parseEntry(readFileSync(file, "utf8"));
    return entry ? hoverText(entry) : `Store entry ${id} is unreadable (no front matter or no "by")`;
  } catch (error) {
    return `Store entry ${id} is unreadable: ${error.message}`;
  }
};
