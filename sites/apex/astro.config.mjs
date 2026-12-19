// @ts-check
import { defineConfig } from "astro/config";
import { siteConfig } from "@bottomuplabs/ui/config";

// Scripts are never inlined: the production CSP (script-src 'self') blocks an
// inline script, so the heartbeat's replay must load from a file.
const config = siteConfig({ site: "https://bottomuplabs.ai" });
config.vite = { build: { assetsInlineLimit: 0 } };

export default defineConfig(config);
