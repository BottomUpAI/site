// The authorship guard: agents may change Nathan's posts and pages only by
// adding or removing tags. The pure rule, the Claude Code hook and the CI check.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync, execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { allowedChange, guardedPath, stripTags, untouchedPath, GUARDED } from "../tools/authorship/guard.mjs";

const HOOK = fileURLToPath(new URL("../tools/authorship/hook.mjs", import.meta.url));
const CHECK = fileURLToPath(new URL("../tools/authorship/check-branch.mjs", import.meta.url));
const UUID = "0b7c8f2e-3a4d-4c1b-9e6f-1a2b3c4d5e6f";

const POST = `---
title: A post
---

First paragraph, his words.

Second paragraph,
over two lines.
`;

// --- The rule --------------------------------------------------------------

test("adding a ref tag is allowed", () => {
  const after = POST.replace("his words.\n", `his words.\n\n<!-- quote:${UUID} -->\n`);
  assert.ok(allowedChange(POST, after));
  assert.ok(allowedChange(POST, `${POST}\n<!-- quote:${UUID} -->\n`), "at the end");
  assert.ok(allowedChange(POST, POST.replace("Second", `<!-- timeline: learning-before-boot-camp -->\n\nSecond`)), "timeline");
  assert.ok(allowedChange(POST, POST.replace("Second", `<!-- embed: some-chart -->\n\nSecond`)), "embed");
});

test("removing a ref tag is allowed", () => {
  const tagged = POST.replace("Second", `<!-- quote:${UUID} -->\n\n<!-- timeline: a-b -->\n\nSecond`);
  assert.ok(allowedChange(tagged, POST));
  assert.equal(stripTags(tagged), stripTags(POST));
});

test("changing a word is refused", () => {
  assert.ok(!allowedChange(POST, POST.replace("his words", "her words")));
  assert.ok(!allowedChange(POST, POST.replace("title: A post", "title: A Post")), "front matter is his too");
  assert.ok(!allowedChange(POST, POST.replace("Second paragraph,\nover", "Second paragraph, over")), "line breaks are kept");
  assert.ok(!allowedChange(POST, `${POST}\nAn agent's new paragraph.\n`), "adding a paragraph");
});

test("adding a begin-quote block is refused", () => {
  const block = `<!-- begin-quote by="Claude" -->\n\nAgent text.\n\n<!-- end-quote -->\n\n`;
  assert.ok(!allowedChange(POST, POST.replace("Second", `${block}Second`)));
  assert.ok(!allowedChange(POST, POST.replace("Second", `<!-- begin-quote by="Claude" -->\n\n<!-- end-quote -->\n\nSecond`)), "even empty");
  assert.ok(!allowedChange(POST, POST.replace("Second", `<!-- quote by="Claude": hi -->\n\nSecond`)), "a one-liner");
});

test("tags are recognized only in their exact forms, on lines of their own", () => {
  for (const tag of [
    `<!-- quote:${UUID.toUpperCase()} -->`,
    `<!-- quote:not-a-uuid -->`,
    `<!-- timeline: Bad Name -->`,
    `<!-- timeline: a--b -->`,
    `<!-- quote:${UUID} --> and words`,
    `<!-- other: thing -->`,
  ]) {
    assert.ok(!allowedChange(POST, POST.replace("Second", `${tag}\n\nSecond`)), tag);
  }
  assert.ok(!allowedChange(POST, POST.replace("his words.", `his words. <!-- quote:${UUID} -->`)), "inline");
});

test("a tag in or above the front matter is refused: it can join a value of his", () => {
  const tag = "<!-- embed: agent-chosen-words -->";
  const wrapped = `---\ntitle: "A long\n  title"\n---\n\nHis words.\n`;
  assert.ok(!allowedChange(wrapped, wrapped.replace("  title", `  ${tag}\n  title`)), "inside");
  assert.ok(!allowedChange(POST, `${tag}\n${POST}`), "above");
});

test("creating a new post is refused", () => {
  assert.ok(!allowedChange(null, POST));
  assert.ok(!allowedChange(undefined, POST));
});

// --- Paths -------------------------------------------------------------------

