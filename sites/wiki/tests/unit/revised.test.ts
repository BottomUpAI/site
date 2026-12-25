import { execFileSync } from "node:child_process";
import { mkdtempSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { gitRevisionList, gitRevisions, historyUrl, isCheckout, isShallow } from "../../src/lib/revised.ts";

/** A scratch repository; commits are made at a stated time, with a stated offset. */
function repo() {
  const root = mkdtempSync(join(tmpdir(), "revised-"));
  const git = (args: string[], when?: string, input = "", authored?: string) =>
    execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], {
      cwd: root,
      encoding: "utf8",
      input,
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, ...(when === undefined ? {} : { GIT_AUTHOR_DATE: authored ?? when, GIT_COMMITTER_DATE: when }) },
    });
  git(["init", "-q", "-b", "main"]);
  const commit = (files: Record<string, string>, when: string, message = "change", authored?: string) => {
    for (const [name, content] of Object.entries(files)) writeFileSync(join(root, name), content);
    git(["add", "-A"]);
    // The message on standard input: one too long to be an argument must still work.
    git(["commit", "-q", "-F", "-"], when, message, authored);
  };
  return { root, git, commit };
}

describe("gitRevisions", () => {
  test("the date of the last commit that changed the file", () => {
    const { root, commit } = repo();
    commit({ "a.md": "1", "b.md": "1" }, "2026-01-02T12:00:00+00:00");
    commit({ "a.md": "2" }, "2026-02-03T12:00:00+00:00");
    const revised = gitRevisions(root);
    expect(revised("a.md")).toBe("2026-02-03");
    expect(revised("b.md")).toBe("2026-01-02");
  });

  test("a commit whose subject line is marked [no-revision] does not move it", () => {
    const { root, commit } = repo();
    commit({ "a.md": "1" }, "2026-02-03T12:00:00+00:00");
    commit({ "a.md": "2" }, "2026-03-04T12:00:00+00:00", "Reformat everything [no-revision]");
    commit({ "a.md": "3" }, "2026-03-05T12:00:00+00:00", "[no-revision] Reformat again\n\nNothing was reworded.");
    expect(gitRevisions(root)("a.md")).toBe("2026-02-03");
  });

  test("the marker counts only in the subject: a squashed pull request lists every commit's message in its body", () => {
    const { root, commit } = repo();
    commit({ "a.md": "1" }, "2026-02-03T12:00:00+00:00");
    commit({ "a.md": "2" }, "2026-03-04T12:00:00+00:00", "Revise a (#12)\n\n* Reformat every page [no-revision]\n\n* Revise a");
    expect(gitRevisions(root)("a.md")).toBe("2026-03-04");
  });

  test("a long history is read whole", () => {
    const { root, commit } = repo();
    commit({ "a.md": "0" }, "2026-02-03T12:00:00+00:00");
    for (let n = 1; n <= 3; n++) commit({ "a.md": String(n) }, `2026-03-0${n}T12:00:00+00:00`, `Reformat [no-revision]\n\n${"x".repeat(600_000)}`);
    expect(gitRevisions(root)("a.md")).toBe("2026-02-03");
  });

  test("the date is when the change was committed here, not when it was first written", () => {
    // A rebased or amended commit keeps the date it was first written.
    const { root, commit } = repo();
    commit({ "a.md": "1" }, "2026-02-03T12:00:00+00:00");
    commit({ "a.md": "2" }, "2026-03-04T12:00:00+00:00", "change", "2026-02-20T12:00:00+00:00");
    expect(gitRevisions(root)("a.md")).toBe("2026-03-04");
  });

  test("a branch merged with a merge commit revises the page on the day of the merge", () => {
    const { root, git, commit } = repo();
    commit({ "a.md": "1", "b.md": "1" }, "2026-02-03T12:00:00+00:00");
    git(["checkout", "-q", "-b", "work"]);
    commit({ "a.md": "2" }, "2026-02-10T12:00:00+00:00");
    git(["checkout", "-q", "main"]);
    commit({ "b.md": "2" }, "2026-02-11T12:00:00+00:00");
    git(["merge", "-q", "--no-ff", "-m", "Merge pull request #7 from x/work", "-m", "Revise a", "work"], "2026-03-04T12:00:00+00:00");
    const revised = gitRevisions(root);
    expect(revised("a.md")).toBe("2026-03-04");
    expect(revised("b.md")).toBe("2026-02-11");
  });

  test("a merge commit's subject is GitHub's, so its marker is the pull request's title, in its body", () => {
    const { root, git, commit } = repo();
    commit({ "a.md": "1", "b.md": "1" }, "2026-02-03T12:00:00+00:00");
    git(["checkout", "-q", "-b", "work"]);
    commit({ "a.md": "2" }, "2026-02-10T12:00:00+00:00");
    git(["checkout", "-q", "main"]);
    commit({ "b.md": "2" }, "2026-02-11T12:00:00+00:00");
    git(["merge", "-q", "--no-ff", "-m", "Merge pull request #7 from x/work", "-m", "Reformat every page [no-revision]", "work"], "2026-03-04T12:00:00+00:00");
    expect(gitRevisions(root)("a.md")).toBe("2026-02-03");
  });

  test("a page renamed on a merged branch keeps its history", () => {
    const { root, git, commit } = repo();
    const body = "a page long enough for git to see the rename as a rename\n".repeat(5);
    commit({ "old.md": body, "b.md": "1" }, "2026-02-03T12:00:00+00:00");
    git(["checkout", "-q", "-b", "work"]);
    renameSync(join(root, "old.md"), join(root, "new.md"));
    git(["add", "-A"]);
    git(["commit", "-q", "-m", "rename"], "2026-02-10T12:00:00+00:00");
    git(["checkout", "-q", "main"]);
    commit({ "b.md": "2" }, "2026-02-11T12:00:00+00:00");
    git(["merge", "-q", "--no-ff", "-m", "Merge pull request #8 from x/work", "-m", "Rename old [no-revision]", "work"], "2026-03-04T12:00:00+00:00");
    expect(gitRevisions(root)("new.md")).toBe("2026-02-03");
  });

  test("a commit that touches only other files does not move it", () => {
    const { root, commit } = repo();
    commit({ "a.md": "1" }, "2026-02-03T12:00:00+00:00");
    commit({ "b.md": "1" }, "2026-03-04T12:00:00+00:00");
    expect(gitRevisions(root)("a.md")).toBe("2026-02-03");
  });

  test("the date is the one where it was written, whatever zone builds", () => {
    const { root, commit } = repo();
    commit({ "late.md": "1" }, "2026-02-03T23:30:00-08:00");
    commit({ "early.md": "1" }, "2026-02-03T00:30:00+13:00");
    const revised = gitRevisions(root);
    expect(revised("late.md")).toBe("2026-02-03");
    expect(revised("early.md")).toBe("2026-02-03");
  });

  test("a file never committed, or only ever in [no-revision] commits, has none", () => {
    const { root, commit } = repo();
    commit({ "a.md": "1" }, "2026-02-03T12:00:00+00:00");
    // (Different text from a.md: git would take an identical new file for a copy of it.)
    commit({ "mech.md": "something else entirely\n" }, "2026-02-04T12:00:00+00:00", "import [no-revision]");
    writeFileSync(join(root, "new.md"), "1");
    const revised = gitRevisions(root);
    expect(revised("new.md")).toBeUndefined();
    expect(revised("mech.md")).toBeUndefined();
    expect(revised("not-there.md")).toBeUndefined();
  });

  test("a renamed file keeps its history; the rename itself counts unless marked", () => {
    const { root, git, commit } = repo();
    const body = "a page long enough for git to see the rename as a rename\n".repeat(5);
    commit({ "old.md": body }, "2026-02-03T12:00:00+00:00");
    renameSync(join(root, "old.md"), join(root, "new.md"));
    git(["add", "-A"]);
    git(["commit", "-q", "-m", "rename [no-revision]"], "2026-03-04T12:00:00+00:00");
    expect(gitRevisions(root)("new.md")).toBe("2026-02-03");
    renameSync(join(root, "new.md"), join(root, "newer.md"));
    git(["add", "-A"]);
    git(["commit", "-q", "-m", "rename"], "2026-04-05T12:00:00+00:00");
    expect(gitRevisions(root)("newer.md")).toBe("2026-04-05");
  });

  test("outside a repository nothing is known", () => {
    const root = mkdtempSync(join(tmpdir(), "not-a-repo-"));
    writeFileSync(join(root, "a.md"), "1");
    expect(gitRevisions(root)("a.md")).toBeUndefined();
    expect(isShallow(root)).toBe(false);
    expect(isCheckout(root)).toBe(false);
    expect(isCheckout(repo().root)).toBe(true);
  });
});

