// The production build must fail while a [[WRITE: …]] marker is anywhere in a
// post: nothing of Nathan's ships half-written.
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const site = fileURLToPath(new URL("../..", import.meta.url));
const astro = fileURLToPath(new URL("../../../../node_modules/.bin/astro", import.meta.url));
const check = fileURLToPath(new URL("../../../../packages/site-tools/check-placeholders.mjs", import.meta.url));

/** What `npm run build:production` does, into a scratch folder. (Not as CI:
 *  there the pages must be in the repository, for their dates.) */
function production(post: string) {
  const posts = mkdtempSync(join(tmpdir(), "wiki-pages-"));
  writeFileSync(join(posts, "x.md"), post);
  const out = mkdtempSync(join(tmpdir(), "wiki-production-"));
  const build = spawnSync(astro, ["build", "--outDir", out], { cwd: site, encoding: "utf8", env: { ...process.env, CI: "", PAGES_DIR: posts } });
  expect(build.status, build.stdout + build.stderr).toBe(0);
  const gate = spawnSync("node", [check, out], { encoding: "utf8" });
  return { status: gate.status, log: gate.stdout + gate.stderr };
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
