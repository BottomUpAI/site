import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const script = fileURLToPath(new URL("../count-posts.mjs", import.meta.url));
const count = (...args: string[]) => {
  const run = spawnSync("node", [script, ...args], { encoding: "utf8" });
  return { status: run.status, out: run.stdout.trim(), err: run.stderr };
};
const dir = (files: Record<string, string>) => {
  const root = mkdtempSync(join(tmpdir(), "count-posts-"));
  for (const [name, content] of Object.entries(files)) writeFileSync(join(root, name), content);
  return root;
};
const post = (more = "") => `---\ntitle: T\ndate: 2026-01-01\n${more}---\n\nBody.\n`;

test("an empty or missing folder has no posts", () => {
  expect(count(dir({ ".gitkeep": "" }))).toMatchObject({ status: 0, out: "0" });
  expect(count(join(tmpdir(), "no-such-posts-folder"))).toMatchObject({ status: 0, out: "0" });
});

test("drafts, day data and other files are not counted", () => {
  const root = dir({
    "2026-01-01-a.md": post(),
    "2026-01-02-b.md": post("description: D\n"),
    "2026-01-03-c.md": post("draft: true\n"),
    "2026-01-04-d.md": post("draft:   true   # not yet\n"),
    "2026-01-01-a.json": "{}",
    "notes.txt": "",
  });
  expect(count(root)).toMatchObject({ status: 0, out: "2" });
});

test("draft: false, and the word draft in a post's body, still count", () => {
  expect(count(dir({ "2026-01-01-a.md": post("draft: false\n"), "2026-01-02-b.md": `${post()}draft: true\n` }))).toMatchObject({ status: 0, out: "2" });
});

test("no folder named: usage, exit 2", () => {
  expect(count().status).toBe(2);
});

test("the template, and any other _file, is not a post", () => {
  expect(count(dir({ "_template.md": post(), "2026-01-01-a.md": post() }))).toMatchObject({ status: 0, out: "1" });
  expect(count(dir({ "_template.md": post() }))).toMatchObject({ status: 0, out: "0" });
});
