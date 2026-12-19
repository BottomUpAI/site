// @ts-check
import { defineConfig } from "astro/config";
import { siteConfig } from "@bottomuplabs/ui/config";
import { hasFeed } from "./src/lib/learning-feed.mjs";

// Scripts are never inlined: the production CSP (script-src 'self') blocks an
// inline script, so the heartbeat's replay must load from a file.
const config = siteConfig({ site: "https://bottomuplabs.ai" });
config.vite = { build: { assetsInlineLimit: 0 } };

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
config.integrations = [learningWindow];

export default defineConfig(config);
