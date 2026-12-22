// A pull request's preview links to the other previews, not to production
// (site#103). Production builds never run this.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseOrigins, rewriteFolder, rewriteLinks } from "../packages/site-tools/preview-origins.mjs";

const ORIGINS = parseOrigins(["bottomuplabs.ai=https://pr-7.preview.example", "blog.bottomuplabs.ai=https://pr-7-blog.preview.example"]);
const rewrite = (html) => rewriteLinks(html, ORIGINS).html;

test("a link to another site goes to that site's preview, keeping its path, query and fragment", () => {
  assert.equal(rewrite('<a href="https://blog.bottomuplabs.ai/2026/12/07/?a=1#top">x</a>'), '<a href="https://pr-7-blog.preview.example/2026/12/07/?a=1#top">x</a>');
  assert.equal(rewrite('<a class="home" href="https://bottomuplabs.ai/">x</a>'), '<a class="home" href="https://pr-7.preview.example/">x</a>');
  assert.equal(rewrite('<a href="https://bottomuplabs.ai">x</a>'), '<a href="https://pr-7.preview.example">x</a>');
});

test("an attribute holding a > before the href doesn't hide the link", () => {
  assert.equal(rewrite('<a aria-label="1 > 0" href="https://blog.bottomuplabs.ai/">x</a>'), '<a aria-label="1 > 0" href="https://pr-7-blog.preview.example/">x</a>');
});

test("only links move: the canonical address, text and data attributes stay", () => {
  for (const html of [
    '<link rel="canonical" href="https://bottomuplabs.ai/">',
    '<meta property="og:url" content="https://bottomuplabs.ai/">',
    "<p>https://blog.bottomuplabs.ai/</p>",
    '<a data-href="https://blog.bottomuplabs.ai/">x</a>',
    '<abbr href="https://blog.bottomuplabs.ai/">x</abbr>',
  ])
    assert.equal(rewrite(html), html);
});

test("other hosts stay, look-alikes included", () => {
  for (const href of ["https://resume.bottomuplabs.ai/resume.pdf", "https://bottomuplabs.ai.example.com/", "https://github.com/x", "mailto:hello@bottomuplabs.ai", "/about/"]) {
    const html = `<a href="${href}">x</a>`;
    assert.equal(rewrite(html), html);
  }
});

test("every HTML file in the folder is rewritten, and nothing else", () => {
  const dir = mkdtempSync(join(tmpdir(), "preview-origins-"));
  mkdirSync(join(dir, "apex", "about"), { recursive: true });
  const link = '<a href="https://blog.bottomuplabs.ai/">x</a>';
  writeFileSync(join(dir, "apex", "about", "index.html"), link + link);
  writeFileSync(join(dir, "apex", "about.md"), link);
  assert.equal(rewriteFolder(dir, ORIGINS), 2);
  assert.ok(readFileSync(join(dir, "apex", "about", "index.html"), "utf8").includes("pr-7-blog.preview.example"));
  assert.equal(readFileSync(join(dir, "apex", "about.md"), "utf8"), link);
});

test("an origins map that is empty or malformed is refused", () => {
  assert.throws(() => parseOrigins([]));
  assert.throws(() => parseOrigins(["bottomuplabs.ai"]));
  assert.throws(() => parseOrigins(["bottomuplabs.ai=http://x.example"]));
  assert.throws(() => parseOrigins(["bottomuplabs.ai=https://x.example/path"]));
});
