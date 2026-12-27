import { readFileSync } from "node:fs";
import { type CollectionEntry, getCollection } from "astro:content";
import { PagesError, loadPageFiles } from "./pages.ts";
import { pagesDir } from "./pages-dir.ts";
import { NO_REVISION, type Revisions, gitRevisionList, historyUrl, isCheckout, isForeignOwned, isShallow } from "./revised.ts";

export type Page = {
  slug: string;
  url: string;
  title: string;
  description?: string | undefined;
  /** YYYY-MM-DD: its last revising commit, or today if it has none yet. */
  revised: string;
  /** Every date it was revised, oldest first (one, in a build that is given its dates). */
  revisions: string[];
  /** The page's own first sentence, as plain words: what a card on the front shows. */
  lead: string;
  /** Where every version of it can be read. */
  history: string;
  entry: CollectionEntry<"pages">;
};

/** Where revision dates come from: git, or (for the tests' fixtures, which
 *  share one commit) a JSON file of file name to date, named by REVISIONS_FILE. */
function revisions(dir: string, pages: number): { revised: Revisions; list: (file: string) => string[] | undefined; strict: boolean } {
  const named = process.env["REVISIONS_FILE"];
  if (named !== undefined && named !== "") {
    const dates = JSON.parse(readFileSync(named, "utf8")) as Record<string, string | string[]>;
    const all = (file: string) => (dates[file] === undefined ? [] : [dates[file]!].flat());
    return { revised: (file) => all(file).at(-1), list: (file) => [...all(file)].reverse(), strict: false };
  }
  // Without the repository's history (a shallow clone, or a checkout git
  // cannot read) every page would be dated by the last commit, or by today.
  // In CI that is a mistake in the workflow, and what it builds is published:
  // refuse rather than guess.
  const ci = process.env["CI"] !== undefined && process.env["CI"] !== "";
  if (ci && pages > 0) {
    if (isForeignOwned(dir)) {
      throw new Error(
        "git refuses to read this checkout because another user owns it, so the wiki cannot get its revision dates (mark it safe: git config --global --add safe.directory <the checkout>)",
      );
    }
    if (!isCheckout(dir) || isShallow(dir)) {
      throw new Error("the wiki needs the repository's full history for its revision dates (check out with fetch-depth: 0)");
    }
  }
  // strict: in CI a page with no date is an error too, not "today".
  const list = gitRevisionList(dir);
  return { revised: (file) => list(file)?.[0], list, strict: ci };
}

/** The first sentence of a page's body, with the Markdown taken out (links keep their words), for a card. Empty if the page opens with no prose. */
export function firstSentence(body: string): string {
  const para = body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .find((p) => p !== "" && !/^(#|\||[-*] |\d+\. |<!--|>)/.test(p));
  if (para === undefined) return "";
  const plain = para
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`]/g, "")
    .replace(/\s+/g, " ");
  return /^.*?[.!?](?=\s+[A-Z"“(]|$)/.exec(plain)?.[0] ?? plain;
}

/** By title, as a reader would look one up: case and accents aside. */
export const byTitle = (a: { title: string; slug: string }, b: { title: string; slug: string }) =>
  a.title.localeCompare(b.title, "en", { sensitivity: "base", numeric: true }) || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0);

/**
 * The pages a build publishes, by title. Drafts are included only in
 * `astro dev`. Throws, failing the build, if the pages folder breaks a rule.
 */
export async function publishedPages(): Promise<Page[]> {
  const dir = pagesDir();
  const files = loadPageFiles(dir);
  const { revised, list, strict } = revisions(dir, files.length);
  const today = new Date().toISOString().slice(0, 10);
  const entries = new Map((await getCollection("pages")).map((entry) => [entry.id, entry]));
  const problems: string[] = [];
  const pages: Page[] = [];
  for (const file of files) {
    const entry = entries.get(file.slug);
    // No entry: its front matter failed the schema, which Astro has reported.
    if (entry === undefined) {
      problems.push(`${file.file}: its front matter is not valid (title is required; description and draft are optional; nothing else)`);
      continue;
    }
    // Only the dev server shows drafts. (MODE, not DEV: DEV follows NODE_ENV,
    // which a build can inherit from whatever ran it.)
    if (entry.data.draft === true && import.meta.env.MODE !== "development") continue;
    const date = revised(file.file);
    if (date === undefined && strict) {
      problems.push(`${file.file}: no commit revises it, so it has no last-revised date (is its only commit marked ${NO_REVISION}?)`);
      continue;
    }
    pages.push({
      slug: file.slug,
      url: file.url,
      title: entry.data.title,
      description: entry.data.description,
      revised: date ?? today,
      revisions: [...(list(file.file) ?? [])].reverse(),
      lead: firstSentence(entry.body ?? ""),
      history: historyUrl(file.file),
      entry,
    });
  }
  if (problems.length > 0) throw new PagesError(problems);
  return pages.sort(byTitle);
}

/** How many pages the front page needs before it also shows the latest. */
export const RECENT_AFTER = 10;
export const RECENT_COUNT = 5;

/** The most recently revised pages, newest first, ties by title. */
export function recentlyRevised<P extends { title: string; slug: string; revised: string }>(pages: P[]): P[] {
  // Nothing is "recent" when every page was last revised on the same day.
  if (pages.length <= RECENT_AFTER || pages.every((p) => p.revised === pages[0]!.revised)) return [];
  return [...pages].sort((a, b) => (a.revised < b.revised ? 1 : a.revised > b.revised ? -1 : byTitle(a, b))).slice(0, RECENT_COUNT);
}
