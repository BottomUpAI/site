#!/usr/bin/env node
// Prints how many posts a folder would publish: its .md files, less those
// whose front matter says `draft: true` and those named _something (the
// template). The deploy workflow uses it to do
// nothing while the blog has no post, and it runs before anything is
// installed, so it reads front matter itself and depends on nothing.
//
//   node count-posts.mjs <posts folder>
//
// A missing folder has 0 posts. Exit 2 if no folder is named.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const [dir] = process.argv.slice(2);
if (!dir) {
  console.error("usage: count-posts.mjs <posts folder>");
  process.exit(2);
}

/** Whether a post's front matter (between the opening --- lines) sets draft: true. */
function isDraft(source) {
  const frontMatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source)?.[1] ?? "";
  return /^draft:\s*true\s*(#.*)?$/m.test(frontMatter);
}

const posts = existsSync(dir)
  ? readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isFile() && entry.name.endsWith(".md") && !entry.name.startsWith("_") && !isDraft(readFileSync(join(dir, entry.name), "utf8")))
  : [];
console.log(posts.length);
