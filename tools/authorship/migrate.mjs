// One-time migration: moves agent-written passages already sitting in Nathan's
// posts and wiki pages into the store, leaving a `<!-- quote:<uuid> -->` tag in
// each one's place. Everything around a passage stays byte-for-byte as it was.
//   node tools/authorship/migrate.mjs [--check | --dry-run] [--manifest …] [--root …] [--store …]
// The manifest (default tools/authorship/migration.json) lists
// `[{ file, exact, by, model?, source?, made? }]`, with `file` relative to the root.
// Every entry is validated before anything is written: if one fails, nothing
// changes, neither the store nor any post.
//   --check    only validate; exit 1 if any entry is not found exactly once
//   --dry-run  validate and print, per entry, the file, its lines and both ends
import { readFileSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { writeEntry, SESSION_LIKE } from "./new-quote.mjs";
import { voiceOf } from "../../packages/ui/src/authorship/agents.ts";
import { storePath } from "../../packages/ui/src/authorship/store.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export class MigrationError extends Error {}

const count = (text, part) => {
  let found = 0;
  for (let at = text.indexOf(part); at !== -1; at = text.indexOf(part, at + 1)) found += 1;
  return found;
};

const lineOf = (text, offset) => count(text.slice(0, offset), "\n") + 1;

/** A passage stands for whole blocks: a blank line (or the file's edge) on each side. */
const isWholeBlocks = (text, start, end) => {
  const before = start === 0 || text.slice(start - 2, start) === "\n\n";
  const after = end === text.length || text.slice(end) === "\n" || text.slice(end, end + 2) === "\n\n";
  return before && after;
};

/**
 * The agent's own text: a passage he set in a block quote is stored without the
 * `>` markers, since the rail now marks it. Anything else is stored as it is.
 */
export const unquote = (passage) => {
  const lines = passage.split("\n");
  if (!lines.every((line) => line.trim() === "" || line.startsWith(">"))) return passage;
  return lines.map((line) => line.replace(/^> ?/, "")).join("\n");
};

/** Problems with one entry's metadata, each a short sentence. */
const metaProblems = (entry) => {
  const problems = [];
  const by = typeof entry.by === "string" ? entry.by.trim() : "";
  if (!by) problems.push('"by" is required');
  else if (voiceOf(by) !== "agent") problems.push(`"by" must name an agent (see packages/ui/src/authorship/agents.ts), got "${by}"`);
  for (const key of ["model", "source", "made"]) {
    if (entry[key] !== undefined && typeof entry[key] !== "string") problems.push(`"${key}" must be a string`);
  }
  if (typeof entry.source === "string" && SESSION_LIKE.test(entry.source)) {
    problems.push('"source" must be a plain description, not a session id or claude.ai link');
  }
  if (typeof entry.made === "string" && !DAY.test(entry.made)) problems.push(`"made" must be YYYY-MM-DD, got "${entry.made}"`);
  return problems;
};

/**
 * Validates every entry and returns where each passage sits; writes nothing.
 * Throws one MigrationError listing every problem found.
 */
export const planMigration = (root, entries) => {
  if (!Array.isArray(entries)) throw new MigrationError("the manifest must be a JSON array of entries");
  const problems = [];
  const texts = new Map();
  const plans = [];
  entries.forEach((entry, index) => {
    const name = `entry ${index + 1}${typeof entry?.file === "string" ? ` (${entry.file})` : ""}`;
    const fail = (message) => problems.push(`${name}: ${message}`);
    if (typeof entry !== "object" || entry === null) return fail("must be an object");
    for (const problem of metaProblems(entry)) fail(problem);

    const { file, exact } = entry;
    if (typeof file !== "string" || !file) return fail('"file" is required');
    const path = resolve(root, file);
    const inside = relative(resolve(root), path);
    if (isAbsolute(file) || inside === "" || inside.startsWith(`..${sep}`) || inside === "..") return fail('"file" must be a path inside the root');
    if (!existsSync(path)) return fail("file does not exist");
    if (typeof exact !== "string" || exact.trim() === "") return fail('"exact" must be the passage\'s text');
    if (exact !== exact.trim()) {
      // writeEntry trims the body, so a leading indent (an indented code block) would be lost.
      return fail('"exact" must not start or end with whitespace (an indented code block can\'t be stored as is)');
    }

    if (!texts.has(path)) texts.set(path, readFileSync(path, "utf8"));
    const text = texts.get(path);
    const found = count(text, exact);
    if (found === 0) return fail("passage not found");
    if (found > 1) return fail(`passage found ${found} times; it must be found exactly once`);
    const start = text.indexOf(exact);
    const end = start + exact.length;
    if (!isWholeBlocks(text, start, end)) return fail("passage must be whole blocks, with a blank line (or the file's edge) before and after it");
    plans.push({ index, entry, file, path, start, end, startLine: lineOf(text, start), endLine: lineOf(text, end) });
  });

  // Two passages in one file must not overlap.
  const byPath = Map.groupBy(plans, (plan) => plan.path);
  for (const group of byPath.values()) {
    const sorted = group.toSorted((a, b) => a.start - b.start);
    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i].start < sorted[i - 1].end) {
        problems.push(`entry ${sorted[i].index + 1} (${sorted[i].file}): overlaps entry ${sorted[i - 1].index + 1}`);
      }
    }
  }

  if (problems.length > 0) throw new MigrationError(`migrate: nothing written.\n${problems.join("\n")}`);
  return plans.map((plan) => ({ ...plan, original: texts.get(plan.path) }));
};

