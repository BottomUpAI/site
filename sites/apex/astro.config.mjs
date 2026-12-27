// @ts-check
import { resolve } from "node:path";
import { defineConfig } from "astro/config";
import { siteConfig } from "@bottomuplabs/ui/config";
import { remarkWikiLinks } from "@bottomuplabs/site-tools/wikilinks.mjs";
import { buildStampIntegration } from "./src/lib/build-stamp.mjs";
import { preloadHomeIntegration } from "./src/lib/preload-home.mjs";
import { contentDirs } from "./src/lib/content-dirs.mjs";
import { AGENT_PAGE_FILE, agentPagesOn, liveNine, NINE_PAGE_DIR } from "./src/lib/agent-pages.mjs";
import { COUNCIL_PAGE_FILE, councilPageOn } from "./src/lib/council-page.mjs";
import { hasFeed } from "./src/lib/learning-feed.mjs";
import { operaPlugin } from "./src/opera/plugin.mjs";
import { editions } from "./src/paper/gate.mjs";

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
// The part of the drawing kit the council page and the agents' pages share (defs, text, parts and the palette) is always one chunk, whichever
// pages are built: left to the bundler it is bundled into /council/'s own script when that is the only page that uses it, and split into a
// shared chunk as soon as an agent's page uses it too, which changed what /council/ downloads with a build switch. Pinned, /council/'s bytes
// do not depend on it (check-budgets counts the chunk a page imports, so the budget sees it either way). The dials (draw.ts) are left out:
// the council page draws none, so it does not carry them.
const KIT = /packages\/ui\/src\/agents\/(?:defs|text|parts|palette)\.ts$|packages\/ui\/src\/agents\/palette\.json$/;
config.vite = {
  ...config.vite,
  // The opera house: the player reads the pieces the door lets in from a virtual module (src/opera/plugin.mjs).
  plugins: [...(config.vite?.plugins ?? []), operaPlugin()],
  // True only in a chart-room build (LOOK=chart): the bundler drops what is behind it otherwise (home's scene chunk), so a build without the switch ships the same script as before.
  define: { ...config.vite?.define, __CHART__: JSON.stringify(process.env["LOOK"] === "chart") },
  build: { ...config.vite?.build, assetsInlineLimit: 0, rolldownOptions: { output: { codeSplitting: { groups: [{ name: "agents-kit", test: KIT }] } } } },
};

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
// The agents' pages: src/agent-pages/pages/[handle].astro, outside src/pages,
// added only when AGENT_PAGES=1 (src/lib/agent-pages.mjs). Its getStaticPaths
// lists only LIVE_AGENTS, so any other handle is a 404.
/** @type {import("astro").AstroIntegration} */
const agentPages = {
  name: "agent-pages",
  hooks: {
    "astro:config:setup": ({ injectRoute }) => {
      if (!agentPagesOn()) return;
      injectRoute({ pattern: "/agents/[handle]", entrypoint: AGENT_PAGE_FILE });
      // the nine whose page is NinePage: one route and entry file each (a static route wins over [handle])
      for (const h of liveNine()) injectRoute({ pattern: `/agents/${h}`, entrypoint: `${NINE_PAGE_DIR}/${h}.astro` });
    },
  },
};
// The Fog Bell: src/paper/pages/*, outside src/pages, added only while a pressed edition is in src/paper/editions (src/paper/gate.mjs):
// a build with none has no /paper/ at all. The back numbers' page needs a second edition.
/** @type {import("astro").AstroIntegration} */
const paper = {
  name: "paper",
  hooks: {
    "astro:config:setup": ({ injectRoute }) => {
      const found = editions();
      if (found.length === 0) return;
      injectRoute({ pattern: "/paper", entrypoint: "./src/paper/pages/latest.astro" });
      injectRoute({ pattern: "/paper/[date]", entrypoint: "./src/paper/pages/edition.astro" });
      if (found.length > 1) injectRoute({ pattern: "/paper/back", entrypoint: "./src/paper/pages/back.astro" });
    },
  },
};
// /build.json: the commit and time of this build, for the live-snapshot check.
config.integrations = [...(config.integrations ?? []), buildStampIntegration(), preloadHomeIntegration(), learningWindow, councilPage, agentPages, paper];

export default defineConfig(config);
