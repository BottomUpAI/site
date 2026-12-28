import type { AstroUserConfig } from "astro";
import remarkSmartypants from "remark-smartypants";
import { type AuthorshipOptions, remarkAuthorship } from "./authorship/remark-authorship.ts";
import { shareCards } from "../../site-tools/share/integration.mjs";
import { sheetsInHeadIntegration } from "../../site-tools/sheets-in-head.mjs";
import { rehypeWriteMarkers } from "./rehype-write-markers.ts";
import { SHIKI } from "./shiki.ts";

/** The Astro configuration every bottomuplabs.ai site shares: only the address
 *  differs. A site's astro.config.mjs is `defineConfig(siteConfig({ site }))`.
 *  `markers: false` is for a site with no [[WRITE: …]] placeholders (the
 *  notebooks site, whose text isn't Nathan's alone to write). */
type RemarkPlugins = NonNullable<NonNullable<AstroUserConfig["markdown"]>["remarkPlugins"]>;
// The plugin Astro itself runs when `smartypants` is on, with the same (default)
// options. Its types are written for any unist tree, not a Markdown root.
const smartypants = remarkSmartypants as unknown as RemarkPlugins[number];

/** `remarkPlugins` are a site's own additions to how its Markdown is read
 *  (the wiki's [[links]]).
 *
 *  `authorship` marks who is talking (see authorship/remark-authorship.ts):
 *  `storeDir` is the agent store, and `timelineNote` gives an embedded
 *  timeline's note for its card. Its plugin runs first, so the text it brings
 *  in from the store goes through the site's own plugins too; smart
 *  punctuation, which Astro runs before any site plugin, then runs after it
 *  instead. Only the dev server shows a broken tag in place rather than
 *  failing. */
export function siteConfig({
  site,
  markers = true,
  remarkPlugins = [],
  authorship,
}: {
  site: string;
  markers?: boolean;
  remarkPlugins?: RemarkPlugins;
  authorship?: Pick<AuthorshipOptions, "storeDir" | "timelineNote">;
}): AstroUserConfig {
  const authored: RemarkPlugins = authorship
    ? [[remarkAuthorship, { ...authorship, lenient: process.argv.includes("dev") }], smartypants, ...remarkPlugins]
    : remarkPlugins;
  return {
    site,
    // Every page's link-preview picture, drawn after the build (packages/site-tools/share).
    // And no stylesheet left in a page's body, where it would not hold the page back (site-tools/sheets-in-head.mjs).
    integrations: [shareCards(), sheetsInHeadIntegration()],
    trailingSlash: "always",
    build: {
      format: "directory",
      inlineStylesheets: "never",
    },
    compressHTML: true,
    // Nothing small is inlined into the page, scripts and any other asset
    // alike (Vite's default inlines assets under 4 KB as data URIs, and Astro
    // inlines a small script). The CSP (script-src 'self') blocks an inline
    // script; a page with cards loads the cards script from a file (Cards.astro).
    vite: { build: { assetsInlineLimit: 0 } },
    markdown: {
      remarkPlugins: authored,
      ...(authorship && { smartypants: false }),
      rehypePlugins: markers ? [rehypeWriteMarkers] : [],
      shikiConfig: SHIKI,
    },
  };
}
