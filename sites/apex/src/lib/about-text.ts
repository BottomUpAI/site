import type { Shown } from "@bottomuplabs/ui/timeline/load";
import { isoDate, sortKey } from "@bottomuplabs/ui/timeline/schema";

export interface AboutText {
  name: string;
  url: string;
  body: string;
  /** The entries About lists (see aboutEntries), in order. */
  timeline: Shown[];
  resume: string;
}

// The About page for pasting into applications and forms, generated from the
// same content as /about/ so the site stays the one place it's written.
// Some boxes take Markdown and some only plain text, so there are two.
// The timeline's lines are agents' words (◆); an entry he wrote words for shows
// his in place of the description, and ✎ marks only those words, never the
// date or title: "- 2026-09: Title - ✎ his words". The credit line says so.

/** Under the Timeline heading in both copies. */
export const CREDIT = "◆ Compiled by agents from his records; ✎ marks his own words.";

/** What About lists: the ai-safety entries, newest first. */
export function aboutEntries(entries: Shown[]): Shown[] {
  return entries.filter((e) => e.tags.includes("ai-safety")).sort((a, b) => sortKey(b.date).localeCompare(sortKey(a.date)));
}

/** His words for the entry as one line of Markdown, so the line format holds. */
const his = (e: Shown): string | undefined => e.words?.markdown.replace(/\s+/g, " ").trim();

function entryMarkdown(e: Shown): string {
  const title = e.href ? `[${e.title}](${e.href})` : e.title;
  const words = his(e);
  return `- ${isoDate(e.date)}: ${title} - ${words === undefined ? e.description : `✎ ${words}`}`;
}

function entryPlain(e: Shown): string {
  const title = e.href ? `${e.title} (${e.href})` : e.title;
  const words = his(e);
  return `- ${isoDate(e.date)}: ${title} - ${words === undefined ? e.description : `✎ ${plainText(words)}`}`;
}

// Enough Markdown-to-text for prose: links become "text (url)", and emphasis
// and code markers go. Lists and paragraphs read fine as they are.
export function plainText(markdown: string): string {
  return markdown
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, "$1 ($2)")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(?<![\w*])([*_])(?!\s)(.+?)(?<!\s)\1(?![\w*])/g, "$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^#{1,6}\s+/gm, "");
}

export function aboutMarkdown({ name, url, body, timeline, resume }: AboutText): string {
  return [
    `# ${name}`,
    url,
    body.trim(),
    "## Timeline",
    CREDIT,
    timeline.map(entryMarkdown).join("\n"),
    `[Résumé (PDF)](${resume})`,
  ].join("\n\n") + "\n";
}

export function aboutPlain({ name, url, body, timeline, resume }: AboutText): string {
  return [
    name,
    url,
    plainText(body.trim()),
    "Timeline",
    CREDIT,
    timeline.map(entryPlain).join("\n"),
    `Résumé (PDF): ${resume}`,
  ].join("\n\n") + "\n";
}
