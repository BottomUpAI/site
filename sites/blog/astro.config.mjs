// @ts-check
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "astro/config";
import { siteConfig } from "@bottomuplabs/ui/config";
import { remarkWikiLinks } from "@bottomuplabs/site-tools/wikilinks.mjs";

export default defineConfig(
  siteConfig({
    site: "https://blog.bottomuplabs.ai",
    // Who is talking: agent text comes from the store, and an embedded
    // timeline's card is its note (src/content/timelines/, as timeline.ts reads).
    authorship: {
      storeDir: resolve(process.env["STORE_DIR"] || "../../content/store"),
      timelineNote: (name) => {
        const file = resolve("src/content/timelines", `${name}.json`);
        return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).note : undefined;
      },
    },
    // [[Links]] to posts here and pages on the wiki. Only the dev server
    // links to drafts and lets a link to nothing stand.
    remarkPlugins: [
      remarkWikiLinks({
        site: "blog",
        // The same folder src/lib/posts-dir.ts names.
        blog: resolve(process.env["POSTS_DIR"] || "src/content/posts"),
        wiki: resolve(process.env["PAGES_DIR"] || "../wiki/src/content/pages"),
        lenient: process.argv.includes("dev"),
      }),
    ],
  }),
);
