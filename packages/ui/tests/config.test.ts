import { expect, test } from "vitest";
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
