// The posts folder: which posts there are.
//
//   2026-12-05-first-day.md      a post, at /2026/12/05/first-day/
//
// A day's record is found by the post's date, in the days folder
// (src/content/days; see @bottomuplabs/ui/days). Nothing but posts lives here.
//
// Dates are text (YYYY-MM-DD) from start to finish, so a post's address and
// the date it shows never depend on the time zone of the machine that builds.
import { existsSync, readdirSync } from "node:fs";
import { isDate } from "@bottomuplabs/ui/days";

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
    problems.push(`${entry.name}: day records live in the days folder (src/content/days), named YYYY-MM-DD.json, not beside a post`);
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
