// The catalog: which notebooks the site shows, read from a checkout of
// BottomUpAI/notebooks.
//
//   <subject>/index.yaml              the subject's title, and its notebooks
//   <subject>/<name>.ipynb            a notebook, or
//   <subject>/<name>/<name>.ipynb     a notebook with companions (licence, images)
//
// A top-level folder is a subject only if it has an index.yaml. A notebook is
// published only if it is listed there as in-progress or complete; drafts and
// unlisted notebooks get no page and are reported. A complete notebook with a
// `reset` date has been blanked to be worked through again: it keeps its
// address (other pages link to it) but shows none of its contents and is in no
// list, until the line is taken out. Anything else in a subject folder (helper
// modules, data) is ignored.
//
// This file is also run directly by Node (scripts/check-content.mjs), so it
// uses only syntax Node can strip: no enums, no parameter properties, and
// explicit .ts extensions on relative imports.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseDocument } from "yaml";

export const STATUSES = ["draft", "in-progress", "complete"] as const;
export const AUTHORS = ["nathan", "nathan-and-claude", "claude", "third-party"] as const;
export type Author = (typeof AUTHORS)[number];

export type NotebookEntry = {
  /** The two parts of its URL: /<subject>/<name>/. */
  subject: string;
  name: string;
  /** The .ipynb, relative to the content root. */
  file: string;
  /** Its directory, relative to the root: where its images and licence are. */
  dir: string;
  status: "in-progress" | "complete";
  by: Author;
  /** YYYY-MM-DD: from index.yaml, else its first commit, else today. */
  started: string;
  completed?: string;
  /** YYYY-MM-DD: the day it was blanked to be worked through again. */
  reset?: string;
  /** YYYY-MM-DD: its last commit, else its completed or started date, else today. */
  updated: string;
  title?: string;
  description?: string;
  /** Third-party only: where it came from, and a licence file beside it. */
  source?: string;
  licence?: string;
  /** Its position in index.yaml, which is its position on the subject's page. */
  order: number;
};

export type Subject = { id: string; title: string; description?: string; notebooks: NotebookEntry[] };

export type Catalog = {
  /** Most recently updated first. */
  subjects: Subject[];
  /** Listed as draft: "<subject>/<name>". */
  drafts: string[];
  /** Listed with a reset date: "<subject>/<name>". */
  resets: string[];
  /** .ipynb files in a subject folder that index.yaml doesn't list. */
  unlisted: string[];
  /** Top-level folders with no index.yaml. */
  ignored: string[];
};

/** First and last commit dates (YYYY-MM-DD) of a file, where known. */
export type Dates = (file: string) => { first?: string | undefined; last?: string | undefined };

export class CatalogError extends Error {
  problems: string[];
  constructor(problems: string[]) {
    super(`the notebooks catalog has ${problems.length === 1 ? "a problem" : `${problems.length} problems`}:\n${problems.join("\n")}`);
    this.name = "CatalogError";
    this.problems = problems;
  }
}

const SLUG = /^[a-z0-9][a-z0-9-]*$/;
/** Paths the site itself serves at its root. */
const RESERVED = new Set(["all", "404", "_astro", "sitemap.xml", "favicon.svg"]);
const SUBJECT_KEYS = new Set(["title", "description", "notebooks"]);
const ENTRY_KEYS = new Set(["status", "by", "started", "completed", "reset", "title", "description", "source", "licence"]);
/** Folders inside a subject that never hold notebooks worth reporting. */
const SKIPPED = new Set(["__pycache__", "node_modules"]);

const isMapping = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
/** Whether parsed JSON is a notebook the site can publish. The renderer uses
 *  this same test, so what the commit check accepts, the build renders. */
export function isNotebook(value: unknown): value is { nbformat: 4; cells: unknown[] } & Record<string, unknown> {
  return isMapping(value) && value["nbformat"] === 4 && Array.isArray(value["cells"]);
}

const isFile = (path: string) => existsSync(path) && statSync(path).isFile();

