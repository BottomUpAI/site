import type { AstroUserConfig } from "astro";
import { rehypeWriteMarkers } from "./rehype-write-markers.ts";
import { SHIKI } from "./shiki.ts";

/** The Astro configuration every bottomuplabs.ai site shares: only the address
 *  differs. A site's astro.config.mjs is `defineConfig(siteConfig({ site }))`.
 *  `markers: false` is for a site with no [[WRITE: …]] placeholders (the
 *  notebooks site, whose text isn't Nathan's alone to write). */
type RemarkPlugins = NonNullable<NonNullable<AstroUserConfig["markdown"]>["remarkPlugins"]>;

/** `remarkPlugins` are a site's own additions to how its Markdown is read
 *  (the wiki's [[links]]). */
export function siteConfig({ site, markers = true, remarkPlugins = [] }: { site: string; markers?: boolean; remarkPlugins?: RemarkPlugins }): AstroUserConfig {
  return {
    site,
    trailingSlash: "always",
    build: {
      format: "directory",
      inlineStylesheets: "never",
    },
    compressHTML: true,
    markdown: {
      remarkPlugins,
      rehypePlugins: markers ? [rehypeWriteMarkers] : [],
      shikiConfig: SHIKI,
    },
  };
}
