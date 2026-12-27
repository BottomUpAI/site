// Keep this file free of imports other than Node's builtins (node:*): the CI
// check runs it without `npm ci`, and the Claude Code hook runs it in any
// checkout, installed or not.
//
// The authorship guard. Agents may change Nathan's posts and pages only by
// adding or removing tags, or by changing About's resume link, so no agent text
// can ever appear in his voice.
//
// A change is allowed when the file existed before and the two versions read
// the same once that link is blanked and the tags below, each on a line of its
// own, and the blank lines around them are taken out:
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

/** The folders that hold his writing, relative to the site repo's root. (The wiki's folder was here until Dec 26, 2026: the wiki is the agents' now,
 *  each page signed by its writer and shown as theirs by the site; his three published pages and five unpublished drafts were deleted from it on his word the same day.) */
export const GUARDED = ["sites/blog/src/content/posts", "sites/apex/src/content/pages"];

/** Guarded folders where agents change nothing, not even tags: his daily lines. */
export const UNTOUCHED = ["sites/apex/src/content/pages/lines"];

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const NAME = "[a-z0-9]+(?:-[a-z0-9]+)*";
const TAG_LINE = new RegExp(`^<!--\\s*(?:quote:\\s*${UUID}|timeline:\\s*${NAME}|embed:\\s*${NAME})\\s*-->$`);

/** The front matter block at the top of a file. */
const FRONT_MATTER = /^\uFEFF?---\n[\s\S]*?\n---(?=\n|$)/;

/**
 * The text with every tag line in its body removed and whitespace normalized:
 * line endings to \n, trailing spaces dropped, runs of blank lines collapsed to
 * one, and blank lines at either end dropped. Words, indentation and line breaks
 * inside a paragraph are kept, so changing any of them is a change. Front matter
 * is kept whole: a line added there can become part of a value of his.
 */
export function stripTags(text) {
  const normal = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n");
  const front = FRONT_MATTER.exec(normal)?.[0] ?? "";
  const lines = normal
    .slice(front.length)
    .split("\n")
    .filter((line) => !TAG_LINE.test(line.trim()));
  const kept = [];
  for (const line of lines) {
    if (line === "" && (kept.length === 0 || kept.at(-1) === "")) continue;
    kept.push(line);
  }
  while (kept.at(-1) === "") kept.pop();
  // NUL keeps the two parts apart: a tag above the front matter is not the same.
  return `${front}\0${kept.join("\n")}`;
}

/**
 * The one front matter field that is data the site reads and holds none of his
 * words: About's resume link. Only a date in the file name varies, so the value
 * can't hold words (the site prints it in about.md and about.txt).
 */
const RESUME_PAGE = "sites/apex/src/content/pages/about.md";

/**
 * The resume line, where it can safely be told apart: every line above it in the
 * front matter is a whole quoted field (so it isn't inside a longer value of
 * his), and a new field or the closing --- follows it (so it doesn't run on).
 */
const RESUME = /^(---\n(?:[A-Za-z][\w-]*: "(?:[^"\\\n]|\\.)*"\n)*resume: )"https:\/\/resume\.bottomuplabs\.ai\/resume(?:-\d{4}(?:-(?:0[1-9]|1[0-2]))?)?\.pdf"(?=\n(?:[A-Za-z][\w-]*:|---(?:\n|$)))/;

/**
 * `text` with the resume link blanked, if `rel` is About. NUL stands in for it:
 * no file of his holds one, so the blank can't be typed into the page.
 */
function maskData(text, rel) {
  const normal = text.replace(/\r\n?/g, "\n");
  return rel.split(sep).join("/").toLowerCase() === RESUME_PAGE ? normal.replace(RESUME, "$1\0") : normal;
}

/**
 * True iff the file existed and the change to it only adds or removes tags, or
 * changes About's resume link. `rel` is the file's path from the repo root;
 * without it nothing counts as data.
 */
export function allowedChange(before, after, rel = "") {
  if (typeof before !== "string" || typeof after !== "string") return false;
  if (before.includes("\0") || after.includes("\0")) return false;
  return stripTags(maskData(before, rel)) === stripTags(maskData(after, rel));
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
export function repoRelative(repoRoot, path) {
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
  "<!-- quote:<uuid> -->, <!-- timeline: name --> or <!-- embed: name --> tags, each on a line of its own, " +
  "or by changing the date in About's resume link. " +
  "Put agent text in content/store and reference it with a quote tag; leave his words, and new files, to him.";
