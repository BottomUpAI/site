#!/usr/bin/env node
// Checks a checkout of the notebooks repo the way the site build reads it.
//
//   node scripts/check-content.mjs <notebooks dir> [--json]
//
// Exit 0: prints a summary, then the drafts, the unlisted notebooks and the
// folders that aren't subjects. With --json, prints the catalog instead.
// Exit 1: prints each problem on its own line (stderr).
// Exit 2: usage.
//
// The automatic commit in the notebooks repo runs this before every commit, so
// it also refuses the private files that must never be pushed there: .env
// files and *.jsonl logs.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { CatalogError, loadCatalog } from "../src/lib/catalog.ts";
import { gitDates, gitIgnored } from "../src/lib/git-dates.ts";

const args = process.argv.slice(2);
const json = args.includes("--json");
const [root, ...extra] = args.filter((arg) => arg !== "--json");
if (root === undefined || extra.length > 0 || !existsSync(root) || !statSync(root).isDirectory()) {
  console.error("usage: check-content.mjs <notebooks dir> [--json]");
  process.exit(2);
}

/** Every file git would commit (tracked, or untracked and not ignored); outside
 *  a checkout, every file except those in folders that are never committed. */
function files() {
  const git = spawnSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" });
  if (git.status === 0) return git.stdout.split("\0").filter((path) => path !== "" && existsSync(join(root, path)));
  const found = [];
  const walk = (dir) => {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      const path = dir === "" ? entry.name : `${dir}/${entry.name}`;
      if (entry.isDirectory()) {
        if (![".git", ".venv", "node_modules", "__pycache__"].includes(entry.name)) walk(path);
      } else found.push(path);
    }
  };
  walk("");
  return found;
}

const isPrivate = (path) => /^\.env(\..*)?$/.test(basename(path)) || path.endsWith(".jsonl");
const problems = files()
  .filter(isPrivate)
  .sort()
  .map((path) => `${path}: private files (.env, *.jsonl) must not be in this repository`);

let catalog;
try {
  catalog = loadCatalog(root, gitDates(root), gitIgnored(root));
} catch (error) {
  if (!(error instanceof CatalogError)) throw error;
  problems.unshift(...error.problems);
}

if (problems.length > 0 || catalog === undefined) {
  for (const problem of problems) console.error(problem);
  process.exit(1);
}

if (json) {
  console.log(JSON.stringify(catalog, null, 2));
} else {
  const published = catalog.subjects.reduce((sum, subject) => sum + subject.notebooks.length, 0);
  const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  console.log(
    `${count(catalog.subjects.length, "subject")}, ${published - catalog.resets.length} published, ${count(catalog.drafts.length, "draft")}, ${catalog.resets.length} reset, ${catalog.unlisted.length} unlisted`,
  );
  for (const draft of catalog.drafts) console.log(`draft: ${draft}`);
  for (const reset of catalog.resets) console.log(`reset: ${reset}`);
  for (const path of catalog.unlisted) console.log(`unlisted: ${path}`);
  if (catalog.ignored.length > 0) console.log(`ignored folders: ${catalog.ignored.join(", ")}`);
}
