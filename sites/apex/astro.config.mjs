// @ts-check
import { resolve } from "node:path";
import { defineConfig } from "astro/config";
import { siteConfig } from "@bottomuplabs/ui/config";
import { remarkWikiLinks } from "@bottomuplabs/site-tools/wikilinks.mjs";
import { buildStampIntegration } from "./src/lib/build-stamp.mjs";
import { contentDirs } from "./src/lib/content-dirs.mjs";
import { COUNCIL_PAGE_FILE, councilPageOn } from "./src/lib/council-page.mjs";
import { hasFeed } from "./src/lib/learning-feed.mjs";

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
// Scripts are never inlined: the production CSP (script-src 'self') blocks an
// inline script, so the heartbeat's replay must load from a file.
config.vite = { ...config.vite, build: { ...config.vite?.build, assetsInlineLimit: 0 } };

// The learning window's pages live in src/learning/pages, outside src/pages,
// and are added only when the build has a feed (src/lib/learning-feed.mjs):
// a build without one has no /learning/ at all, never an empty window.
const LEARNING_ROUTES = [
  ["/learning", "index.astro"],
  ["/learning/heartbeat", "heartbeat.astro"],
  ["/learning/card/[id]", "card/[id].astro"],
  ["/learning/[subject]", "[subject]/index.astro"],
  ["/learning/[subject]/[notebook]", "[subject]/[notebook].astro"],
];
/** @type {import("astro").AstroIntegration} */
const learningWindow = {
  name: "learning-window",
  hooks: {
    "astro:config:setup": ({ injectRoute }) => {
      if (!hasFeed()) return;
      for (const [pattern, file] of LEARNING_ROUTES) injectRoute({ pattern: String(pattern), entrypoint: `./src/learning/pages/${file}` });
    },
  },
};
// The council page's file is src/council/pages/index.astro, outside src/pages,
// and its route is added only when the switch is on (src/lib/council-page.mjs):
// a build with it off has no /council/ at all.
/** @type {import("astro").AstroIntegration} */
const councilPage = {
  name: "council-page",
  hooks: {
    "astro:config:setup": ({ injectRoute }) => {
      if (councilPageOn()) injectRoute({ pattern: "/council", entrypoint: COUNCIL_PAGE_FILE });
    },
  },
};
// /build.json: the commit and time of this build, for the live-snapshot check.
config.integrations = [...(config.integrations ?? []), buildStampIntegration(), learningWindow, councilPage];

export default defineConfig(config);
