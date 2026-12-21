// Checks live snapshot files against the contract (schema.json and the
// never-list in rules.json):
//
//   node packages/ui/src/live/cli.ts check <feed> <file>...
//
// <feed> is one of today, council, systems, incidents. Exit 0 if every file is
// valid. Exit 1 with one `<file>: path: message` line per problem on stderr.
// Exit 2 on a usage error. A fixture's `$expect` key is not removed here: it is
// reported as an unknown key, like any other.
import { readFileSync } from "node:fs";
import { FEEDS, type Feed, checkSnapshot } from "./check.ts";

const USAGE = `usage: node packages/ui/src/live/cli.ts check <${FEEDS.join("|")}> <file>...`;

function main(args: string[]): number {
  const [command, feed, ...files] = args;
  if (command !== "check" || feed === undefined || !(FEEDS as readonly string[]).includes(feed) || files.length === 0) {
    console.error(USAGE);
    return 2;
  }
  let failed = false;
  for (const file of files) {
    let problems: string[];
    try {
      problems = checkSnapshot(feed as Feed, JSON.parse(readFileSync(file, "utf8")));
    } catch (error) {
      problems = [(error as Error).message];
    }
    for (const problem of problems) console.error(`${file}: ${problem}`);
    if (problems.length > 0) failed = true;
  }
  return failed ? 1 : 0;
}

process.exitCode = main(process.argv.slice(2));
