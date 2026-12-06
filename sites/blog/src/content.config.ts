import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { postsDir } from "./lib/posts-dir.ts";

// Nathan's posts: Markdown files named YYYY-MM-DD-slug.md (see src/lib/posts.ts
// for the naming rules and the day data that may sit beside each).
const posts = defineCollection({
  // Not _template.md, or any other file whose name starts with _.
  loader: glob({ pattern: "[^_]*.md", base: postsDir() }),
  schema: z
    .object({
      title: z.string().min(1),
      // YAML reads `date: 2026-12-05` as a date; it must match the file name.
      date: z.union([z.date(), z.string()]),
      description: z.string().min(1).optional(),
      // A draft shows in `astro dev` and is left out of every build.
      draft: z.boolean().optional(),
    })
    .strict(),
});

export const collections = { posts };
