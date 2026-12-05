import type { AstroUserConfig } from "astro";
import { rehypeWriteMarkers } from "./rehype-write-markers.ts";
import { SHIKI } from "./shiki.ts";

/** The Astro configuration every bottomuplabs.ai site shares: only the address
 *  differs. A site's astro.config.mjs is `defineConfig(siteConfig({ site }))`.
 *  `markers: false` is for a site with no [[WRITE: …]] placeholders (the
 *  notebooks site, whose text isn't Nathan's alone to write). */
export function siteConfig({ site, markers = true }: { site: string; markers?: boolean }): AstroUserConfig {
  return {
    site,
    trailingSlash: "always",
    build: {
      format: "directory",
      inlineStylesheets: "never",
    },
    compressHTML: true,
    markdown: {
      rehypePlugins: markers ? [rehypeWriteMarkers] : [],
      shikiConfig: SHIKI,
    },
  };
}
