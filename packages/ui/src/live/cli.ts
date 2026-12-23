// Checks live snapshot files against the contract (schema.json and the
// never-list in rules.json):
//
//   node packages/ui/src/live/cli.ts check <feed> <file>...
//
// <feed> is one of today, council, systems, incidents, activity. Exit 0 if every file is
// valid. Exit 1 with one `<file>: path: message` line per problem on stderr.
// Exit 2 on a usage error. A fixture's `$expect` key is not removed here: it is
// reported as an unknown key, like any other. Nothing from a file's contents is
// ever printed (not even the parser's view of bad JSON): these lines land in
// logs.
import { readFileSync } from "node:fs";
import { FEEDS, type Feed, checkText } from "./check.ts";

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
      problems = checkText(feed as Feed, readFileSync(file, "utf8"));
    } catch (error) {
      problems = [`(top): cannot read the file (${(error as NodeJS.ErrnoException).code ?? "error"})`];
    }
    for (const problem of problems) console.error(`${file}: ${problem}`);
    if (problems.length > 0) failed = true;
  }
  return failed ? 1 : 0;
}

process.exitCode = main(process.argv.slice(2));
