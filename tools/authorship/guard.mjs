// Keep this file free of imports other than Node's builtins (node:*): the CI
// check runs it without `npm ci`, and the Claude Code hook runs it in any
// checkout, installed or not.
//
// The authorship guard. Agents may change Nathan's posts and pages only by
// adding or removing tags, so no agent text can ever appear in his voice.
//
// A change is allowed when the file existed before and the two versions read
// the same once the tags below, each on a line of its own, and the blank lines
// around them are taken out:
//   <!-- quote:<uuid> -->       (a reference to agent text in content/store)
//   <!-- timeline: name -->     (an embedded timeline)
//   <!-- embed: name -->
// Everything else is his, including the inline quote forms (begin-quote,
// end-quote and the one-liner): those carry text, so only he writes them.
// His daily lines (UNTOUCHED) take no agent change at all, not even a tag.
//
// Pure functions here; the two adapters are hook.mjs (Claude Code) and
// check-branch.mjs (CI).
import { realpathSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

/** The folders that hold his writing, relative to the site repo's root. */
export const GUARDED = ["sites/blog/src/content/posts", "sites/wiki/src/content/pages", "sites/apex/src/content/pages"];

/** Guarded folders where agents change nothing, not even tags: his daily lines. */
export const UNTOUCHED = ["sites/apex/src/content/pages/lines"];

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const NAME = "[a-z0-9]+(?:-[a-z0-9]+)*";
const TAG_LINE = new RegExp(`^<!--\\s*(?:quote:\\s*${UUID}|timeline:\\s*${NAME}|embed:\\s*${NAME})\\s*-->$`);

/**
 * The text with every tag line removed and whitespace normalized: line endings
 * to \n, trailing spaces dropped, runs of blank lines collapsed to one, and
 * blank lines at either end dropped. Words, indentation and line breaks inside
 * a paragraph are kept, so changing any of them is a change.
 */
export function stripTags(text) {
  const lines = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .filter((line) => !TAG_LINE.test(line.trim()));
  const kept = [];
  for (const line of lines) {
    if (line === "" && (kept.length === 0 || kept.at(-1) === "")) continue;
    kept.push(line);
  }
  while (kept.at(-1) === "") kept.pop();
  return kept.join("\n");
}

/** True iff the file existed and the change only adds or removes tags. */
export function allowedChange(before, after) {
  if (typeof before !== "string" || typeof after !== "string") return false;
  return stripTags(before) === stripTags(after);
}

/** True iff `rel`, a path relative to the repo root with / separators, is his. */
export function guardedRelative(rel) {
  const lower = rel.split(sep).join("/").toLowerCase();
  // Templates (_name) are never published; an untouched folder has none.
  if (basename(lower).startsWith("_") && !untouchedRelative(rel)) return false;
  return GUARDED.some((folder) => lower.startsWith(folder.toLowerCase() + "/"));
}

/** True iff `rel` is his and in a folder where agents change nothing at all. */
export function untouchedRelative(rel) {
  const lower = rel.split(sep).join("/").toLowerCase();
  return UNTOUCHED.some((folder) => lower.startsWith(folder.toLowerCase() + "/"));
}

/**
 * The real path of `path`, even when it does not exist yet: the nearest
 * existing ancestor is resolved (symlinks, and on macOS the letter case the
 * disk uses) and the rest appended.
 */
export function realPath(path) {
  let head = resolve(path);
  const tail = [];
  for (;;) {
    try {
      return join(realpathSync.native(head), ...tail);
    } catch (error) {
      if (error.code !== "ENOENT" && error.code !== "ENOTDIR") throw error;
      const parent = dirname(head);
      if (parent === head) throw error;
      tail.unshift(basename(head));
      head = parent;
    }
  }
}

/**
 * True iff `path` (absolute, or relative to `repoRoot`) is in a guarded folder
 * of the repo at `repoRoot`, once both are resolved to real paths.
 */
export function guardedPath(repoRoot, path) {
  const rel = repoRelative(repoRoot, path);
  return rel !== null && guardedRelative(rel);
}

/** True iff `path` is in a folder of the repo where agents change nothing. */
export function untouchedPath(repoRoot, path) {
  const rel = repoRelative(repoRoot, path);
  return rel !== null && untouchedRelative(rel);
}

/** `path` relative to `repoRoot`, both as real paths, or null if outside it. */
function repoRelative(repoRoot, path) {
  const root = realPath(repoRoot);
  const target = realPath(isAbsolute(path) ? path : join(repoRoot, path));
  const rel = relative(root, target);
  if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) return null;
  return rel;
}

const SITE_ORIGIN = /[/:]BottomUpAI\/site(?:\.git)?\/?$/i;

/** Whether `dir`, which holds a .git, is a checkout of the site. */
function isSiteRepo(dir) {
  // A checkout that carries this guard is the site, whatever its remote is called.
  if (existsSync(join(dir, "tools", "authorship", "guard.mjs"))) return true;
  try {
    const origin = execFileSync("git", ["-C", dir, "config", "--get", "remote.origin.url"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return SITE_ORIGIN.test(origin);
  } catch {
    return false;
  }
}

/**
 * The root of the site checkout that holds `path`, or null if it is in none.
 * Walks up from the real path, past any other repository on the way.
 */
export function findSiteRoot(path) {
  let dir = realPath(path);
  for (;;) {
    if (existsSync(join(dir, ".git")) && isSiteRepo(dir)) return dir;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/** The rule, as the adapters state it when they refuse a change. */
export const RULE =
  "Nathan's posts and pages may be changed by agents only by adding or removing " +
  "<!-- quote:<uuid> -->, <!-- timeline: name --> or <!-- embed: name --> tags, each on a line of its own. " +
  "Put agent text in content/store and reference it with a quote tag; leave his words, and new files, to him.";
