// The posts folder: which posts there are, and the day data beside them.
//
//   2026-12-05-first-day.md      a post, at /2026/12/05/first-day/
//   2026-12-05-first-day.json    its day data (optional; see day.ts)
//
// Dates are text (YYYY-MM-DD) from start to finish, so a post's address and
// the date it shows never depend on the time zone of the machine that builds.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type Day, isDate, parseDay } from "./day.ts";

export type PostFile = {
  /** The file name without .md: "2026-12-05-first-day". */
  id: string;
  date: string;
  year: string;
  month: string;
  day: string;
  slug: string;
  /** The .md, relative to the posts folder. */
  file: string;
  url: string;
  data?: Day;
};

export class PostsError extends Error {
  problems: string[];
  constructor(problems: string[]) {
    super(`the posts folder has ${problems.length === 1 ? "a problem" : `${problems.length} problems`}:\n${problems.join("\n")}`);
    this.name = "PostsError";
    this.problems = problems;
  }
}

const NAME = /^(\d{4})-(\d{2})-(\d{2})-([a-z0-9][a-z0-9-]*)$/;

/**
 * Every post in a folder, newest first, then by slug.
 * @throws PostsError listing every problem found, not only the first.
 */
export function loadPostFiles(dir: string): PostFile[] {
  if (!existsSync(dir)) return [];
  const problems: string[] = [];
  const posts = new Map<string, PostFile>();
  const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    // Hidden files, and _template.md (what a new post is copied from).
    if (entry.name.startsWith(".") || entry.name.startsWith("_")) continue;
    if (entry.isDirectory()) {
      problems.push(`${entry.name}: posts are files directly in this folder, not in folders inside it`);
      continue;
    }
    if (!entry.name.endsWith(".md")) continue;
    const id = entry.name.slice(0, -".md".length);
    const match = NAME.exec(id);
    if (match === null) {
      problems.push(`${entry.name}: must be named YYYY-MM-DD-slug.md`);
      continue;
    }
    const [, year, month, day, slug] = match as unknown as [string, string, string, string, string];
    const date = `${year}-${month}-${day}`;
    if (!isDate(date)) {
      problems.push(`${entry.name}: ${date} is not a date`);
      continue;
    }
    posts.set(id, { id, date, year, month, day, slug, file: entry.name, url: `/${year}/${month}/${day}/${slug}/` });
  }

  for (const entry of entries) {
    if (entry.name.startsWith(".") || entry.name.startsWith("_") || entry.isDirectory() || !entry.name.endsWith(".json")) continue;
    const id = entry.name.slice(0, -".json".length);
    const post = posts.get(id);
    if (post === undefined) {
      problems.push(`${entry.name}: no post beside it (${id}.md)`);
      continue;
    }
    const parsed = parseDay(readFileSync(join(dir, entry.name), "utf8"), entry.name);
    if ("problems" in parsed) problems.push(...parsed.problems);
    else if (parsed.day.date !== post.date) problems.push(`${entry.name}: date: ${parsed.day.date} does not match the file name`);
    else post.data = parsed.day;
  }

  if (problems.length > 0) throw new PostsError(problems.sort());
  return [...posts.values()].sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}

/** A front matter date as text: YAML reads `date: 2026-12-05` as midnight UTC. */
export function dateText(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  return String(value);
}

/** The rule that a post's front matter date is the one in its file name. */
export function frontMatterProblems(post: PostFile, frontMatter: { date: unknown }): string[] {
  if (frontMatter.date === undefined || frontMatter.date === null) return [`${post.file}: date: required`];
  const date = dateText(frontMatter.date);
  return date === post.date ? [] : [`${post.file}: date: ${date} does not match the file name`];
}
