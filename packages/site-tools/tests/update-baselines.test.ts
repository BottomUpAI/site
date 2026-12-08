import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const script = fileURLToPath(new URL("../update-baselines.sh", import.meta.url));

const git = (cwd: string, ...args: string[]) => {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
};

/** A repo with sites/<name>/ committed and pushed to a bare origin, and a stub
 *  `gh` that records its arguments and plays a successful workflow run. */
function repo(name = "notebooks") {
  const root = mkdtempSync(join(tmpdir(), "baselines-"));
  const origin = join(root, "origin.git");
  const work = join(root, "site");
  spawnSync("git", ["init", "--quiet", "--bare", "--initial-branch=main", origin]);
  const site = join(work, "sites", name);
  mkdirSync(join(site, "tests/e2e/__screenshots__"), { recursive: true });
  writeFileSync(join(site, "tests/e2e/__screenshots__/home.png"), "old");
  git(work, "init", "--quiet", "--initial-branch=main");
  git(work, "config", "user.email", "t@example.com");
  git(work, "config", "user.name", "T");
  git(work, "add", "-A");
  git(work, "commit", "--quiet", "-m", "init");
  git(work, "remote", "add", "origin", origin);
  git(work, "push", "--quiet", "origin", "main");

  const bin = mkdtempSync(join(tmpdir(), "gh-stub-"));
  const log = join(bin, "calls.log");
  writeFileSync(
    join(bin, "gh"),
    `#!/bin/sh
echo "$*" >> "${log}"
case "$1 $2" in
  "workflow run") touch "${log}.started";;
  # Before the run is started: the runs there already. After: the new one.
  "run list") if [ -e "${log}.started" ]; then echo 42; else echo "[41]"; fi;;
  "run download")
    while [ $# -gt 0 ]; do [ "$1" = "--dir" ] && dir=$2; shift; done
    printf new > "$dir/home.png"; printf new > "$dir/all.png";;
esac
`,
  );
  chmodSync(join(bin, "gh"), 0o755);
  const run = (cwd = site) => {
    const r = spawnSync("/bin/bash", [script], { cwd, encoding: "utf8", env: { ...process.env, PATH: `${bin}:${process.env["PATH"]}` } });
    return { status: r.status, out: r.stdout + r.stderr, calls: existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [] };
  };
  return { work, site, origin, run };
}

test("refuses to run on main", () => {
  const r = repo().run();
  expect(r.status).toBe(1);
  expect(r.out).toContain("not main");
  expect(r.calls).toEqual([]);
});

test("refuses a dirty tree", () => {
  const { work, run } = repo();
  git(work, "switch", "--quiet", "-c", "feature");
  writeFileSync(join(work, "scratch.txt"), "x");
  const r = run();
  expect(r.status).toBe(1);
  expect(r.out).toContain("commit or stash");
  expect(r.calls).toEqual([]);
});

test("refuses to run anywhere but in a site's directory", () => {
  const { work, run } = repo();
  git(work, "switch", "--quiet", "-c", "feature");
  const r = run(work);
  expect(r.status).toBe(1);
  expect(r.out).toContain("run this in a site's directory");
});

test("renders the baselines for the site it is run in, and commits and pushes what changed", () => {
  const { work, site, origin, run } = repo("notebooks");
  git(work, "switch", "--quiet", "-c", "feature");
  git(work, "push", "--quiet", "-u", "origin", "feature");
  const r = run();
  expect(r.status, r.out).toBe(0);
  expect(r.calls[1]).toBe("workflow run visual-baselines.yaml --ref feature -f site=notebooks");
  // A run that was there before this one started (another site's, on the same
  // commit) is never taken for it.
  expect(r.calls[0]).toContain("run list");
  expect(r.calls[2]).toContain("(.databaseId | IN([41][]) | not)");
  expect(readFileSync(join(site, "tests/e2e/__screenshots__/home.png"), "utf8")).toBe("new");
  expect(git(work, "status", "--porcelain")).toBe("");
  expect(git(work, "show", "--stat", "--format=%s", "HEAD")).toContain("sites/notebooks/tests/e2e/__screenshots__/all.png");
  expect(spawnSync("git", ["rev-parse", "feature"], { cwd: origin, encoding: "utf8" }).stdout.trim()).toBe(git(work, "rev-parse", "HEAD"));
});