/**
 * Validates everything, then writes each passage to the store and puts its tag
 * in its place. Returns `[{ file, id, tag }]` in manifest order. If a write
 * fails partway, the entries and files already written are put back.
 */
export const migrate = (root, storeDir, entries, newId) => {
  const plans = planMigration(root, entries);
  const created = [];
  const written = [];
  try {
    const results = plans.map((plan) => {
      const { id, tag } = writeEntry(storeDir, plan.entry, unquote(plan.entry.exact), newId);
      created.push(id);
      return { ...plan, id, tag };
    });
    for (const group of Map.groupBy(results, (result) => result.path).values()) {
      let text = group[0].original;
      // From the end backward, so earlier offsets still hold.
      for (const result of group.toSorted((a, b) => b.start - a.start)) {
        text = text.slice(0, result.start) + result.tag + text.slice(result.end);
      }
      written.push(group[0]);
      writeFileSync(group[0].path, text);
    }
    return results.map(({ file, id, tag }) => ({ file, id, tag }));
  } catch (error) {
    for (const plan of written) writeFileSync(plan.path, plan.original);
    for (const id of created) rmSync(storePath(storeDir, id), { force: true });
    throw error;
  }
};

const main = () => {
  const { values } = parseArgs({
    options: {
      manifest: { type: "string" },
      root: { type: "string" },
      store: { type: "string" },
      check: { type: "boolean" },
      "dry-run": { type: "boolean" },
    },
  });
  if (values.check && values["dry-run"]) throw new MigrationError("migrate: use --check or --dry-run, not both");
  const root = resolve(values.root ?? ROOT);
  const manifest = resolve(values.manifest ?? resolve(ROOT, "tools", "authorship", "migration.json"));
  const storeDir = resolve(values.store ?? process.env["STORE_DIR"] ?? resolve(root, "content", "store"));
  const entries = JSON.parse(readFileSync(manifest, "utf8"));

  if (values.check) {
    const plans = planMigration(root, entries);
    console.log(`migrate: ${plans.length} entr${plans.length === 1 ? "y" : "ies"}, each found exactly once as whole blocks`);
    return;
  }
  if (values["dry-run"]) {
    for (const plan of planMigration(root, entries)) {
      const { exact, by, model, source, made } = plan.entry;
      const stored = unquote(exact) === exact ? "stored as is" : "stored without its > markers";
      console.log(`${plan.index + 1}. ${plan.file}:${plan.startLine}-${plan.endLine} (${exact.length} chars, ${stored})`);
      console.log(`   by: ${by}${model ? `; model: ${model}` : ""}${source ? `; source: ${source}` : ""}${made ? `; made: ${made}` : ""}`);
      console.log(`   first: ${JSON.stringify(exact.slice(0, 60))}`);
      console.log(`   last:  ${JSON.stringify(exact.slice(-60))}`);
    }
    console.log("migrate: dry run, nothing written");
    return;
  }
  for (const { file, tag } of migrate(root, storeDir, entries)) console.log(`${file}: ${tag}`);
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
