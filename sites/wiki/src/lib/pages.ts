// The pages folder: which pages there are.
//
//   mathematics.md      a page, at /mathematics/
//   _template.md        not a page: copy it to start one
//
// A page's address is its file name, so a title can change without moving it.
import { existsSync, readdirSync } from "node:fs";

export type PageFile = {
  slug: string;
  /** The .md, relative to the pages folder. */
  file: string;
  url: string;
};

export class PagesError extends Error {
  problems: string[];
  constructor(problems: string[]) {
    super(`the pages folder has ${problems.length === 1 ? "a problem" : `${problems.length} problems`}:\n${problems.join("\n")}`);
    this.name = "PagesError";
    this.problems = problems;
  }
}

const SLUG = /^[a-z0-9][a-z0-9-]*$/;
/** Addresses the site serves itself. (Its other files have names no slug can spell.) */
const RESERVED = new Set(["404"]);

/**
 * Every page in a folder, by slug.
 * @throws PagesError listing every problem found, not only the first.
 */
export function loadPageFiles(dir: string): PageFile[] {
  if (!existsSync(dir)) return [];
  const problems: string[] = [];
  const pages: PageFile[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const name = entry.name;
    // Hidden files, and _template.md (what a new page is copied from).
    if (name.startsWith(".") || name.startsWith("_")) continue;
    if (entry.isDirectory()) problems.push(`${name}: pages are files directly in this folder, not in folders inside it`);
    else if (!name.endsWith(".md")) problems.push(`${name}: must end in .md`);
    else {
      const slug = name.slice(0, -".md".length);
      if (!SLUG.test(slug)) problems.push(`${name}: must be named slug.md (a-z, 0-9, -)`);
      else if (RESERVED.has(slug)) problems.push(`${name}: this name is used by the site`);
      else pages.push({ slug, file: name, url: `/${slug}/` });
    }
  }
  if (problems.length > 0) throw new PagesError(problems.sort());
  return pages.sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
}
