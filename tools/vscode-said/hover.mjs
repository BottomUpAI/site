// Pure pieces of the hover: no VS Code API here, so node --test can run them.
// The store layout and front matter are those of packages/ui/src/authorship/store.ts;
// this file parses the simple `key: value` front matter itself so the extension
// needs no build step and no dependencies.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;
const QUOTE_TAG = /<!--\s*quote:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s*-->/g;
const MAX_BODY_LINES = 20;

const unquote = (raw) => {
  const value = raw.trim();
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    return value.slice(1, -1).replace(/\\(["\\nt])/g, (_, c) => ({ n: "\n", t: "\t" })[c] ?? c);
  }
  if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1).replace(/''/g, "'");
  return value;
};

/** Parses a store file into a StoreEntry-shaped object, or undefined without front matter or `by`. */
export const parseEntry = (source) => {
  const match = FRONT_MATTER.exec(source);
  if (!match) return undefined;
  const fields = {};
  for (const line of match[1].split(/\r?\n/)) {
    const pair = /^([A-Za-z_]+):(.*)$/.exec(line);
    if (pair) fields[pair[1]] = unquote(pair[2]);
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

/** The uuid of the quote tag covering this column of the line, if any. */
export const tagAt = (line, character) => {
  for (const match of line.matchAll(QUOTE_TAG)) {
    if (character >= match.index && character < match.index + match[0].length) return match[1];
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
