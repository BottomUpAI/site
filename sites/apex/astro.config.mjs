// @ts-check
import { defineConfig } from "astro/config";
import { siteConfig } from "@bottomuplabs/ui/config";

// Scripts are never inlined: the production CSP (script-src 'self') blocks an
// inline script, so the heartbeat's replay must load from a file.
export default defineConfig({
  ...siteConfig({ site: "https://bottomuplabs.ai" }),
  vite: { build: { assetsInlineLimit: 0 } },
});
