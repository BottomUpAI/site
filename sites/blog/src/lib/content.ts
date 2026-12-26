import { type CollectionEntry, getCollection } from "astro:content";
import { type Days, loadDays } from "@bottomuplabs/ui/days";
import { daysDir } from "./days-dir.ts";
import { PostsError, frontMatterProblems, loadPostFiles } from "./posts.ts";
import { forwardSetting, forwardedTo } from "./forward.ts";
import { postsDir } from "./posts-dir.ts";

export type Post = {
  title: string;
  description?: string | undefined;
  /** YYYY-MM-DD. */
  date: string;
  year: string;
  month: string;
  day: string;
  slug: string;
  url: string;
  entry: CollectionEntry<"posts">;
};

/** The posts the site lists (front page, sitemap, days): the ones not forwarded elsewhere. A forwarded post keeps only its short page. */
export async function listedPosts(): Promise<Post[]> {
  const setting = forwardSetting();
  return (await publishedPosts()).filter((p) => forwardedTo(p, setting) === undefined);
}

/**
 * The posts a build publishes, newest first. Drafts are included only in
 * `astro dev`. Throws, failing the build, if the posts folder breaks a rule.
 */
export async function publishedPosts(): Promise<Post[]> {
  const files = loadPostFiles(postsDir());
  const entries = new Map((await getCollection("posts")).map((entry) => [entry.id, entry]));
  const problems: string[] = [];
  const posts: Post[] = [];
  for (const file of files) {
    const entry = entries.get(file.id);
    // No entry: its front matter failed the schema, which Astro has reported.
    if (entry === undefined) {
      problems.push(`${file.file}: its front matter is not valid (title and date are required; description and draft are optional)`);
      continue;
    }
    problems.push(...frontMatterProblems(file, entry.data));
    // Only the dev server shows drafts. (MODE, not DEV: DEV follows NODE_ENV,
    // which a build can inherit from whatever ran it.)
    if (entry.data.draft === true && import.meta.env.MODE !== "development") continue;
    const { file: _, id: __, ...parts } = file;
    posts.push({ ...parts, title: entry.data.title, description: entry.data.description, entry });
  }
  if (problems.length > 0) throw new PostsError(problems);
  return posts;
}

let loaded: Days | undefined;

/** The day records a build publishes, oldest first, and the grid's index.
 *  Throws, failing the build, if the days folder breaks a rule. */
export function publishedDays(): Days {
  loaded ??= loadDays(daysDir());
  return loaded;
}

/** Posts by their date, each date's posts in the order given. */
export function postsByDate(posts: Post[]): Map<string, Post[]> {
  const byDate = new Map<string, Post[]>();
  for (const post of posts) byDate.set(post.date, [...(byDate.get(post.date) ?? []), post]);
  return byDate;
}
