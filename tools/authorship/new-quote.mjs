// Writes one agent-text entry into the store and prints the tag that quotes it.
//   node tools/authorship/new-quote.mjs --by "Claude Code" [--model …] [--source …] [--made YYYY-MM-DD] < body.md
// --source is a plain description (a topic, a file path or a public URL), never
// a session id or a claude.ai link: the store is public.
// Nathan (or an agent, by adding only the tag) places the tag in a post; the
// agent's text itself never goes into his files.
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { stringify } from "yaml";
import { storePath } from "../../packages/ui/src/authorship/store.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

export const SESSION_LIKE = /claude\.ai|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** Writes the entry and returns its id and the tag that quotes it. Never overwrites a file. */
export const writeEntry = (storeDir, meta, body, newId = randomUUID) => {
  const by = meta?.by?.trim();
  if (!by) throw new Error('new-quote: "by" is required (--by "Claude Code")');
  const text = String(body ?? "").trim();
  if (!text) throw new Error("new-quote: the body is empty");
  if (meta.source && SESSION_LIKE.test(meta.source)) {
    throw new Error("new-quote: --source must be a plain description (topic, file path or public URL), not a session id or claude.ai link");
  }
  // Store metadata is one line per key: the VS Code hover reads it without a YAML parser.
  for (const key of ["by", "model", "source", "made"]) {
    if (/[\r\n]/.test(String(meta[key] ?? ""))) throw new Error(`new-quote: "${key}" must be a single line`);
  }
  const id = newId();
  const file = storePath(storeDir, id);
  if (existsSync(file)) throw new Error(`new-quote: ${file} already exists`);
  const front = { id, by };
  for (const key of ["model", "source", "made"]) {
    const value = meta[key]?.trim();
    if (value) front[key] = value;
  }
  mkdirSync(dirname(file), { recursive: true });
  // "wx" fails if the file appeared since the check: still never an overwrite.
  writeFileSync(file, `---\n${stringify(front, { lineWidth: 0 })}---\n\n${text}\n`, { flag: "wx" });
  return { id, tag: `<!-- quote:${id} -->` };
};

const main = () => {
  const { values } = parseArgs({
    options: { by: { type: "string" }, model: { type: "string" }, source: { type: "string" }, made: { type: "string" } },
  });
  if (!values.by?.trim()) {
    console.error('new-quote: --by is required, e.g. --by "Claude Code"');
    process.exit(1);
  }
  const body = readFileSync(0, "utf8");
  const storeDir = process.env["STORE_DIR"] || resolve(ROOT, "content", "store");
  const { tag } = writeEntry(storeDir, values, body);
  console.log(tag);
  // Copy the tag when pbcopy exists (macOS); silently skip elsewhere.
  spawnSync("pbcopy", { input: tag });
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
