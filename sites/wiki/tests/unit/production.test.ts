// The production build must fail while a [[WRITE: …]] marker is anywhere in a
// post: nothing of Nathan's ships half-written.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const site = fileURLToPath(new URL("../..", import.meta.url));
const astro = fileURLToPath(new URL("../../../../node_modules/.bin/astro", import.meta.url));
const check = fileURLToPath(new URL("../../../../packages/site-tools/check-placeholders.mjs", import.meta.url));

/** What Nathan copies to start a page. It sits in the pages folder and is not one. */
const TEMPLATE = fileURLToPath(new URL("../../src/content/pages/_template.md", import.meta.url));

/** What `npm run build:production` does, into a scratch folder. (Not as CI:
 *  there the pages must be in the repository, for their dates.) */
function build(post: string, withTemplate = false, others: Record<string, string> = {}, blog: Record<string, string> = {}) {
  const posts = mkdtempSync(join(tmpdir(), "wiki-pages-"));
  writeFileSync(join(posts, "x.md"), post);
  for (const [name, source] of Object.entries(others)) writeFileSync(join(posts, name), source);
  if (withTemplate) copyFileSync(TEMPLATE, join(posts, "_template.md"));
  // The blog's posts, which a page may link to.
  const blogPosts = mkdtempSync(join(tmpdir(), "wiki-blog-posts-"));
  for (const [name, source] of Object.entries(blog)) writeFileSync(join(blogPosts, name), source);
  const out = mkdtempSync(join(tmpdir(), "wiki-production-"));
  const result = spawnSync(astro, ["build", "--outDir", out], { cwd: site, encoding: "utf8", env: { ...process.env, CI: "", PAGES_DIR: posts, POSTS_DIR: blogPosts } });
  return { status: result.status, log: result.stdout + result.stderr, out };
}

function production(post: string, withTemplate = false, others: Record<string, string> = {}, blog: Record<string, string> = {}) {
  const built = build(post, withTemplate, others, blog);
  expect(built.status, built.log).toBe(0);
  const out = built.out;
  const gate = spawnSync("node", [check, out], { encoding: "utf8" });
  return { status: gate.status, log: gate.stdout + gate.stderr, out };
}

const post = ({ title = "T", description = "", body = "Body." }) =>
  `---\ntitle: "${title}"\n${description === "" ? "" : `description: "${description}"\n`}---\n\n${body}\n`;

test.each([
  ["the body", post({ body: "Some text. [[WRITE: the rest]]" })],
  ["the title", post({ title: "[[WRITE: title]]" })],
  ["the description", post({ description: "[[WRITE: one line]]" })],
])("a marker in %s fails the production build", (_, source) => {
  expect(production(source).status).toBe(1);
}, 180_000);

test("a finished page passes", () => {
  expect(production(post({ description: "D" })).status).toBe(0);
}, 180_000);

test("the template is in the pages folder, holds only placeholders, and is never built", () => {
  const template = readFileSync(TEMPLATE, "utf8");
  expect(template).toContain('title: "[[WRITE: title]]"');
  expect(template).toContain("[[WRITE: the page]]");
  // Its markers would fail the gate if it were built.
  const built = production(post({ description: "D" }), true);
  expect(built.log).toContain("total: 0 marker(s)");
  expect(built.status).toBe(0);
  expect(existsSync(join(built.out, "_template"))).toBe(false);
  expect(readdirSync(built.out).filter((entry) => entry.includes("template"))).toEqual([]);
}, 180_000);

// [[Links]] between pages: see packages/site-tools/wikilinks.mjs.
const other = (title: string, draft = false) => `---\ntitle: "${title}"\n${draft ? "draft: true\n" : ""}---\n\n## A Heading\n\nWords.\n`;

test("a [[link]] to a published page is a link, by title or file name, with other words or to a heading", () => {
  const body = "See [[Other Page]], [[other-page|that one]], [[other page#A Heading]] and `[[not a link]]`.";
  const built = production(post({ body }), false, { "other-page.md": other("Other Page") });
  expect(built.status).toBe(0);
  const html = readFileSync(join(built.out, "x", "index.html"), "utf8");
  expect(html).toContain('<a href="/other-page/">Other Page</a>');
  expect(html).toContain('<a href="/other-page/">that one</a>');
  expect(html).toContain('<a href="/other-page/#a-heading">other page#A Heading</a>');
  expect(html).toContain("<code>[[not a link]]</code>");
  expect(readFileSync(join(built.out, "other-page", "index.html"), "utf8")).toContain('id="a-heading"');
}, 180_000);

test("a [[link]] to a draft is its words, unlinked, and the draft is not built", () => {
  const built = production(post({ body: "See [[Later|what comes later]] and [[Later]]." }), false, { "later.md": other("Later", true) });
  expect(built.status).toBe(0);
  const html = readFileSync(join(built.out, "x", "index.html"), "utf8");
  expect(html).toContain("See what comes later and Later.");
  expect(html).not.toContain("/later/");
  expect(existsSync(join(built.out, "later"))).toBe(false);
}, 180_000);

test("a [[link]] to no page fails the build and names the page and the link", () => {
  const built = build(post({ body: "See [[Nowhere]]." }));
  expect(built.status).not.toBe(0);
  expect(built.log).toContain("x.md: [[Nowhere]] links to no page or post. Create it first; a draft will do");
}, 180_000);

test("a draft may link to no page: it is not published, so it is not checked yet", () => {
  const draft = `---\ntitle: "D"\ndraft: true\n---\n\nSee [[Nowhere]].\n`;
  expect(production(post({}), false, { "d.md": draft }).status).toBe(0);
}, 180_000);

test("a [[link]] to a blog post goes to the blog, by the post's title or its file name; a draft post is only words", () => {
  const blogPost = (title: string, draft = false) => `---\ntitle: "${title}"\ndate: 2026-01-05\n${draft ? "draft: true\n" : ""}---\n\nWords.\n`;
  const body = "See [[Where I'm Going]], [[where-im-going|there]] and [[Not Yet]].";
  const built = production(post({ body }), false, {}, { "2026-01-05-where-im-going.md": blogPost("Where I'm Going"), "2026-01-06-not-yet.md": blogPost("Not Yet", true) });
  expect(built.status).toBe(0);
  const html = readFileSync(join(built.out, "x", "index.html"), "utf8");
  expect(html).toContain('<a href="https://blog.bottomuplabs.ai/2026/01/05/where-im-going/">Where I’m Going</a>');
  expect(html).toContain('<a href="https://blog.bottomuplabs.ai/2026/01/05/where-im-going/">there</a>');
  expect(html).toContain("and Not Yet.");
}, 180_000);
