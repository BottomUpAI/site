// When each page was last revised, from this repository's history.
import { spawnSync } from "node:child_process";

/** In a commit message: this commit changed page files without revising them
 *  (a reformat, a mechanical rename), so it moves no page's date. */
export const NO_REVISION = "[no-revision]";

/** The date (YYYY-MM-DD) of the last commit that revised a file in the pages folder, where known. */
export type Revisions = (file: string) => string | undefined;

/**
 * A `Revisions` for a pages folder inside a checkout. The date is the
 * author's, in the author's own zone, as git recorded it: not this machine's.
 * Knows nothing outside a checkout, or about a file with no revising commit.
 * A shallow clone would give wrong dates: see isShallow.
 */
export function gitRevisions(dir: string): Revisions {
  return (file) => {
    // Every commit that touched the file, newest first, each with its message.
    // (Not git's own --grep: filtering there hides renames from --follow.)
    const log = spawnSync("git", ["log", "--follow", "--format=%as%x00%B%x1e", "--", file], { cwd: dir, encoding: "utf8" });
    if (log.status !== 0) return undefined;
    for (const record of log.stdout.split("\x1e")) {
      const [date, message] = record.trim().split("\0");
      if (date !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(date) && !(message ?? "").includes(NO_REVISION)) return date;
    }
    return undefined;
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

/** Where a reader sees every version of a page. */
export function historyUrl(file: string): string {
  return `https://github.com/BottomUpAI/site/commits/main/sites/wiki/src/content/pages/${file}`;
}
