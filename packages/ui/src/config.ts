import type { AstroUserConfig } from "astro";
import { rehypeWriteMarkers } from "./rehype-write-markers.ts";
import { SHIKI } from "./shiki.ts";

/** The Astro configuration every bottomuplabs.ai site shares: only the address
 *  differs. A site's astro.config.mjs is `defineConfig(siteConfig({ site }))`. */
export function siteConfig({ site }: { site: string }): AstroUserConfig {
  return {
    site,
    trailingSlash: "always",
    build: {
      format: "directory",
      inlineStylesheets: "never",
    },
    compressHTML: true,
    markdown: {
      rehypePlugins: [rehypeWriteMarkers],
      shikiConfig: SHIKI,
    },
  };
}
