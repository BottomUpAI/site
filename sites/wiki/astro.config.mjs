// @ts-check
import { resolve } from "node:path";
import { defineConfig } from "astro/config";
import { siteConfig } from "@bottomuplabs/ui/config";
import { remarkWikiLinks } from "@bottomuplabs/site-tools/wikilinks.mjs";

// The same folder src/lib/pages-dir.ts names.
const dir = resolve(process.env["PAGES_DIR"] || "src/content/pages");

export default defineConfig(
  siteConfig({
    site: "https://wiki.bottomuplabs.ai",
    // [[Links]] between pages. Only the dev server links to drafts and lets a
    // link to no page stand.
    remarkPlugins: [remarkWikiLinks({ dir, lenient: process.argv.includes("dev") })],
  }),
);