function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Every .ipynb under a subject folder, relative to the root. */
function notebooksUnder(root: string, dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    if (entry.name.startsWith(".") || SKIPPED.has(entry.name)) continue;
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) found.push(...notebooksUnder(root, path));
    else if (entry.name.endsWith(".ipynb")) found.push(path);
  }
  return found;
}

/**
 * Reads the catalog from a checkout of the notebooks repo.
 * @param dates first and last commit dates, where known
 * @param ignored which of some paths git ignores: those are never reported as unlisted
 * @throws CatalogError listing every problem found, not only the first.
 */
export function loadCatalog(root: string, dates: Dates = () => ({}), ignored: (paths: string[]) => string[] = () => []): Catalog {
  const problems: string[] = [];
  const subjects: Subject[] = [];
  const drafts: string[] = [];
  const resets: string[] = [];
  const unlisted: string[] = [];
  const notSubjects: string[] = [];
  const today = new Date().toISOString().slice(0, 10);

  const folders = readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
    .map((entry) => entry.name)
    .sort();

  for (const id of folders) {
    const indexPath = `${id}/index.yaml`;
    if (!isFile(join(root, indexPath))) {
      notSubjects.push(id);
      continue;
    }
    if (RESERVED.has(id)) {
      problems.push(`${id}: this folder name is reserved by the site`);
      continue;
    }
    if (!SLUG.test(id)) {
      problems.push(`${id}: subject folder names must be slugs (a-z, 0-9, -)`);
      continue;
    }

    const document = parseDocument(readFileSync(join(root, indexPath), "utf8"));
    const yamlError = document.errors[0];
    if (yamlError !== undefined) {
      const line = yamlError.linePos?.[0].line;
      problems.push(`${indexPath}: not valid YAML${line === undefined ? "" : ` (line ${line})`}`);
      continue;
    }
    const data: unknown = document.toJS();
    if (!isMapping(data)) {
      problems.push(`${indexPath}: must be a mapping with title and notebooks`);
      continue;
    }

    for (const key of Object.keys(data)) if (!SUBJECT_KEYS.has(key)) problems.push(`${indexPath}: unknown key "${key}"`);
    const title = data["title"];
    if (typeof title !== "string" || title.trim() === "") problems.push(`${indexPath}: title is required`);
    const description = data["description"];
    if (description !== undefined && typeof description !== "string") problems.push(`${indexPath}: description must be text`);
    const listed = data["notebooks"];
    if (!isMapping(listed)) {
      problems.push(`${indexPath}: notebooks is required (it may be empty: {})`);
      continue;
    }

    const notebooks: NotebookEntry[] = [];
    const listedFiles = new Set<string>();
    for (const [name, raw] of Object.entries(listed)) {
      const where = `${indexPath}: ${name}`;
      const before = problems.length;
      const problem = (message: string) => problems.push(`${where}: ${message}`);

      // Where the notebook is, whatever else is wrong with its entry, so it
      // isn't also reported as unlisted.
      const flat = `${id}/${name}.ipynb`;
      const nested = `${id}/${name}/${name}.ipynb`;
      const [hasFlat, hasNested] = [isFile(join(root, flat)), isFile(join(root, nested))];
      if (hasFlat) listedFiles.add(flat);
      if (hasNested) listedFiles.add(nested);

      if (!SLUG.test(name)) {
        problem("notebook names must be slugs (a-z, 0-9, -)");
        continue;
      }
      if (!isMapping(raw)) {
        problem("must be a mapping with at least a status");
        continue;
      }
      for (const key of Object.keys(raw)) if (!ENTRY_KEYS.has(key)) problem(`unknown key "${key}"`);

      const status = raw["status"];
      if (!STATUSES.includes(status as (typeof STATUSES)[number])) {
        problem(`status must be one of ${STATUSES.join(", ")}`);
        continue;
      }
      const by = raw["by"] ?? "nathan-and-claude";
      if (!AUTHORS.includes(by as Author)) problem(`by must be one of ${AUTHORS.join(", ")}`);

      for (const key of ["started", "completed", "reset"] as const) {
        if (raw[key] !== undefined && !isDate(raw[key])) problem(`${key} must be a date like 2026-11-05`);
      }
      const [started, completed] = [raw["started"], raw["completed"]];
      if (status === "complete" && completed === undefined) problem("complete needs a completed date");
      if (status !== "complete" && completed !== undefined) problem("completed is only for complete notebooks");
      if (isDate(started) && isDate(completed) && completed < started) {
        problem(`completed (${completed}) is before started (${started})`);
      }
      const reset = raw["reset"];
      if (status !== "complete" && reset !== undefined) problem("reset is only for complete notebooks");
      if (isDate(completed) && isDate(reset) && reset < completed) {
        problem(`reset (${reset}) is before completed (${completed})`);
      }

      for (const key of ["title", "description"] as const) {
        if (raw[key] !== undefined && (typeof raw[key] !== "string" || raw[key].trim() === "")) problem(`${key} must be text`);
      }

      const [source, licence] = [raw["source"], raw["licence"]];
      if (by === "third-party") {
        if (source === undefined) problem("third-party needs a source");
        else if (typeof source !== "string" || !/^https:\/\/\S+$/.test(source)) problem("source must be an https:// address");
      } else {
        if (source !== undefined) problem("source is only for third-party notebooks");
        if (licence !== undefined) problem("licence is only for third-party notebooks");
      }

      if (hasFlat && hasNested) problem(`found at both ${flat} and ${nested}`);
      if (!hasFlat && !hasNested) problem(`no notebook at ${flat} or ${nested}`);
      const file = hasFlat ? flat : nested;
      const dir = hasFlat ? id : `${id}/${name}`;

      if (by === "third-party" && licence !== undefined && (hasFlat || hasNested)) {
        if (typeof licence !== "string" || !/^[\w.-]+$/.test(licence) || !isFile(join(root, dir, licence))) {
          problem(`licence file ${String(licence)} not found beside the notebook`);
        }
      }

      if (problems.length > before) continue;
      if (status === "draft") {
        drafts.push(`${id}/${name}`);
        continue;
      }

      // A published notebook has to be one. (A draft may be anything.)
      let parsed: unknown;
      try {
        parsed = JSON.parse(readFileSync(join(root, file), "utf8"));
      } catch {
        problems.push(`${file}: not valid JSON`);
        continue;
      }
      if (!isNotebook(parsed)) {
        problems.push(`${file}: not an nbformat 4 notebook`);
        continue;
      }

      if (reset !== undefined) resets.push(`${id}/${name}`);
      const known = dates(file);
      notebooks.push({
        subject: id,
        name,
        file,
        dir,
        status: status as "in-progress" | "complete",
        by: by as Author,
        started: (started as string | undefined) ?? known.first ?? today,
        ...(completed === undefined ? {} : { completed: completed as string }),
        ...(reset === undefined ? {} : { reset: reset as string }),
        updated: known.last ?? (completed as string | undefined) ?? (started as string | undefined) ?? known.first ?? today,
        ...(raw["title"] === undefined ? {} : { title: raw["title"] as string }),
        ...(raw["description"] === undefined ? {} : { description: raw["description"] as string }),
        ...(source === undefined ? {} : { source: source as string }),
        ...(licence === undefined ? {} : { licence: licence as string }),
        order: notebooks.length,
      });
    }

    unlisted.push(...notebooksUnder(root, id).filter((path) => !listedFiles.has(path)));
    if (typeof title === "string" && title.trim() !== "") {
      subjects.push({ id, title, ...(typeof description === "string" ? { description } : {}), notebooks });
    }
  }

  if (problems.length > 0) throw new CatalogError(problems);

  // Most recently worked on first; a subject with nothing published yet goes last.
  const latest = (subject: Subject) => subject.notebooks.map((n) => n.updated).sort().at(-1) ?? "";
  subjects.sort((a, b) => latest(b).localeCompare(latest(a)) || a.id.localeCompare(b.id));
  const skipped = new Set(ignored(unlisted));
  return { subjects, drafts: drafts.sort(), resets: resets.sort(), unlisted: unlisted.filter((path) => !skipped.has(path)).sort(), ignored: notSubjects };
}
