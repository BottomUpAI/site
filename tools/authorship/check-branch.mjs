// CI check: refuses a branch that changes Nathan's posts or pages other than
// by adding or removing tags, or changing About's resume link (see guard.mjs).
//
//   node tools/authorship/check-branch.mjs <base> <head> [branch]
//
// Run inside the repository. It compares <head> with its merge base with
// <base>, like `git diff base...head`. The branch name comes from the third
// argument (even if empty) or else GITHUB_HEAD_REF; one branch is exempt:
//   autopublish  Nathan's own writing, published from his machine
// Exit 0 passes, 1 refuses (each refused file is listed), 2 is a usage error.
import { execFileSync } from "node:child_process";
import { GUARDED, RULE, allowedChange, guardedRelative, untouchedRelative } from "./guard.mjs";

export const EXEMPT = ["autopublish"];

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] });

const args = process.argv.slice(2);
const [base, head] = args;
if (!base || !head || args.length > 3) {
  console.error("usage: check-branch.mjs <base> <head> [branch]");
  process.exit(2);
}
// A branch argument, even an empty one, overrides GITHUB_HEAD_REF: the
// workflow passes "" for a fork's branch, which may share an exempt name.
const branch = args.length === 3 ? args[2] : (process.env.GITHUB_HEAD_REF ?? "");
if (EXEMPT.includes(branch)) {
  console.log(`Authorship: branch ${branch} is exempt.`);
  process.exit(0);
}

const mergeBase = git("merge-base", base, head).trim();
// Case-insensitive, so a folder spelled differently on a Mac's disk is caught too.
const pathspecs = GUARDED.map((folder) => `:(icase)${folder}`);
const fields = git("diff", "--name-status", "-z", "--no-renames", mergeBase, head, "--", ...pathspecs).split("\0");

const refused = [];
for (let i = 0; i + 1 < fields.length; i += 2) {
  const [status, path] = [fields[i], fields[i + 1]];
  if (!guardedRelative(path)) continue;
  if (status !== "M") {
    refused.push(`${path}: ${status === "A" ? "a new file" : status === "D" ? "deleted" : `changed (${status})`}`);
    continue;
  }
  if (untouchedRelative(path)) {
    refused.push(`${path}: his daily line, which no agent changes`);
    continue;
  }
  const before = git("show", `${mergeBase}:${path}`);
  const after = git("show", `${head}:${path}`);
  if (!allowedChange(before, after, path)) refused.push(`${path}: his words changed`);
}

if (refused.length > 0) {
  console.error(`Authorship: refused.\n${refused.map((line) => `  ${line}`).join("\n")}\n${RULE}`);
  process.exit(1);
}
console.log("Authorship: his posts and pages change only by tags and the resume link.");