function siteRepo() {
  const root = mkdtempSync(join(tmpdir(), "authorship-"));
  execFileSync("git", ["init", "-q", "-b", "main", root]);
  execFileSync("git", ["-C", root, "remote", "add", "origin", "https://github.com/BottomUpAI/site.git"]);
  for (const folder of [...GUARDED, "content/store", "sites/blog/src/content/days"]) mkdirSync(join(root, folder), { recursive: true });
  writeFileSync(join(root, "sites/blog/src/content/posts/post.md"), POST);
  writeFileSync(join(root, "sites/blog/src/content/posts/_template.md"), POST);
  writeFileSync(join(root, "sites/apex/src/content/pages/about.md"), POST);
  writeFileSync(join(root, "sites/apex/src/content/pages/page.md"), POST);
  mkdirSync(join(root, "sites/apex/src/content/pages/lines"));
  writeFileSync(join(root, "sites/apex/src/content/pages/lines/2026-12-21.md"), "his line\n");
  return root;
}

test("guarded folders are his", () => {
  const root = siteRepo();
  assert.ok(guardedPath(root, join(root, "sites/blog/src/content/posts/post.md")));
  assert.ok(guardedPath(root, join(root, "sites/apex/src/content/pages/page.md")));
  assert.ok(guardedPath(root, join(root, "sites/apex/src/content/pages/about.md")));
  assert.ok(guardedPath(root, join(root, "sites/apex/src/content/pages/lines/2026-12-22.md")), "his daily line");
  assert.ok(guardedPath(root, join(root, "sites/blog/src/content/posts/new.md")), "a file not yet written");
  assert.ok(!guardedPath(root, join(root, "sites/blog/src/content/posts/_template.md")), "templates are never published");
  assert.ok(!guardedPath(root, join(root, "sites/blog/src/content/posts-old/x.md")));
  assert.ok(!guardedPath(root, join(root, "README.md")));
  assert.ok(!guardedPath(root, "/etc/hosts"));
});

test("guard allows store", () => {
  const root = siteRepo();
  assert.ok(!guardedPath(root, join(root, `content/store/${UUID}.md`)));
});

test("guard allows days", () => {
  const root = siteRepo();
  assert.ok(!guardedPath(root, join(root, "sites/blog/src/content/days/2026-12-20.md")));
});

test("guard resolves relative and symlinked paths", () => {
  const root = siteRepo();
  assert.ok(guardedPath(root, "sites/blog/src/content/posts/post.md"), "relative to the root");
  assert.ok(guardedPath(root, "content/store/../../sites/blog/src/content/posts/post.md"), "through ..");
  const elsewhere = mkdtempSync(join(tmpdir(), "elsewhere-"));
  symlinkSync(join(root, "sites/blog/src/content/posts/post.md"), join(elsewhere, "link.md"));
  symlinkSync(join(root, "sites/blog/src/content"), join(elsewhere, "content"));
  assert.ok(guardedPath(root, join(elsewhere, "link.md")), "a symlink to a post");
  assert.ok(guardedPath(root, join(elsewhere, "content/posts/brand-new.md")), "a new file through a symlinked folder");
  const rootLink = join(elsewhere, "site");
  symlinkSync(root, rootLink);
  assert.ok(guardedPath(rootLink, join(root, "sites/blog/src/content/posts/post.md")), "a symlinked root");
});

// --- The hook ----------------------------------------------------------------

function hook(input) {
  const result = spawnSync(process.execPath, [HOOK], { input: typeof input === "string" ? input : JSON.stringify(input), encoding: "utf8" });
  return { code: result.status, stderr: result.stderr };
}

const postIn = (root) => join(root, "sites/blog/src/content/posts/post.md");

test("hook: an Edit that adds a tag passes", () => {
  const root = siteRepo();
  const result = hook({ tool_name: "Edit", tool_input: { file_path: postIn(root), old_string: "Second", new_string: `<!-- quote:${UUID} -->\n\nSecond` } });
  assert.equal(result.code, 0, result.stderr);
});

test("hook: an Edit that changes a word is refused, naming the file and the rule", () => {
  const root = siteRepo();
  const result = hook({ tool_name: "Edit", tool_input: { file_path: postIn(root), old_string: "his words", new_string: "my words" } });
  assert.equal(result.code, 2);
  assert.match(result.stderr, /post\.md/);
  assert.match(result.stderr, /only by adding or removing/);
  assert.match(result.stderr, /content\/store/);
});

