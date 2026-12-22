// @ts-check
import { resolve } from "node:path";
import { defineConfig } from "astro/config";
import { siteConfig } from "@bottomuplabs/ui/config";
import { remarkWikiLinks } from "@bottomuplabs/site-tools/wikilinks.mjs";
import { buildStampIntegration } from "./src/lib/build-stamp.mjs";
import { contentDirs } from "./src/lib/content-dirs.mjs";

const config = siteConfig({
  site: "https://bottomuplabs.ai",
  // Who is talking: agent text comes from the store.
  authorship: {
    storeDir: resolve(process.env["STORE_DIR"] || "../../content/store"),
  },
  // [[Links]] in the Home and About pages, to pages on the wiki and posts on
  // the blog. Only the dev server lets a link to nothing stand.
  remarkPlugins: [remarkWikiLinks({ site: "apex", ...contentDirs(), lenient: process.argv.includes("dev") })],
});
// /build.json: the commit and time of this build, for the live-snapshot check.
config.integrations = [...(config.integrations ?? []), buildStampIntegration()];

export default defineConfig(config);
