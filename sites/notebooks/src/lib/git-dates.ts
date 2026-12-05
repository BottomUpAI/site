// When a notebook was first and last committed, from the notebooks repo's
// history. Also run directly by Node (see catalog.ts), so: strippable syntax only.
import { spawnSync } from "node:child_process";
import type { Dates } from "./catalog.ts";

/** A `Dates` for a checkout at `root`. Knows nothing outside a git checkout,
 *  or about a file with no commits. A shallow clone would give wrong first
 *  dates, so the publish workflow fetches full history. */
export function gitDates(root: string): Dates {
  return (file) => {
    const log = spawnSync("git", ["log", "--follow", "--format=%as", "--", file], { cwd: root, encoding: "utf8" });
    if (log.status !== 0) return {};
    const days = log.stdout.split("\n").filter((line) => line !== "");
    const [last, first] = [days[0], days.at(-1)];
    return first === undefined || last === undefined ? {} : { first, last };
  };
}