test("hook: Edit with replace_all and Edit with an ambiguous old_string", () => {
  const root = siteRepo();
  const file = postIn(root);
  writeFileSync(file, "A.\n\nB.\n\nA.\n");
  assert.equal(hook({ tool_name: "Edit", tool_input: { file_path: file, old_string: "A.", new_string: `A.\n\n<!-- quote:${UUID} -->`, replace_all: true } }).code, 0);
  assert.equal(hook({ tool_name: "Edit", tool_input: { file_path: file, old_string: "A.", new_string: "C." , replace_all: true } }).code, 2);
  assert.equal(hook({ tool_name: "Edit", tool_input: { file_path: file, old_string: "A.", new_string: `A.\n\n<!-- quote:${UUID} -->` } }).code, 2, "not unique");
  assert.equal(hook({ tool_name: "Edit", tool_input: { file_path: file, old_string: "missing", new_string: "x" } }).code, 2, "not found");
  assert.equal(hook({ tool_name: "Edit", tool_input: { file_path: file, old_string: "", new_string: "x" } }).code, 2, "empty");
});

test("hook: a replacement with $ patterns is taken literally", () => {
  const root = siteRepo();
  const file = postIn(root);
  writeFileSync(file, "Price: $5.\n");
  // String.replace would read $& as the match and keep the text the same.
  assert.equal(hook({ tool_name: "Edit", tool_input: { file_path: file, old_string: "$5", new_string: "$&" } }).code, 2);
});

test("hook: MultiEdit is checked as a whole", () => {
  const root = siteRepo();
  const tagOnly = [
    { old_string: "First", new_string: `<!-- quote:${UUID} -->\n\nFirst` },
    { old_string: "Second", new_string: `<!-- timeline: a -->\n\nSecond` },
  ];
  assert.equal(hook({ tool_name: "MultiEdit", tool_input: { file_path: postIn(root), edits: tagOnly } }).code, 0);
  const sneaky = [...tagOnly, { old_string: "over two", new_string: "over three" }];
  assert.equal(hook({ tool_name: "MultiEdit", tool_input: { file_path: postIn(root), edits: sneaky } }).code, 2);
  // Two edits that cancel out leave his words as they were.
  const undone = [{ old_string: "his words", new_string: "our words" }, { old_string: "our words", new_string: "his words" }];
  assert.equal(hook({ tool_name: "MultiEdit", tool_input: { file_path: postIn(root), edits: undone } }).code, 0);
});

test("hook: Write", () => {
  const root = siteRepo();
  assert.equal(hook({ tool_name: "Write", tool_input: { file_path: postIn(root), content: `${POST}\n<!-- quote:${UUID} -->\n` } }).code, 0);
  assert.equal(hook({ tool_name: "Write", tool_input: { file_path: postIn(root), content: "Agent text.\n" } }).code, 2);
  const created = hook({ tool_name: "Write", tool_input: { file_path: join(root, "sites/apex/src/content/pages/new.md"), content: POST } });
  assert.equal(created.code, 2, "a new page");
  assert.match(created.stderr, /new\.md/);
});

test("hook: files outside the guarded folders pass", () => {
  const root = siteRepo();
  const write = (path) => hook({ tool_name: "Write", tool_input: { file_path: path, content: "Agent text.\n" } }).code;
  assert.equal(write(join(root, `content/store/${UUID}.md`)), 0);
  assert.equal(write(join(root, "sites/blog/src/content/days/2026-12-20.md")), 0);
  assert.equal(write(join(root, "sites/blog/src/content/posts/_template.md")), 0);
  assert.equal(write(join(root, "README.md")), 0);
  // Another repository with the same layout is not the site.
  const other = siteRepo();
  execFileSync("git", ["-C", other, "remote", "set-url", "origin", "https://github.com/someone/else.git"]);
  assert.equal(write(postIn(other)), 0);
  // No repository at all.
  const loose = mkdtempSync(join(tmpdir(), "loose-"));
  assert.equal(write(join(loose, "sites/blog/src/content/posts/post.md")), 0);
});

test("hook: the site is found by its origin in any spelling, or by carrying the guard", () => {
  for (const origin of ["git@github.com:BottomUpAI/site.git", "https://github.com/BottomUpAI/site", "http://local_proxy@127.0.0.1:1234/git/BottomUpAI/site"]) {
    const root = siteRepo();
    execFileSync("git", ["-C", root, "remote", "set-url", "origin", origin]);
    assert.equal(hook({ tool_name: "Write", tool_input: { file_path: postIn(root), content: "x\n" } }).code, 2, origin);
  }
  const root = siteRepo();
  execFileSync("git", ["-C", root, "remote", "remove", "origin"]);
  mkdirSync(join(root, "tools/authorship"), { recursive: true });
  writeFileSync(join(root, "tools/authorship/guard.mjs"), "");
  assert.equal(hook({ tool_name: "Write", tool_input: { file_path: postIn(root), content: "x\n" } }).code, 2);
});

