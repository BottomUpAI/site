import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { studySchema } from "./lib/research";
import { aboutSchema, homeSchema, learningWordsSchema } from "./lib/schemas";

// Nathan's words for the Home and About pages. Each collection holds one file.
// APEX_PAGES_DIR swaps in frozen copies (tests/fixtures/pages, set by build:fixtures), so
// the screenshot tests judge the layout, not his latest edit: a page he lengthens or
// shortens must never hold back its own publishing (site#107, Dec 21).
const pages = process.env["APEX_PAGES_DIR"] || "./src/content/pages";
const home = defineCollection({
  loader: glob({ pattern: "home.md", base: pages }),
  schema: homeSchema,
});

const about = defineCollection({
  loader: glob({ pattern: "about.md", base: pages }),
  schema: aboutSchema,
});

// Nathan's words for the learning window: window.md (the overview),
// heartbeat.md, and subjects/<subject>.md. Each has a `hide` flag.
const learning = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/learning" }),
  schema: learningWordsSchema,
});

// The research room (/research/): one YAML file per study, written by the agents that ran it (src/lib/research.ts).
const research = defineCollection({
  loader: glob({ pattern: "*.yaml", base: "./src/content/research" }),
  schema: studySchema,
});

export const collections = { home, about, learning, research };
