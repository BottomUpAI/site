import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { gitDates } from "../../src/lib/git-dates.ts";

const script = fileURLToPath(new URL("../../scripts/check-content.mjs", import.meta.url));
const NOTEBOOK = JSON.stringify({ nbformat: 4, nbformat_minor: 5, metadata: {}, cells: [] });

function tree(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "check-content-"));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

const run = (...args: string[]) => {
  const r = spawnSync("node", [script, ...args], { encoding: "utf8" });
  return { status: r.status, out: r.stdout, err: r.stderr };
};

const git = (cwd: string, ...args: string[]) => {
  const r = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "t",
      GIT_AUTHOR_EMAIL: "t@example.com",
      GIT_COMMITTER_NAME: "t",
      GIT_COMMITTER_EMAIL: "t@example.com",
      GIT_AUTHOR_DATE: process.env["TEST_DATE"] ?? "2026-11-05T12:00:00Z",
      GIT_COMMITTER_DATE: process.env["TEST_DATE"] ?? "2026-11-05T12:00:00Z",
    },
  });
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout;
};

const GOOD = {
  "nes/index.yaml":
    "title: NES\nnotebooks:\n  00-a:\n    status: complete\n    completed: 2026-11-07\n  01-b:\n    status: in-progress\n  02-c:\n    status: draft\n",
  "nes/00-a.ipynb": NOTEBOOK,
  "nes/01-b.ipynb": NOTEBOOK,
  "nes/02-c.ipynb": NOTEBOOK,
  "nes/zz-scratch.ipynb": NOTEBOOK,
  "shaders/index.yaml": "title: Shaders\nnotebooks: {}\n",
  "tools/drill.ipynb": NOTEBOOK,
};

describe("check-content", () => {
  test("a good tree: a summary, the drafts and the unlisted, exit 0", () => {
    const r = run(tree(GOOD));
    expect(r.status, r.err).toBe(0);
    expect(r.out).toContain("2 subjects, 2 published, 1 draft, 0 reset, 1 unlisted");
    expect(r.out).toContain("draft: nes/02-c");
    expect(r.out).toContain("unlisted: nes/zz-scratch.ipynb");
    expect(r.out).toContain("ignored folders: tools");
  });

  test("--json prints the catalog", () => {
    const r = run(tree(GOOD), "--json");
    expect(r.status, r.err).toBe(0);
    const catalog = JSON.parse(r.out);
    expect(catalog.subjects.map((s: { id: string }) => s.id).sort()).toEqual(["nes", "shaders"]);
    expect(catalog.drafts).toEqual(["nes/02-c"]);
  });

  test("a broken tree: each problem on its own line, exit 1", () => {
    const r = run(tree({ ...GOOD, "nes/00-a.ipynb": "{ nope", "shaders/index.yaml": "notebooks: {}\n" }));
    expect(r.status).toBe(1);
    expect(r.err.trim().split("\n")).toEqual(["nes/00-a.ipynb: not valid JSON", "shaders/index.yaml: title is required"]);
  });

  test("a secrets file or a log in the tree is a problem, named", () => {
    const r = run(tree({ ...GOOD, ".env": "KEY=1", "tools/drill-log.jsonl": "{}", ".venv/lib/x.jsonl": "{}", "nes/.env.local": "" }));
    expect(r.status).toBe(1);
    expect(r.err.trim().split("\n")).toEqual([
      ".env: private files (.env, *.jsonl) must not be in this repository",
      "nes/.env.local: private files (.env, *.jsonl) must not be in this repository",
      "tools/drill-log.jsonl: private files (.env, *.jsonl) must not be in this repository",
    ]);
  });

  test("in a git checkout, a file git ignores is not a problem, but an untracked one is", () => {
    const root = tree({ ...GOOD, ".gitignore": "data/\n", "nes/data/run.jsonl": "{}" });
    git(root, "init", "-q", "-b", "main");
    expect(run(root).status).toBe(0);
    writeFileSync(join(root, "nes/log.jsonl"), "{}");
    expect(run(root).err).toContain("nes/log.jsonl: private files");
  });

  test("a notebook git ignores is not reported as unlisted", () => {
    const root = tree({ ...GOOD, ".gitignore": "data/\n", "nes/data/old-copy.ipynb": NOTEBOOK });
    expect(run(root).out).toContain("unlisted: nes/data/old-copy.ipynb");
    git(root, "init", "-q", "-b", "main");
    const r = run(root);
    expect(r.out).not.toContain("old-copy");
    expect(r.out).toContain("unlisted: nes/zz-scratch.ipynb");
    expect(r.out).toContain("1 unlisted");
  });

  test("no directory, or one that is not there: usage, exit 2", () => {
    expect(run().status).toBe(2);
    expect(run("/definitely/not/here").status).toBe(2);
  });
});

describe("gitDates", () => {
  test("first and last commit dates of a file, following a rename; nothing for an uncommitted file", () => {
    const root = tree({ "nes/a.ipynb": NOTEBOOK });
    git(root, "init", "-q", "-b", "main");
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "one");
    mkdirSync(join(root, "moved"));
    git(root, "mv", "nes/a.ipynb", "moved/a.ipynb");
    process.env["TEST_DATE"] = "2026-12-01T12:00:00Z";
    git(root, "commit", "-q", "-m", "two");
    delete process.env["TEST_DATE"];
    writeFileSync(join(root, "moved/new.ipynb"), NOTEBOOK);
    const dates = gitDates(root);
    expect(dates("moved/a.ipynb")).toEqual({ first: "2026-11-05", last: "2026-12-01" });
    expect(dates("moved/new.ipynb")).toEqual({});
  });

  test("outside a git checkout, nothing is known", () => {
    expect(gitDates(tree({ "a.ipynb": NOTEBOOK }))("a.ipynb")).toEqual({});
  });
});