test("hook: relative and symlinked paths are resolved", () => {
  const root = siteRepo();
  const relative = hook({ tool_name: "Write", cwd: root, tool_input: { file_path: "sites/blog/src/content/posts/post.md", content: "x\n" } });
  assert.equal(relative.code, 2);
  const elsewhere = mkdtempSync(join(tmpdir(), "elsewhere-"));
  symlinkSync(postIn(root), join(elsewhere, "link.md"));
  assert.equal(hook({ tool_name: "Write", tool_input: { file_path: join(elsewhere, "link.md"), content: "x\n" } }).code, 2);
  assert.equal(hook({ tool_name: "Edit", tool_input: { file_path: join(elsewhere, "link.md"), old_string: "Second", new_string: `<!-- quote:${UUID} -->\n\nSecond` } }).code, 0);
});

test("hook: anything it can't read is refused", () => {
  const root = siteRepo();
  assert.equal(hook("not json").code, 2);
  assert.equal(hook({ tool_name: "Edit", tool_input: {} }).code, 2);
  assert.equal(hook({ tool_name: "Edit", tool_input: { file_path: postIn(root) } }).code, 2);
  assert.equal(hook({ tool_name: "MultiEdit", tool_input: { file_path: postIn(root), edits: [{}] } }).code, 2);
  assert.equal(hook({ tool_name: "NotebookEdit", tool_input: { file_path: postIn(root) } }).code, 2);
});

test("hook blocks when guard.mjs fails to load", () => {
  const root = siteRepo();
  const input = JSON.stringify({ tool_name: "Write", tool_input: { file_path: join(root, "README.md"), content: "x\n" } });
  for (const guard of ["export const = broken;\n", null]) {
    const dir = mkdtempSync(join(tmpdir(), "hook-copy-"));
    writeFileSync(join(dir, "hook.mjs"), readFileSync(HOOK));
    if (guard !== null) writeFileSync(join(dir, "guard.mjs"), guard);
    const result = spawnSync(process.execPath, [join(dir, "hook.mjs")], { input, encoding: "utf8" });
    assert.equal(result.status, 2, guard === null ? "missing guard.mjs" : "broken guard.mjs");
    assert.match(result.stderr, /authorship guard failed/);
  }
});

// --- The CI check ------------------------------------------------------------