describe("isShallow", () => {
  test("true in a clone without its history, false in a full one", () => {
    const { root, commit } = repo();
    commit({ "a.md": "1" }, "2026-01-02T12:00:00+00:00");
    commit({ "a.md": "2" }, "2026-02-03T12:00:00+00:00");
    expect(isShallow(root)).toBe(false);
    const shallow = mkdtempSync(join(tmpdir(), "shallow-"));
    execFileSync("git", ["clone", "-q", "--depth", "1", `file://${root}`, shallow], { stdio: "ignore" });
    expect(isShallow(shallow)).toBe(true);
  });
});

test("historyUrl is the file's commits on GitHub", () => {
  expect(historyUrl("anki.md")).toBe("https://github.com/BottomUpAI/site/commits/main/sites/wiki/src/content/pages/anki.md");
});

describe("gitRevisionList", () => {
  test("every revising date, newest first, the marked ones left out; the first is gitRevisions'", () => {
    const { root, commit } = repo();
    commit({ "a.md": "1" }, "2026-01-02T12:00:00+00:00");
    commit({ "a.md": "2" }, "2026-02-03T12:00:00+00:00");
    commit({ "a.md": "3" }, "2026-02-04T12:00:00+00:00", "Reformat [no-revision]");
    commit({ "a.md": "4" }, "2026-02-03T18:00:00+00:00");
    expect(gitRevisionList(root)("a.md")).toEqual(["2026-02-03", "2026-02-03", "2026-01-02"]);
    expect(gitRevisions(root)("a.md")).toBe("2026-02-03");
  });
});
