import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { PLATE_NAMES } from "./lib/plates.ts";
import { pagesDir } from "./lib/pages-dir.ts";

// The wiki's pages: Markdown files named <slug>.md (see src/lib/pages.ts for the
// naming rules). No date: when a page was last revised comes from its history.
const pages = defineCollection({
  // Not _template.md, or any other file whose name starts with _.
  loader: glob({ pattern: "[^_]*.md", base: pagesDir() }),
  schema: z
    .object({
      title: z.string().min(1),
      description: z.string().min(1).optional(),
      // A draft shows in `astro dev` and is left out of every build.
      draft: z.boolean().optional(),
      // Who wrote the page, when an agent did: the page is then shown as that agent's words (the site's ◆ mark), signed. A page with no
      // `by` is shown plain, as Nathan's (his drafts here are, if he ever publishes one).
      by: z.string().min(1).optional(),
      // Lore: told as a story, not a record. It is marked on the page; a page that is not lore is fact and links its sources.
      lore: z.boolean().optional(),
      // The painted plate at the head of the page (src/lib/plates.ts): a cut from art the Labs already has, credited under it.
      plate: z.enum(PLATE_NAMES).optional(),
      // The public things a fact page rests on: [{ label, href }], https only.
      sources: z.array(z.object({ label: z.string().min(1), href: z.string().regex(/^https:\/\/[^\s"<>]+$/) }).strict()).optional(),
    })
    .strict(),
});

export const collections = { pages };
