import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { pagesDir } from "./lib/pages-dir.ts";

// Nathan's pages: Markdown files named <slug>.md (see src/lib/pages.ts for the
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
    })
    .strict(),
});

export const collections = { pages };
