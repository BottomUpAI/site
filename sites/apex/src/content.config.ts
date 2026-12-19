import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { aboutSchema, homeSchema, learningWordsSchema } from "./lib/schemas";

// Nathan's words for the Home and About pages. Each collection holds one file.
const home = defineCollection({
  loader: glob({ pattern: "home.md", base: "./src/content/pages" }),
  schema: homeSchema,
});

const about = defineCollection({
  loader: glob({ pattern: "about.md", base: "./src/content/pages" }),
  schema: aboutSchema,
});

// Nathan's words for the learning window: window.md (the overview),
// heartbeat.md, and subjects/<subject>.md. Each has a `hide` flag.
const learning = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/learning" }),
  schema: learningWordsSchema,
});

export const collections = { home, about, learning };
