// @ts-check
import { defineConfig } from "astro/config";
import { siteConfig } from "@bottomuplabs/ui/config";
import { remarkWikiLinks } from "@bottomuplabs/site-tools/wikilinks.mjs";
import { contentDirs } from "./src/lib/content-dirs.mjs";

export default defineConfig(
  siteConfig({
    site: "https://bottomuplabs.ai",
    // [[Links]] in the Home and About pages, to pages on the wiki and posts on
    // the blog. Only the dev server lets a link to nothing stand.
    remarkPlugins: [remarkWikiLinks({ site: "apex", ...contentDirs(), lenient: process.argv.includes("dev") })],
  }),
);
