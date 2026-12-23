import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, expect, test } from "vitest";

// Each case runs tools/autopublish/autopublish.sh in a scratch clone with a
// local bare "origin" and a stand-in `gh` that records what it was asked.
const SCRIPT = fileURLToPath(new URL("../../../tools/autopublish/autopublish.sh", import.meta.url));
const POSTS = "sites/blog/src/content/posts";
const PAGES = "sites/wiki/src/content/pages";
const DAYS = "sites/blog/src/content/days";
const LEARNING = "sites/apex/src/data/learning";
const APEX = "sites/apex/src/content/pages";
const STORE = "content/store";

const GH = `#!/usr/bin/env bash
echo "$*" >>"$GH_STUB/calls"
case "$1 $2" in
  "pr list") cat "$GH_STUB/open" 2>/dev/null || true ;;
  "pr create") echo 7 >"$GH_STUB/open"; echo "https://github.com/o/r/pull/7" ;;
  "pr merge") ;;
  "pr view") cat "$GH_STUB/mergeable" 2>/dev/null || echo MERGEABLE ;;
  "pr checks") cat "$GH_STUB/failing" 2>/dev/null || true ;;
esac
`;

let root: string;
let work: string;
let stub: string;

const git = (cwd: string, ...args: string[]) => {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (result.status !== 0) throw new Error(`git ${args.join(" ")}: ${result.stderr}`);
  return result.stdout.trim();
};
const write = (path: string, content: string) => {
  mkdirSync(dirname(join(work, path)), { recursive: true });
  writeFileSync(join(work, path), content);
};
const post = (body = "Words.", frontMatter = "") => `---\ntitle: "T"\n${frontMatter}---\n\n${body}\n`;
const run = (extra: Record<string, string> = {}, ...args: string[]) => {
  const result = spawnSync("bash", [SCRIPT, ...args], {
    cwd: work,
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${join(root, "bin")}:${process.env["PATH"]}`,
      GH_STUB: stub,
      AUTOPUBLISH_LOG: join(root, "log"),
      AUTOPUBLISH_NO_NOTIFY: "1",
      AUTOPUBLISH_QUIET_SECONDS: "0",
      ...extra,
    },
  });
  return { status: result.status, out: (result.stdout + result.stderr).trim() };
};
const calls = () => (existsSync(join(stub, "calls")) ? readFileSync(join(stub, "calls"), "utf8") : "");
const log = () => (existsSync(join(root, "log")) ? readFileSync(join(root, "log"), "utf8") : "");
const origin = (ref: string) => git(join(root, "origin.git"), "rev-parse", ref);
const head = () => git(work, "rev-parse", "HEAD");
/** What GitHub does when the pull request merges: a merge commit on main. */
const mergeOnOrigin = () => {
  const other = join(root, "other");
  git(root, "clone", "-q", join(root, "origin.git"), other);
  git(other, "-c", "user.email=g@example.com", "-c", "user.name=G", "merge", "-q", "--no-ff", "-m", "Merge pull request #7", "origin/autopublish");
  git(other, "push", "-q", "origin", "main", ":autopublish");
  rmSync(other, { recursive: true });
  rmSync(join(stub, "open"), { force: true });
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "autopublish-"));
  work = join(root, "work");
  stub = join(root, "gh");
  mkdirSync(stub);
  mkdirSync(join(root, "bin"));
  writeFileSync(join(root, "bin", "gh"), GH);
  chmodSync(join(root, "bin", "gh"), 0o755);
  git(root, "init", "-q", "--bare", "-b", "main", "origin.git");
  git(root, "clone", "-q", "origin.git", "work");
  git(work, "config", "user.email", "t@example.com");
  git(work, "config", "user.name", "T");
  git(work, "checkout", "-q", "-B", "main");
  write(`${POSTS}/_template.md`, post("[[WRITE: the post]]", "draft: true\n"));
  write(`${PAGES}/_template.md`, post("[[WRITE: the page]]", "draft: true\n"));
  write(`${POSTS}/2026-01-01-old.md`, post());
  write("README.md", "readme\n");
  git(work, "add", "-A");
  git(work, "commit", "-q", "-m", "init");
  git(work, "push", "-q", "-u", "origin", "main");
});

test("nothing changed: clean, and GitHub is not asked anything", () => {
  expect(run()).toEqual({ status: 0, out: "skip: clean" });
  expect(calls()).toBe("");
});

test("not on main, or in the middle of a merge: does nothing", () => {
  write(`${POSTS}/2026-01-02-new.md`, post());
  writeFileSync(join(work, ".git", "MERGE_HEAD"), "");
  expect(run().out).toBe("skip: a merge is in progress");
  rmSync(join(work, ".git", "MERGE_HEAD"));
  git(work, "checkout", "-q", "-b", "feature");
  expect(run().out).toBe("skip: on feature, not main");
  expect(git(work, "status", "--porcelain")).toContain("2026-01-02-new.md");
});

test("a new post and a changed page are committed, pushed to the autopublish branch, and a self-merging pull request is opened", () => {
  const before = head();
  write(`${POSTS}/2026-01-02-new.md`, post());
  write(`${PAGES}/maths.md`, post());
  write(`${POSTS}/2026-01-02-new.json`, "{}");
  const result = run();
  expect(result.status).toBe(0);
  expect(result.out).toMatch(/^pushed: [0-9a-f]{7} \(pull request #7\)$/);
  expect(git(work, "log", "-1", "--format=%s")).toBe("Publish: blog/2026-01-02-new, wiki/maths");
  expect(git(work, "show", "--name-only", "--format=", "HEAD").split("\n").sort()).toEqual([
    `${POSTS}/2026-01-02-new.json`,
    `${POSTS}/2026-01-02-new.md`,
    `${PAGES}/maths.md`,
  ]);
  expect(origin("autopublish")).toBe(head());
  expect(origin("main")).toBe(before);
  expect(calls()).toContain("pr create --head autopublish --base main --title Publish: blog/2026-01-02-new, wiki/maths --body");
  expect(calls()).toContain("pr merge 7 --auto --merge");
  expect(log()).toContain("pushed:");
});

test("day records copied into the days folder are committed with the rest, under one name however many there are", () => {
  write(`${DAYS}/2026-01-01.json`, "{}");
  write(`${DAYS}/2026-01-02.json`, "{}");
  write(`${DAYS}/index.json`, "{}");
  write(`${POSTS}/2026-01-02-new.md`, post());
  expect(run().out).toMatch(/^pushed: /);
  expect(git(work, "log", "-1", "--format=%s")).toBe("Publish: blog/2026-01-02-new, blog/days");
  expect(git(work, "show", "--name-only", "--format=", "HEAD").split("\n").sort()).toEqual([`${DAYS}/2026-01-01.json`, `${DAYS}/2026-01-02.json`, `${DAYS}/index.json`, `${POSTS}/2026-01-02-new.md`].sort());
  // A record removed here is removed there, and the commit is still one this script may send.
  mergeOnOrigin();
  run();
  rmSync(join(work, DAYS, "2026-01-02.json"));
  expect(run().out).toMatch(/^pushed: /);
  expect(git(work, "log", "-1", "--format=%s")).toBe("Publish: blog/days");
});

test("only posts and pages are committed: other changes in the checkout stay as they are", () => {
  write(`${POSTS}/2026-01-02-new.md`, post());
  write("README.md", "changed\n");
  write("notes.txt", "mine\n");
  write(`${POSTS}/picture.png`, "not text");
  git(work, "add", "README.md");
  expect(run().out).toMatch(/^pushed: /);
  expect(git(work, "show", "--name-only", "--format=", "HEAD")).toBe(`${POSTS}/2026-01-02-new.md`);
  expect(git(work, "status", "--porcelain").split("\n").sort()).toEqual(["?? notes.txt", `?? ${POSTS}/picture.png`, "M  README.md"].sort());
});

test("the apex site's home and about pages are committed like posts, and a placeholder holds one back", () => {
  write(`${APEX}/home.md`, post("[[WRITE: home]]"));
  write(`${APEX}/about.md`, post("Finished words."));
  expect(run().out).toMatch(/^pushed: /);
  expect(git(work, "show", "--name-only", "--format=", "HEAD")).toBe(`${APEX}/about.md`);
  expect(git(work, "log", "-1", "--format=%s")).toBe("Publish: apex/about");
  expect(git(work, "status", "--porcelain")).toBe(`?? ${APEX}/home.md`);
  expect(log()).toContain("apex/home still has a [[WRITE: …]] placeholder");
});

test("entries in the agent store are committed like posts", () => {
  write(`${STORE}/c/1/c1000000-1111-4222-8333-444455556666.md`, "---\nid: c1000000-1111-4222-8333-444455556666\nby: Claude\n---\nWords.\n");
  expect(run().out).toMatch(/^pushed: /);
  expect(git(work, "show", "--name-only", "--format=", "HEAD")).toBe(`${STORE}/c/1/c1000000-1111-4222-8333-444455556666.md`);
});

test("of the learning window, only the feed is committed: never its words, nor anything else in the feed's folder", () => {
  write(`${LEARNING}/feed.json`, '{"version":2}\n');
  write(`${LEARNING}/other.json`, "{}\n");
  write(`${LEARNING}/README.md`, "changed\n");
  write("sites/apex/src/content/learning/window.md", post("[[WRITE: words]]", "hide: true\n"));
  expect(run().out).toMatch(/^pushed: /);
  expect(git(work, "log", "-1", "--format=%s")).toBe("Publish: apex/learning");
  expect(git(work, "show", "--name-only", "--format=", "HEAD")).toBe(`${LEARNING}/feed.json`);
  // A later feed is one more commit of that one file.
  mergeOnOrigin();
  run();
  write(`${LEARNING}/feed.json`, '{"version":2,"later":true}\n');
  expect(run().out).toMatch(/^pushed: /);
  expect(git(work, "show", "--name-only", "--format=", "HEAD")).toBe(`${LEARNING}/feed.json`);
});

test("a learning feed with a [[WRITE: …]] marker in it, in any case or spacing, is held back like any file", () => {
  for (const marker of ["[[WRITE: x]]", "[[write: x]]", "[[ Write : x]]"]) {
    write(`${LEARNING}/feed.json`, `{"front":"${marker}"}\n`);
    expect(run()).toEqual({ status: 0, out: `skip: held back: ${LEARNING}/feed.json` });
  }
});

test("a commit on main here that changes anything else of the apex is never sent, even beside the feed", () => {
  write(`${LEARNING}/feed.json`, "{}\n");
  write(`${LEARNING}/README.md`, "mine\n");
  git(work, "add", "-A");
  git(work, "commit", "-q", "-m", "By hand");
  const result = run();
  expect(result).toEqual({ status: 1, out: `blocked: main in this checkout has a commit that changes ${LEARNING}/README.md, which is not a post, a page, a day record or the learning feed` });
  expect(calls()).toBe("");
});

test("a fresh copy of the post template stays on this machine until its date is set; then it is committed, as a draft", () => {
  write(`${POSTS}/2026-01-02-new.md`, post("[[WRITE: the post]]", "date: YYYY-MM-DD\ndraft: true   # delete this line to publish\n"));
  expect(run()).toEqual({ status: 0, out: "skip: clean" });
  expect(git(work, "status", "--porcelain")).toBe(`?? ${POSTS}/2026-01-02-new.md`);
  write(`${POSTS}/2026-01-02-new.md`, post("[[WRITE: the post]]", "date: 2026-01-02\ndraft: true\n"));
  expect(run().out).toMatch(/^pushed: /);
  expect(git(work, "show", "--name-only", "--format=", "HEAD")).toBe(`${POSTS}/2026-01-02-new.md`);
});

test("a wiki draft is committed, placeholders and all, so that pages can link to it", () => {
  write(`${PAGES}/later.md`, post("[[WRITE: the page]] and [[Nowhere Yet]]", "draft: true   # delete this line to publish\n"));
  expect(run().out).toMatch(/^pushed: /);
  expect(git(work, "show", "--name-only", "--format=", "HEAD")).toBe(`${PAGES}/later.md`);
});

test("a post that links to nothing is held back too; a page to link to lets it go", () => {
  write(`${POSTS}/2026-01-02-new.md`, post("See [[Maths]]."));
  expect(run()).toEqual({ status: 0, out: `skip: held back: ${POSTS}/2026-01-02-new.md` });
  expect(log()).toContain("Not published yet: 2026-01-02-new.md: [[Maths]] links to no page or post. Create it first; a draft will do");
  write(`${PAGES}/maths.md`, post("Not yet.", "draft: true\n"));
  expect(run().out).toMatch(/^pushed: /);
});

test("a page that links to no page is held back and says which link; a draft to link to lets it go", () => {
  write(`${PAGES}/maths.md`, post("See [[T]] and [[Later On]]."));
  expect(run()).toEqual({ status: 0, out: `skip: held back: ${PAGES}/maths.md` });
  expect(log()).toContain("Not published yet: maths.md: [[Later On]] links to no page or post. Create it first; a draft will do");
  write(`${PAGES}/later-on.md`, post("Not yet.", "draft: true\n"));
  expect(run().out).toMatch(/^pushed: /);
  expect(git(work, "show", "--name-only", "--format=", "HEAD").split("\n").sort()).toEqual([`${PAGES}/later-on.md`, `${PAGES}/maths.md`]);
});

test("`draft: true` in the body, not the front matter, is not a draft", () => {
  write(`${PAGES}/maths.md`, post("draft: true"));
  expect(run().out).toMatch(/^pushed: /);
});

test("a published post marked draft is committed, which unpublishes it; so is a deleted one", () => {
  write(`${POSTS}/2026-01-01-old.md`, post("Words.", "draft: true\n"));
  expect(run().out).toMatch(/^pushed: /);
  rmSync(join(work, `${POSTS}/2026-01-01-old.md`));
  expect(run().out).toMatch(/^pushed: /);
  expect(git(work, "ls-files", POSTS)).toBe(`${POSTS}/_template.md`);
});

test("a file with a placeholder is held back, said once, and does not hold up the others", () => {
  write(`${POSTS}/2026-01-02-new.md`, post("[[WRITE: the post]]"));
  expect(run()).toEqual({ status: 0, out: `skip: held back: ${POSTS}/2026-01-02-new.md` });
  expect(run().status).toBe(0);
  expect(log().match(/blog\/2026-01-02-new still has a \[\[WRITE: …\]\] placeholder/g)).toHaveLength(1);
  write(`${PAGES}/maths.md`, post());
  expect(run().out).toMatch(/^pushed: /);
  expect(git(work, "show", "--name-only", "--format=", "HEAD")).toBe(`${PAGES}/maths.md`);
});

test("two problems that take turns are each said once while neither is resolved", () => {
  const a = `${POSTS}/2026-01-02-a.md`;
  const b = `${POSTS}/2026-01-03-b.md`;
  const said = (what: string) => log().split("\n").filter((l) => l.includes(what)).length;
  write(a, post("[[WRITE: a]]"));
  run();
  rmSync(join(work, a));
  write(b, post("[[WRITE: b]]"));
  run();
  rmSync(join(work, b));
  write(a, post("[[WRITE: a]]"));
  run();
  expect(said("blog/2026-01-02-a still has")).toBe(1);
  expect(said("blog/2026-01-03-b still has")).toBe(1);
});

test("once nothing is held or blocked, the same problem is said again", () => {
  const a = `${POSTS}/2026-01-02-a.md`;
  write(a, post("[[WRITE: a]]"));
  run();
  rmSync(join(work, a));
  expect(run().out).toBe("skip: clean");
  write(a, post("[[WRITE: a]]"));
  run();
  expect(log().match(/blog\/2026-01-02-a still has/g)).toHaveLength(2);
});

test("a problem unresolved for longer than AUTOPUBLISH_PUSH_AFTER is pushed once through AUTOPUBLISH_PUSH", () => {
  const pushed = join(root, "pushed");
  const push = join(root, "push.sh");
  writeFileSync(push, `#!/usr/bin/env bash\nprintf '%s|%s\\n' "$1" "$2" >>"${pushed}"\n`);
  chmodSync(push, 0o755);
  const env = { AUTOPUBLISH_PUSH: push, AUTOPUBLISH_PUSH_AFTER: "0" };
  write(`${POSTS}/2026-01-02-a.md`, post("[[WRITE: a]]"));
  run(env);
  run(env);
  const lines = readFileSync(pushed, "utf8").trim().split("\n");
  expect(lines).toEqual(["Not published for 0 minutes|blog/2026-01-02-a still has a [[WRITE: …]] placeholder"]);
});

test("a message the old one-line record holds is not said again after the upgrade", () => {
  const said = join(work, ".git", "autopublish", "said");
  mkdirSync(dirname(said), { recursive: true });
  writeFileSync(said, "Not published yet: blog/2026-01-02-a still has a [[WRITE: …]] placeholder\n");
  write(`${POSTS}/2026-01-02-a.md`, post("[[WRITE: a]]"));
  run();
  expect(log()).not.toContain("blog/2026-01-02-a still has");
});

test("a publish ends the episode: a file still held back is said again", () => {
  write(`${POSTS}/2026-01-02-a.md`, post("[[WRITE: a]]"));
  write(`${PAGES}/maths.md`, post());
  expect(run().out).toMatch(/^pushed: /);
  mergeOnOrigin();
  expect(run().out).toBe("published: wiki/maths");
  expect(log()).toContain("Published: wiki/maths is merged");
  expect(log().match(/blog\/2026-01-02-a still has/g)).toHaveLength(2);
});

test("a file saved a moment ago is left for the next run", () => {
  write(`${POSTS}/2026-01-02-new.md`, post());
  const result = spawnSync("bash", [SCRIPT], {
    cwd: work,
    encoding: "utf8",
    env: { ...process.env, PATH: `${join(root, "bin")}:${process.env["PATH"]}`, GH_STUB: stub, AUTOPUBLISH_LOG: join(root, "log"), AUTOPUBLISH_NO_NOTIFY: "1" },
  });
  expect(result.stdout.trim()).toBe(`skip: still being edited (${POSTS}/2026-01-02-new.md)`);
  expect(git(work, "status", "--porcelain")).toContain("?? ");
});

test("--dry-run changes nothing", () => {
  const before = head();
  write(`${POSTS}/2026-01-02-new.md`, post());
  expect(run({}, "--dry-run")).toEqual({ status: 0, out: "would commit: Publish: blog/2026-01-02-new" });
  expect(head()).toBe(before);
  expect(calls()).toBe("");
  expect(log()).toBe("");
});

test("while the checks run it waits; when the pull request merges it says so once and this checkout catches up", () => {
  write(`${POSTS}/2026-01-02-new.md`, post());
  run();
  const sent = head();
  expect(run()).toEqual({ status: 0, out: "waiting: pull request #7" });
  mergeOnOrigin();
  expect(run()).toEqual({ status: 0, out: "published: blog/2026-01-02-new" });
  expect(log()).toContain("Published: blog/2026-01-02-new is merged and will be live in a few minutes");
  expect(head()).toBe(origin("main"));
  expect(git(work, "rev-list", "--count", `${sent}..HEAD`)).toBe("1");
  expect(run()).toEqual({ status: 0, out: "skip: clean" });
  expect(log().match(/Published:/g)).toHaveLength(1);
});

test("more writing while a pull request is open goes to the same one", () => {
  write(`${POSTS}/2026-01-02-new.md`, post());
  run();
  write(`${POSTS}/2026-01-02-new.md`, post("Better words."));
  expect(run().out).toMatch(/^pushed: [0-9a-f]{7} \(pull request #7\)$/);
  expect(origin("autopublish")).toBe(head());
  expect(calls().match(/pr create/g)).toHaveLength(1);
});

test("a failed check is reported once, with its name and link, and a fix is sent to the same pull request", () => {
  write(`${POSTS}/2026-01-02-new.md`, post());
  run();
  writeFileSync(join(stub, "failing"), "Static checks: https://github.com/o/r/runs/1\n");
  const result = run();
  expect(result.status).toBe(1);
  expect(result.out).toBe("blocked: a check failed on pull request #7 (Static checks: https://github.com/o/r/runs/1). Fix the file and save it; it will be sent again");
  expect(run().status).toBe(1);
  expect(log().match(/Not published: a check failed/g)).toHaveLength(1);
  write(`${POSTS}/2026-01-02-new.md`, post("Fixed."));
  expect(run().out).toMatch(/^pushed: /);
});

test("a conflict with main is reported", () => {
  write(`${POSTS}/2026-01-02-new.md`, post());
  run();
  writeFileSync(join(stub, "mergeable"), "CONFLICTING\n");
  expect(run()).toEqual({ status: 1, out: "blocked: pull request #7 conflicts with main" });
});

test("a commit on main here that is not a post, a page, a day record or the learning feed is never sent", () => {
  write("README.md", "changed\n");
  git(work, "commit", "-q", "-am", "Something else");
  write(`${POSTS}/2026-01-02-new.md`, post());
  const result = run();
  expect(result).toEqual({ status: 1, out: "blocked: main in this checkout has a commit that changes README.md, which is not a post, a page, a day record or the learning feed" });
  expect(spawnSync("git", ["rev-parse", "autopublish"], { cwd: join(root, "origin.git") }).status).not.toBe(0);
  expect(calls()).toBe("");
});

test("GitHub out of reach: the commit is made and kept, and sent on a later run", () => {
  write(`${POSTS}/2026-01-02-new.md`, post());
  git(work, "remote", "set-url", "origin", join(root, "nowhere.git"));
  expect(run()).toEqual({ status: 0, out: "skip: could not reach GitHub; anything committed is kept here and sent next time" });
  expect(git(work, "log", "-1", "--format=%s")).toBe("Publish: blog/2026-01-02-new");
  git(work, "remote", "set-url", "origin", join(root, "origin.git"));
  expect(run().out).toMatch(/^pushed: /);
});

test("main moving on GitHub for other reasons reaches this checkout, even with unpublished drafts in it", () => {
  const other = join(root, "other");
  git(root, "clone", "-q", join(root, "origin.git"), other);
  writeFileSync(join(other, "README.md"), "newer\n");
  git(other, "-c", "user.email=g@example.com", "-c", "user.name=G", "commit", "-q", "-am", "Newer");
  git(other, "push", "-q", "origin", "main");
  write(`${POSTS}/2026-01-02-new.md`, post("Private.", "date: YYYY-MM-DD\ndraft: true\n"));
  expect(run()).toEqual({ status: 0, out: "skip: clean" });
  expect(head()).toBe(origin("main"));
  expect(existsSync(join(work, `${POSTS}/2026-01-02-new.md`))).toBe(true);
});
