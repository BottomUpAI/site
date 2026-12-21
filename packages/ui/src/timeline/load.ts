// Reading the timeline: the public entries file (with his words), the private
// file (boot-camp only), named views and the half-year summary.
//
// Folders: the public data is <repo>/content/timeline (entries.json and
// views/*.json), or TIMELINE_DIR. His words are one Markdown file per entry,
// <id>.md, in <repo>/sites/apex/src/content/pages/timeline, or
// HIS_TIMELINE_DIR. Only he writes those files (the authorship guard covers
// that folder); a file whose name starts with _ is a template and is skipped.
//
// Keep this file to erasable TypeScript with explicit .ts imports: cli.ts runs
// under plain node.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { type Entry, type Era, type Kind, type Point, ID, KINDS, entriesFileSchema, sortKey, viewSchema } from "./schema.ts";

export class TimelineError extends Error {}

/** His own words for an entry, as Markdown, and the file they came from. */
export type Words = { markdown: string; file: string };
/** An entry as shown: "me" only when his file exists, and then his words
 *  replace the description for display. */
export type Shown = Entry & { voice: "me" | "agent"; words?: Words };
export type ViewEntry = Shown & { era: string };
export type LoadedView = { title: string; note: string; eras: Era[]; entries: ViewEntry[] };
export type LoadOptions = { dir?: string; his?: string };

/** The repository root: the nearest folder above cwd whose package.json
 *  declares workspaces. Builds bundle this module, so import.meta.url can't
 *  be trusted to point here. */
function repoRoot(): string {
  let dir = resolve(process.cwd());
  for (;;) {
    const pkg = join(dir, "package.json");
    if (existsSync(pkg)) {
      try {
        if ("workspaces" in JSON.parse(readFileSync(pkg, "utf8"))) return dir;
      } catch {
        // An unreadable package.json is not the root; keep walking.
      }
    }
    const up = dirname(dir);
    if (up === dir) throw new TimelineError(`no repository root (a package.json with workspaces) above ${process.cwd()}`);
    dir = up;
  }
}

/** The public timeline data: TIMELINE_DIR, else <repo>/content/timeline. */
export function timelineDir(): string {
  return process.env.TIMELINE_DIR || join(repoRoot(), "content", "timeline");
}

/** His words: HIS_TIMELINE_DIR, else <repo>/sites/apex/src/content/pages/timeline. */
export function hisDir(): string {
  return process.env.HIS_TIMELINE_DIR || join(repoRoot(), "sites", "apex", "src", "content", "pages", "timeline");
}

/** Every problem with an entries file, as `path: message` lines. `private`
 *  says which file it is: there every entry must say "visibility": "private";
 *  in the public file none may. */
