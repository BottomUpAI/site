// When each page was last revised, from this repository's history.
import { spawnSync } from "node:child_process";

/** In a commit's subject line: this commit changed page files without
 *  revising them (a reformat, a mechanical rename), so it moves no page's date.
 *  Only the subject counts: a squashed pull request's body lists the message of
 *  every commit in it, and one marked commit must not hide the others. So a
 *  marked change is a pull request of its own, with the marker in its title. */
export const NO_REVISION = "[no-revision]";

/** The date (YYYY-MM-DD) of the last commit that revised a file in the pages folder, where known. */
export type Revisions = (file: string) => string | undefined;

/**
 * A `Revisions` for a pages folder inside a checkout. The date is the day a
 * change was committed to the branch that is checked out, in the zone git
 * recorded for it (not this machine's):
 * - the committer's date, since a rebased or amended commit keeps the date it
 *   was first written as its author's;
 * - along first parents only, so a branch merged with a merge commit revises
 *   its pages on the day of the merge.
 * A merge commit's subject is not the author's to write ("Merge pull request
 * #7 from …"), so for one the marker counts anywhere in its message: GitHub
 * puts the pull request's title in the body.
 * Knows nothing outside a checkout, or about a file with no revising commit.
 * A shallow clone would give wrong dates: see isShallow.
 */
export function gitRevisions(dir: string): Revisions {
  const all = gitRevisionList(dir);
  return (file) => all(file)?.[0];
}

/** Every revising date of a file, newest first (the marked commits left out), or undefined where git cannot say.
 *  The same rules as `gitRevisions`, which is its first. */
export function gitRevisionList(dir: string): (file: string) => string[] | undefined {
  return (file) => {
    // Every commit on the branch that changed the file, newest first: its
    // date, its parents, its subject and its body.
    // (Not git's own --grep: filtering there hides renames from --follow.)
    const log = spawnSync("git", ["log", "--follow", "--first-parent", "--format=%x01%cs%x00%P%x00%s%x00%b", "--", file], {
      cwd: dir,
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
    });
    if (log.status !== 0) return undefined;
    const dates: string[] = [];
    for (const record of log.stdout.split("\x01")) {
      const [date, parents, subject, body] = record.split("\0");
      if (date === undefined || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      const merge = (parents ?? "").trim().includes(" ");
      const marked = (subject ?? "").includes(NO_REVISION) || (merge && (body ?? "").includes(NO_REVISION));
      if (!marked) dates.push(date);
    }
    return dates;
  };
}

/** Whether `dir` is in a git checkout that git here can read. */
export function isCheckout(dir: string): boolean {
  const inside = spawnSync("git", ["rev-parse", "--is-inside-work-tree"], { cwd: dir, encoding: "utf8" });
  return inside.status === 0 && inside.stdout.trim() === "true";
}

/** Whether `dir` is in a clone that lacks its history. False outside a checkout. */
export function isShallow(dir: string): boolean {
  const shallow = spawnSync("git", ["rev-parse", "--is-shallow-repository"], { cwd: dir, encoding: "utf8" });
  return shallow.status === 0 && shallow.stdout.trim() === "true";
}

/** Whether git refuses to read the checkout `dir` is in because another user owns it. */
export function isForeignOwned(dir: string): boolean {
  // LC_ALL=C: the check reads git's English wording.
  const inside = spawnSync("git", ["rev-parse", "--is-inside-work-tree"], { cwd: dir, encoding: "utf8", env: { ...process.env, LC_ALL: "C" } });
  return inside.status !== 0 && inside.stderr.includes("dubious ownership");
}

/** Where a reader sees every version of a page. */
export function historyUrl(file: string): string {
  return `https://github.com/BottomUpAI/site/commits/main/sites/wiki/src/content/pages/${file}`;
}
