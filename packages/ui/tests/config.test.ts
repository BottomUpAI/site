import { expect, test } from "vitest";
import remarkSmartypants from "remark-smartypants";
import { remarkAuthorship } from "../src/authorship/remark-authorship";
import { siteConfig } from "../src/config";
import { rehypeWriteMarkers } from "../src/rehype-write-markers";
import { SHIKI } from "../src/shiki";

test("every site is built the same way, apart from its address", () => {
  const config = siteConfig({ site: "https://x.example" });
  expect(config).toEqual({
    site: "https://x.example",
    trailingSlash: "always",
    build: { format: "directory", inlineStylesheets: "never" },
    compressHTML: true,
    // The link-preview pictures, drawn after the build (packages/site-tools/share).
    integrations: [expect.objectContaining({ name: "share-cards" }), expect.objectContaining({ name: "sheets-in-head" })],
    // No script is ever inlined: the CSP (script-src 'self') blocks one.
    vite: { build: { assetsInlineLimit: 0 } },
    markdown: { remarkPlugins: [], rehypePlugins: [rehypeWriteMarkers], shikiConfig: SHIKI },
  });
});

test("a site may add to how its Markdown is read (the [[links]] of the wiki and the blog)", () => {
  const plugin = () => () => {};
  expect(siteConfig({ site: "https://x.example", remarkPlugins: [plugin] }).markdown?.remarkPlugins).toEqual([plugin]);
});

test("a site whose text isn't Nathan's to write leaves out the [[WRITE: …]] markers", () => {
  expect(siteConfig({ site: "https://x.example", markers: false }).markdown).toEqual({ remarkPlugins: [], rehypePlugins: [], shikiConfig: SHIKI });
});

test("a site that marks who is talking reads its tags first, then smart punctuation, then its own additions", () => {
  const plugin = () => () => {};
  const markdown = siteConfig({ site: "https://x.example", remarkPlugins: [plugin], authorship: { storeDir: "/store" } }).markdown;
  // Astro's own smart punctuation would run before the tags bring the store's text in.
  expect(markdown?.smartypants).toBe(false);
  expect(markdown?.remarkPlugins).toEqual([[remarkAuthorship, { storeDir: "/store", lenient: false }], remarkSmartypants, plugin]);
});