export function checkEntries(value: unknown, mode: { private: boolean }): { entries: Entry[]; problems: string[] } {
  const parsed = entriesFileSchema.safeParse(value);
  if (!parsed.success) return { entries: [], problems: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`) };
  const problems: string[] = [];
  for (const [i, entry] of parsed.data.entries.entries()) {
    const isPrivate = entry.visibility === "private";
    if (mode.private && !isPrivate) problems.push(`entries.${i}.visibility: ${entry.id} must say "visibility": "private" in the private file`);
    if (!mode.private && isPrivate)
      problems.push(`entries.${i}.visibility: ${entry.id} is private, and private entries live in boot-camp (record/timeline-private.json), never in a public file`);
  }
  return { entries: parsed.data.entries, problems };
}

function readJson(file: string, what: string): unknown {
  if (!existsSync(file)) throw new TimelineError(`no ${what} at ${file}`);
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new TimelineError(`${file} is not JSON: ${(error as Error).message}`);
  }
}

function readEntries(file: string, mode: { private: boolean }): Entry[] {
  const { entries, problems } = checkEntries(readJson(file, "timeline file"), mode);
  if (problems.length > 0) throw new TimelineError(`${file} is not a valid timeline:\n${problems.map((p) => `  ${p}`).join("\n")}`);
  return entries;
}

/** His words, by entry id. A missing folder is no words. */
function readHis(dir: string, ids: Set<string>): Map<string, Words> {
  const words = new Map<string, Words>();
  if (!existsSync(dir)) return words;
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    if (!item.isFile() || !item.name.endsWith(".md") || item.name.startsWith("_")) continue;
    const file = join(dir, item.name);
    const id = item.name.slice(0, -".md".length);
    if (!ID.test(id) || !ids.has(id)) throw new TimelineError(`${file} names no entry: there is no public entry with id "${id}"`);
    const markdown = readFileSync(file, "utf8").trim();
    if (markdown === "") throw new TimelineError(`${file} is empty`);
    words.set(id, { markdown, file });
  }
  return words;
}

/** The public entries, oldest first, with his words where he wrote them.
 *  Throws, failing the build, on any problem or any private entry. */
export function loadEntries(opts: LoadOptions = {}): Shown[] {
  const entries = readEntries(join(opts.dir ?? timelineDir(), "entries.json"), { private: false });
  const words = readHis(opts.his ?? hisDir(), new Set(entries.map((e) => e.id)));
  return entries.map((entry) => {
    const his = words.get(entry.id);
    return his === undefined ? { ...entry, voice: "agent" } : { ...entry, voice: "me", words: his };
  });
}

/** The private entries (boot-camp's record/timeline-private.json). Every one
 *  must say "visibility": "private". */
export function loadPrivate(file: string): Entry[] {
  return readEntries(file, { private: true });
}

/** A named view of the public entries: views/<name>.json, checked. */
export function loadView(name: string, opts: LoadOptions = {}): LoadedView {
  const dir = opts.dir ?? timelineDir();
  const file = join(dir, "views", `${name}.json`);
  if (!ID.test(name) || !existsSync(file)) throw new TimelineError(`no view named "${name}" (looked for ${file})`);
  const parsed = viewSchema.safeParse(readJson(file, "view"));
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `  ${issue.path.join(".")}: ${issue.message}`);
    throw new TimelineError(`${file} is not a valid view:\n${problems.join("\n")}`);
  }
  const view = parsed.data;
  const tags = new Set<string>(view.select.tags);
  const through = view.select.through;
  const entries = loadEntries({ ...opts, dir })
    .filter((e) => e.tags.some((tag) => tags.has(tag)))
    .filter((e) => through === undefined || sortKey(e.date) <= through)
    .map((e) => {
      const era = view.eras.find((era) => e.date.year >= era.from && e.date.year <= era.to);
      if (era === undefined) throw new TimelineError(`${file}: ${e.id} starts in ${e.date.year}, outside every era`);
      return { ...e, era: era.id };
    });
  return { title: view.title, note: view.note, eras: view.eras, entries };
}

/** One cell of the summary: a kind in one half of a year. */
export type Cell = {
  /** Entries dated to a month or a day in this half. */
  count: number;
  /** Entries dated only to this half's year (shown across both halves). */
  yearOnly: number;
};

/** The summary of a view: per kind, entries by the half-year each starts in.
 *  An entry dated only to a year belongs to neither half, so it is counted
 *  apart, in `yearOnly` on both halves of its year. Totals are per year. */
export function halfYearGrid(view: { eras: { from: number; to: number }[]; entries: { kind: Kind; date: Point }[] }): {
  years: number[];
  rows: { kind: Kind; cells: Cell[]; total: number }[];
  totals: number[];
} {
  const first = view.eras[0]!.from;
  const lastYear = view.eras.at(-1)!.to;
  const years = Array.from({ length: lastYear - first + 1 }, (_, i) => first + i);
  const rows = KINDS.map((kind) => {
    const mine = view.entries.filter((e) => e.kind === kind);
    const cells = years.flatMap((year) => {
      const yearOnly = mine.filter((e) => e.date.year === year && e.date.month === undefined).length;
      return [1, 2].map((half) => ({
        count: mine.filter((e) => e.date.year === year && e.date.month !== undefined && (e.date.month <= 6 ? 1 : 2) === half).length,
        yearOnly,
      }));
    });
    return { kind, cells, total: mine.length };
  }).filter((row) => row.total > 0);
  const totals = years.map((year) => view.entries.filter((e) => e.date.year === year).length);
  return { years, rows, totals };
}
