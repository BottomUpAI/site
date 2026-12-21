// His `today` command: it writes his line for the day into the checkout the
// script lives in. Every test runs a copy of the script inside a temp git repo,
// through a symlink the way ~/.local/bin/today reaches it, with TODAY_TEST=1
// and TODAY_DATE set.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync, execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../tools/today/today.sh", import.meta.url));
const LINES = "sites/apex/src/content/pages/lines";

/** A temp checkout on `main` holding a copy of the script, and a bin folder
 *  with a `today` symlink to it. */
function checkout(branch = "main") {
  const root = mkdtempSync(join(tmpdir(), "today-site-"));
  execFileSync("git", ["init", "-q", "-b", branch, root]);
  mkdirSync(join(root, "tools/today"), { recursive: true });
  copyFileSync(SCRIPT, join(root, "tools/today/today.sh"));
  const bin = mkdtempSync(join(tmpdir(), "today-bin-"));
  symlinkSync(join(root, "tools/today/today.sh"), join(bin, "today"));
  return { root, today: join(bin, "today"), file: join(root, LINES, "2026-12-22.md") };
}

function run(today, args, env = {}) {
  const { TODAY_DATE: _, TODAY_TEST: __, ...rest } = process.env;
  // Run from elsewhere: the script finds its checkout from where it lives.
  return spawnSync(today, args, { cwd: tmpdir(), encoding: "utf8", env: { ...rest, TODAY_TEST: "1", TODAY_DATE: "2026-12-22", ...env } });
}

test("writes the line exactly, spaces and markup kept", () => {
  const { today, file } = checkout();
  const line = "  a line with *stars*, <b>markup</b>, $HOME and \"quotes\"  ";
  const result = run(today, [line]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(file, "utf8"), `${line}\n`);
  assert.deepEqual(readdirSync(join(file, "..")), ["2026-12-22.md"], "no temp file left behind");

  // A second run replaces the day's line.
  assert.equal(run(today, ["second"]).status, 0);
  assert.equal(readFileSync(file, "utf8"), "second\n");
});

test("empty string deletes", () => {
  const { today, file } = checkout();
  assert.equal(run(today, ["a line"]).status, 0);
  assert.ok(existsSync(file));
  const result = run(today, [""]);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(!existsSync(file));
  assert.equal(run(today, [""]).status, 0, "deleting a day with no line is fine");
});

test("whitespace-only line refused", () => {
  const { today, file } = checkout();
  for (const line of [" ", "   ", "\t", " \t "]) {
    const result = run(today, [line]);
    assert.equal(result.status, 1, JSON.stringify(line));
    assert.match(result.stderr, /empty/);
  }
  assert.ok(!existsSync(file));
});

test("newline refused", () => {
  const { today, file } = checkout();
  for (const line of ["one\ntwo", "one\n", "one\rtwo"]) {
    const result = run(today, [line]);
    assert.equal(result.status, 1, JSON.stringify(line));
    assert.match(result.stderr, /one line/);
  }
  assert.ok(!existsSync(file));
});

test("two arguments refused", () => {
  const { today, file } = checkout();
  const result = run(today, ["one", "two"]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /quotes/);
  assert.ok(!existsSync(file));
});

test("not on main refused", () => {
  const { today, file } = checkout("home");
  const result = run(today, ["a line"]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /main/);
  assert.ok(!existsSync(file));
  assert.equal(run(today, [""]).status, 1, "deleting is refused too");
});

test("no argument prints", () => {
  const { today, file } = checkout();
  const none = run(today, []);
  assert.equal(none.status, 0);
  assert.equal(none.stdout, "", "no line yet: prints nothing");

  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, "  the day's line  \n");
  const some = run(today, []);
  assert.equal(some.status, 0);
  assert.equal(some.stdout, "  the day's line  \n");
});

test("the file is named for a real date", () => {
  const { root, today } = checkout();
  for (const date of ["2026-02-30", "2026-13-01", "26-12-22", "2026-12-22x", "today", "2026-12-22\n"]) {
    const result = run(today, ["a line"], { TODAY_DATE: date });
    assert.equal(result.status, 1, JSON.stringify(date));
    assert.match(result.stderr, /real date/);
  }
  assert.ok(!existsSync(join(root, LINES)) || readdirSync(join(root, LINES)).length === 0);
});

for (const [name, env] of [
  ["without TODAY_DATE it uses New York's date", { TODAY_DATE: "" }],
  ["without TODAY_TEST=1, TODAY_DATE is ignored", { TODAY_TEST: "" }],
  ["TODAY_TEST other than 1 ignores TODAY_DATE", { TODAY_TEST: "yes" }],
]) test(name, () => {
  const { root, today } = checkout();
  const result = run(today, ["a line"], { ...env, TZ: "Asia/Tokyo" });
  assert.equal(result.status, 0, result.stderr);
  const ny = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
  // Allow for midnight passing between the run and this line.
  const names = readdirSync(join(root, LINES));
  assert.equal(names.length, 1);
  const before = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date(Date.now() - 60_000));
  assert.ok([`${ny}.md`, `${before}.md`].includes(names[0]), names[0]);
});

test("it never commits", () => {
  const { root, today } = checkout();
  execFileSync("git", ["-C", root, "-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-q", "--allow-empty", "-m", "start"]);
  assert.equal(run(today, ["a line"]).status, 0);
  assert.equal(execFileSync("git", ["-C", root, "rev-list", "--count", "HEAD"], { encoding: "utf8" }).trim(), "1");
});
