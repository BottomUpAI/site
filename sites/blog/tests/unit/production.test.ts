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
function production(post: string, withTemplate = false) {
  const posts = mkdtempSync(join(tmpdir(), "blog-posts-"));
  writeFileSync(join(posts, "2026-01-05-x.md"), post);
  if (withTemplate) copyFileSync(TEMPLATE, join(posts, "_template.md"));
  const out = mkdtempSync(join(tmpdir(), "blog-production-"));
  const build = spawnSync(astro, ["build", "--outDir", out], { cwd: site, encoding: "utf8", env: { ...process.env, POSTS_DIR: posts, DAYS_DIR: mkdtempSync(join(tmpdir(), "blog-days-")) } });
  expect(build.status, build.stdout + build.stderr).toBe(0);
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