function branchRepo() {
  const root = siteRepo();
  const run = (...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8" });
  run("config", "user.email", "test@example.com");
  run("config", "user.name", "Test");
  run("add", "-A");
  run("commit", "-q", "-m", "base");
  const branch = (name, change) => {
    run("checkout", "-q", "-b", name, "main");
    change();
    run("add", "-A");
    run("commit", "-q", "--allow-empty", "-m", name);
    run("checkout", "-q", "main");
  };
  return { root, run, branch };
}

function check(root, args, env = {}) {
  const { GITHUB_HEAD_REF: _, ...rest } = process.env;
  const result = spawnSync(process.execPath, [CHECK, ...args], { cwd: root, encoding: "utf8", env: { ...rest, ...env } });
  return { code: result.status, out: result.stdout + result.stderr };
}

test("check-branch: a branch that changes a word in a post fails", () => {
  const { root, branch } = branchRepo();
  branch("agent/edit", () => writeFileSync(postIn(root), POST.replace("his words", "my words")));
  const result = check(root, ["main", "agent/edit"]);
  assert.equal(result.code, 1);
  assert.match(result.out, /sites\/blog\/src\/content\/posts\/post\.md: his words changed/);
  assert.equal(check(root, ["main", "agent/edit"], { GITHUB_HEAD_REF: "agent/edit" }).code, 1);
});

test("check-branch: tags, the store, days and templates pass", () => {
  const { root, branch } = branchRepo();
  branch("agent/tags", () => {
    writeFileSync(postIn(root), POST.replace("Second", `<!-- quote:${UUID} -->\n\nSecond`));
    writeFileSync(join(root, `content/store/${UUID}.md`), "Agent text.\n");
    writeFileSync(join(root, "sites/blog/src/content/days/2026-12-20.md"), "A day.\n");
    writeFileSync(join(root, "sites/blog/src/content/posts/_template.md"), "New template.\n");
  });
  const result = check(root, ["main", "agent/tags"]);
  assert.equal(result.code, 0, result.out);
});

test("check-branch: new, deleted and renamed files fail", () => {
  const { root, run, branch } = branchRepo();
  branch("agent/new", () => writeFileSync(join(root, "sites/apex/src/content/pages/new.md"), POST));
  branch("agent/delete", () => rmSync(join(root, "sites/apex/src/content/pages/about.md")));
  branch("agent/rename", () => run("mv", "sites/apex/src/content/pages/page.md", "sites/apex/src/content/pages/moved.md"));
  branch("agent/case", () => {
    mkdirSync(join(root, "sites/blog/src/content/Posts"), { recursive: true });
    writeFileSync(join(root, "sites/blog/src/content/Posts/sneaky.md"), POST);
  });
  for (const name of ["agent/new", "agent/delete", "agent/rename", "agent/case"]) assert.equal(check(root, ["main", name]).code, 1, name);
});

test("check-branch: only the autopublish branch is exempt", () => {
  const { root, branch } = branchRepo();
  for (const name of ["autopublish"]) {
    branch(name, () => writeFileSync(postIn(root), POST.replace("his words", `words of ${name}`)));
    const byArgument = check(root, ["main", name, name]);
    assert.equal(byArgument.code, 0, byArgument.out);
    const byEnvironment = check(root, ["main", name], { GITHUB_HEAD_REF: name });
    assert.equal(byEnvironment.code, 0, byEnvironment.out);
    assert.equal(check(root, ["main", name]).code, 1, `${name}: no name given, no exemption`);
    const emptyArgument = check(root, ["main", name, ""], { GITHUB_HEAD_REF: name });
    assert.equal(emptyArgument.code, 1, `${name}: an empty argument (a fork's branch) overrides GITHUB_HEAD_REF`);
  }
});

test("check-branch: the old migration branch name is not exempt", () => {
  const { root, branch } = branchRepo();
  const name = "authorship/migration";
  branch(name, () => writeFileSync(postIn(root), POST.replace("his words", "words of the migration")));
  assert.equal(check(root, ["main", name, name]).code, 1);
  assert.equal(check(root, ["main", name], { GITHUB_HEAD_REF: name }).code, 1);
});

test("check-branch: usage and unknown refs fail", () => {
  const { root } = branchRepo();
  assert.equal(check(root, []).code, 2);
  assert.notEqual(check(root, ["main", "no-such-branch"]).code, 0);
});

// --- Wiring ------------------------------------------------------------------

test("the repo's Claude Code settings run the hook, failing open only when it is missing", () => {
  const settings = JSON.parse(readFileSync(new URL("../.claude/settings.json", import.meta.url), "utf8"));
  const entries = settings.hooks.PreToolUse;
  const entry = entries.find((e) => e.matcher === "Edit|MultiEdit|Write");
  assert.ok(entry, "a PreToolUse entry for Edit|MultiEdit|Write");
  const command = entry.hooks[0].command;
  assert.match(command, /tools\/authorship\/hook\.mjs/);
  assert.ok(!/\|\|\s*true/.test(command), "never swallows a refusal");
  assert.ok(!/;\s*true\s*$/.test(command));

  // Run the command as Claude Code would: a refusal comes through as exit 2.
  const root = siteRepo();
  const repo = fileURLToPath(new URL("..", import.meta.url));
  const input = JSON.stringify({ tool_name: "Write", tool_input: { file_path: postIn(root), content: "x\n" } });
  const run = (projectDir) => spawnSync("/bin/sh", ["-c", command], { input, encoding: "utf8", env: { ...process.env, CLAUDE_PROJECT_DIR: projectDir } }).status;
  assert.equal(run(repo), 2);
  assert.equal(run(mkdtempSync(join(tmpdir(), "no-guard-"))), 0, "no guard in the project: fail open");
});

test("the Authorship check runs from the base branch's workflow and never runs PR code", () => {
  const workflow = readFileSync(new URL("../.github/workflows/authorship.yaml", import.meta.url), "utf8");
  assert.match(workflow, /^on:\n  pull_request_target:\n    types: \[opened, synchronize, reopened\]\n/m);
  assert.ok(!/^\s+pull_request:/m.test(workflow), "not pull_request, which runs the PR's copy of the workflow");
  assert.match(workflow, /^permissions:\n  contents: read\n/m);
  assert.ok(!/secrets\./.test(workflow), "no secrets");
  assert.match(workflow, /name: "Authorship"/);
  // Checks out the base, fetches the head as objects only, runs the base's guard.
  assert.match(workflow, /ref: \$\{\{ github\.event\.pull_request\.base\.sha \}\}/);
  assert.match(workflow, /persist-credentials: false/);
  assert.equal((workflow.match(/actions\/checkout@/g) ?? []).length, 1, "one checkout, of the base");
  assert.match(workflow, /git fetch --no-tags origin "\$HEAD"\n/);
  assert.ok(!/git (checkout|switch|worktree|reset)/.test(workflow), "nothing of the PR is checked out");
  assert.match(workflow, /node tools\/authorship\/check-branch\.mjs "\$BASE" "\$HEAD" "\$branch"/);
  // Event values reach the shell only through env.
  const run = workflow.slice(workflow.indexOf("run: |"));
  assert.ok(!run.includes("${{"), "no expression inside the script");
  assert.match(workflow, /HEAD_REF: \$\{\{ github\.event\.pull_request\.head\.ref \}\}/);
  // Only a branch of this repository can claim an exempt name.
  assert.match(workflow, /head\.repo\.full_name == github\.repository/);
  assert.match(run, /if \[ "\$HEAD_REPO" = "\$GITHUB_REPOSITORY" \]; then branch="\$HEAD_REF"; fi/);
});

test("ci.yaml has no Authorship job: a pull request could edit it", () => {
  const ci = readFileSync(new URL("../.github/workflows/ci.yaml", import.meta.url), "utf8");
  assert.ok(!ci.includes("Authorship"));
  assert.ok(!ci.includes("tools/authorship"));
});

test("guard does not cover the timeline data", () => {
  const root = siteRepo();
  assert.equal(guardedPath(root, join(root, "content/timeline/entries.json")), false);
  assert.equal(guardedPath(root, join(root, "content/timeline/views/x.json")), false);
});

test("guard covers his timeline words", () => {
  const root = siteRepo();
  assert.equal(guardedPath(root, join(root, "sites/apex/src/content/pages/timeline/x.md")), true);
});

test("an agent cannot create his timeline words", () => {
  assert.equal(allowedChange(null, "text"), false);
});

// --- Data fields in front matter -----------------------------------------------

const ABOUT = "sites/apex/src/content/pages/about.md";
const RESUME_URL = `"https://resume.bottomuplabs.ai/resume-2025.pdf"`;
const ABOUT_TEXT = `---
description: "His own description."
resume: ${RESUME_URL}
---

His words.
`;

test("About's resume link may change", () => {
  for (const name of ["resume-2026", "resume-2026-01", "resume-2026-12", "resume"]) {
    assert.ok(allowedChange(ABOUT_TEXT, ABOUT_TEXT.replace("resume-2025", name), ABOUT), name);
  }
});

test("the resume link's date is a year, or a year and a real month", () => {
  for (const name of ["resume-2026-12-22", "resume-2026-00", "resume-2026-13", "resume-2026-99", "resume-9999-99-99"]) {
    assert.ok(!allowedChange(ABOUT_TEXT, ABOUT_TEXT.replace("resume-2025", name), ABOUT), name);
  }
});

test("his front matter text and prose stay his, beside the resume link", () => {
  for (const words of ["His own description.", "His words."]) {
    assert.ok(!allowedChange(ABOUT_TEXT, ABOUT_TEXT.replace(words, "An agent's.").replace("2025", "2026"), ABOUT), words);
  }
});

test("the resume link takes only its own shape, and can't be added, dropped or doubled", () => {
  for (const value of [
    `"agent words"`,
    `"https://example.com/resume.pdf"`,
    `"https://resume.bottomuplabs.ai/I-was-fired.pdf"`,
    `"https://resume.bottomuplabs.ai/a)**agent**.pdf"`,
    `>\n  agent words`,
    `${RESUME_URL}\n  agent words`,
    `${RESUME_URL} # agent words`,
    "\0",
  ]) {
    assert.ok(!allowedChange(ABOUT_TEXT, ABOUT_TEXT.replace(RESUME_URL, value), ABOUT), value);
  }
  const line = `resume: ${RESUME_URL}\n`;
  assert.ok(!allowedChange(ABOUT_TEXT, ABOUT_TEXT.replace(line, ""), ABOUT), "dropped");
  assert.ok(!allowedChange(ABOUT_TEXT, ABOUT_TEXT.replace(line, line + line), ABOUT), "twice");
});

test("only About's front matter has the resume link", () => {
  const changed = ABOUT_TEXT.replace("2025", "2026");
  assert.ok(!allowedChange(ABOUT_TEXT, changed), "no path");
  assert.ok(!allowedChange(ABOUT_TEXT, changed, "sites/apex/src/content/pages/home.md"), "another file");
  const body = `${ABOUT_TEXT}resume: ${RESUME_URL}\n`;
  assert.ok(!allowedChange(body, `${ABOUT_TEXT}resume: ${RESUME_URL.replace("2025", "2026")}\n`, ABOUT), "in the body");
});

test("a resume line inside a longer value of his is not the resume link", () => {
  const quoted = `---\ndescription: 'He wrote\nresume: ${RESUME_URL}\nand more'\n---\n`;
  assert.ok(!allowedChange(quoted, quoted.replace("2025", "2026"), ABOUT));
});

test("the hook and check-branch let a data field change through", () => {
  const { root, run, branch } = branchRepo();
  writeFileSync(join(root, ABOUT), ABOUT_TEXT);
  run("commit", "-q", "-am", "about");
  const edit = (old_string, new_string) => hook({ tool_name: "Edit", tool_input: { file_path: join(root, ABOUT), old_string, new_string } }).code;
  assert.equal(edit("2025", "2026"), 0);
  assert.equal(edit("His own", "An agent's"), 2);
  branch("agent/resume", () => writeFileSync(join(root, ABOUT), ABOUT_TEXT.replace("2025", "2026")));
  const result = check(root, ["main", "agent/resume"]);
  assert.equal(result.code, 0, result.out);
});

// --- His daily lines: no agent change at all ----------------------------------

const lineIn = (root) => join(root, "sites/apex/src/content/pages/lines/2026-12-21.md");

test("his daily lines are untouched; his other pages are not", () => {
  const root = siteRepo();
  assert.ok(untouchedPath(root, lineIn(root)));
  assert.ok(untouchedPath(root, "sites/apex/src/content/pages/lines/2026-12-22.md"), "a line not yet written");
  assert.ok(!untouchedPath(root, join(root, "sites/apex/src/content/pages/about.md")));
  assert.ok(!untouchedPath(root, postIn(root)));
});

test("no file in his lines folder passes for a template", () => {
  const root = siteRepo();
  const underscored = "sites/apex/src/content/pages/lines/_note.md";
  assert.ok(untouchedPath(root, underscored));
  assert.ok(guardedPath(root, underscored));
  assert.equal(hook({ tool_name: "Write", tool_input: { file_path: join(root, underscored), content: "x\n" } }).code, 2);
});

test("hook: a line takes no agent change, not even a tag", () => {
  const root = siteRepo();
  const tag = hook({ tool_name: "Write", tool_input: { file_path: lineIn(root), content: `his line\n\n<!-- quote:${UUID} -->\n` } });
  assert.equal(tag.code, 2);
  assert.match(tag.stderr, /daily line/);
  assert.equal(hook({ tool_name: "Edit", tool_input: { file_path: lineIn(root), old_string: "his line", new_string: `<!-- quote:${UUID} -->\n\nhis line` } }).code, 2);
  assert.equal(hook({ tool_name: "Write", tool_input: { file_path: lineIn(root), content: "his line\n" } }).code, 2, "even the same text");
});

test("check-branch: a branch that tags a line fails", () => {
  const { root, branch } = branchRepo();
  branch("agent/line", () => writeFileSync(lineIn(root), `his line\n\n<!-- quote:${UUID} -->\n`));
  const result = check(root, ["main", "agent/line"]);
  assert.equal(result.code, 1);
  assert.match(result.out, /lines\/2026-12-21\.md: his daily line/);
});

test("the wiki's folder is not his: nothing in it is guarded (the agents' pages are signed by their writer)", () => {
  const root = mkdtempSync(join(tmpdir(), "guard-wiki-"));
  assert.ok(!GUARDED.some((f) => f.startsWith("sites/wiki")));
  assert.ok(!guardedPath(root, join(root, "sites/wiki/src/content/pages/the-agents.md")));
  rmSync(root, { recursive: true });
});
