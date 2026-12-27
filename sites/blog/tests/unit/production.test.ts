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

/** What Nathan copies to start a post. It sits in the posts folder and is not one. */
const TEMPLATE = fileURLToPath(new URL("../../src/content/posts/_template.md", import.meta.url));

/** What `npm run build:production` does, into a scratch folder. */
function build(post: string, withTemplate = false, others: Record<string, string> = {}, wiki: Record<string, string> = {}) {
  const posts = mkdtempSync(join(tmpdir(), "blog-posts-"));
  writeFileSync(join(posts, "2026-01-05-x.md"), post);
  for (const [name, source] of Object.entries(others)) writeFileSync(join(posts, name), source);
  if (withTemplate) copyFileSync(TEMPLATE, join(posts, "_template.md"));
  // The wiki's pages, which a post may link to.
  const pages = mkdtempSync(join(tmpdir(), "blog-wiki-pages-"));
  for (const [name, source] of Object.entries(wiki)) writeFileSync(join(pages, name), source);
  const out = mkdtempSync(join(tmpdir(), "blog-production-"));
  const result = spawnSync(astro, ["build", "--outDir", out], {
    cwd: site,
    encoding: "utf8",
    env: { ...process.env, POSTS_DIR: posts, PAGES_DIR: pages, JOURNALS_DIR: fileURLToPath(new URL("../fixtures/journals", import.meta.url)), FORWARD_FILE: fileURLToPath(new URL("../fixtures/forward-off.json", import.meta.url)), DAYS_DIR: mkdtempSync(join(tmpdir(), "blog-days-")) },
  });
  return { status: result.status, log: result.stdout + result.stderr, out };
}

function production(post: string, withTemplate = false, others: Record<string, string> = {}, wiki: Record<string, string> = {}) {
  const built = build(post, withTemplate, others, wiki);
  expect(built.status, built.log).toBe(0);
  const out = built.out;
  const gate = spawnSync("node", [check, out], { encoding: "utf8" });
  return { status: gate.status, log: gate.stdout + gate.stderr, out };
}

const post = ({ title = "T", description = "", body = "Body." }) =>
  `---\ntitle: "${title}"\ndate: 2026-01-05\n${description === "" ? "" : `description: "${description}"\n`}---\n\n${body}\n`;

test.each([
  ["the body", post({ body: "Some text. [[WRITE: the rest]]" })],
  ["the title", post({ title: "[[WRITE: title]]" })],
  ["the description", post({ description: "[[WRITE: one line]]" })],
])("a marker in %s fails the production build", (_, source) => {
  expect(production(source).status).toBe(1);
}, 180_000);

test("a finished post passes", () => {
  expect(production(post({ description: "D" })).status).toBe(0);
}, 180_000);

test("the template is in the posts folder, holds only placeholders, and is never built", () => {
  const template = readFileSync(TEMPLATE, "utf8");
  expect(template).toContain('title: "[[WRITE: title]]"');
  expect(template).toContain("[[WRITE: the post]]");
  // Its markers would fail the gate if it were built.
  const built = production(post({ description: "D" }), true);
  expect(built.log).toContain("total: 0 marker(s)");
  expect(built.status).toBe(0);
  expect(existsSync(join(built.out, "_template"))).toBe(false);
  expect(readdirSync(built.out).filter((entry) => entry.includes("template"))).toEqual([]);
}, 180_000);

// [[Links]] to posts and to the wiki's pages: see packages/site-tools/wikilinks.mjs.
const dated = (title: string, date: string, draft = false) => `---\ntitle: "${title}"\ndate: ${date}\n${draft ? "draft: true\n" : ""}---\n\nWords.\n`;
const page = (title: string, draft = false) => `---\ntitle: "${title}"\n${draft ? "draft: true\n" : ""}---\n\nWords.\n`;

test("a [[link]] in a post: to another post, to a wiki page, and to drafts of either", () => {
  const body = "See [[Where I'm Going]], [[2026-01-06-where-im-going|there]], [[Mathematics]], [[Draft Post]] and [[Draft Page]].";
  const built = production(
    post({ body }),
    false,
    { "2026-01-06-where-im-going.md": dated("Where I'm Going", "2026-01-06"), "2026-01-07-draft-post.md": dated("Draft Post", "2026-01-07", true) },
    { "mathematics.md": page("Mathematics"), "draft-page.md": page("Draft Page", true) },
  );
  expect(built.status).toBe(0);
  const html = readFileSync(join(built.out, "2026", "01", "05", "x", "index.html"), "utf8");
  expect(html).toContain('<a href="/2026/01/06/where-im-going/">Where I’m Going</a>');
  expect(html).toContain('<a href="/2026/01/06/where-im-going/">there</a>');
  expect(html).toContain('<a href="https://wiki.bottomuplabs.ai/mathematics/">Mathematics</a>');
  expect(html).toContain("Draft Post and Draft Page.");
}, 180_000);

test("a [[link]] to nothing fails the build and names the post and the link", () => {
  const built = build(post({ body: "See [[Nowhere]]." }));
  expect(built.status).not.toBe(0);
  expect(built.log).toContain("2026-01-05-x.md: [[Nowhere]] links to no page or post. Create it first; a draft will do");
}, 180_000);
