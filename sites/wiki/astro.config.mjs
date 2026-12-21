// @ts-check
import { resolve } from "node:path";
import { defineConfig } from "astro/config";
import { siteConfig } from "@bottomuplabs/ui/config";
import { remarkWikiLinks } from "@bottomuplabs/site-tools/wikilinks.mjs";

export default defineConfig(
  siteConfig({
    site: "https://wiki.bottomuplabs.ai",
    // Who is talking: agent text comes from the store.
    authorship: { storeDir: resolve(process.env["STORE_DIR"] || "../../content/store") },
    // [[Links]] to pages here and posts on the blog. Only the dev server
    // links to drafts and lets a link to nothing stand.
    remarkPlugins: [
      remarkWikiLinks({
        site: "wiki",
        // The same folder src/lib/pages-dir.ts names.
        wiki: resolve(process.env["PAGES_DIR"] || "src/content/pages"),
        blog: resolve(process.env["POSTS_DIR"] || "../blog/src/content/posts"),
        lenient: process.argv.includes("dev"),
      }),
    ],
  }),
);
