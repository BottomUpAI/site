// Checks a timeline entries file, for agents adding entries and for boot-camp's
// check_record.py (the one validator for both files):
//
//   node packages/ui/src/timeline/cli.ts check <file> [--private] [--against <public-file>]
//
// Exit 0 if valid. Exit 1 with one `path: message` line per problem on stderr.
// Without --private, no entry may be private; with it, every entry must be.
// --against also fails on any id the public file already uses.
import { readFileSync } from "node:fs";
import { checkEntries } from "./load.ts";

const USAGE = "usage: node packages/ui/src/timeline/cli.ts check <file> [--private] [--against <public-file>]";

function read(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}

function main(args: string[]): number {
  const [command, file, ...rest] = args;
  if (command !== "check" || file === undefined) {
    console.error(USAGE);
    return 2;
  }
  let isPrivate = false;
  let against: string | undefined;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === "--private") isPrivate = true;
    else if (rest[i] === "--against" && rest[i + 1] !== undefined) against = rest[++i];
    else {
      console.error(USAGE);
      return 2;
    }
  }

  let value: unknown;
  let publicValue: unknown;
  try {
    value = read(file);
    if (against !== undefined) publicValue = read(against);
  } catch (error) {
    console.error(`${(error as Error).message}`);
    return 1;
  }

  const { entries, problems } = checkEntries(value, { private: isPrivate });
  if (against !== undefined) {
    const known = checkEntries(publicValue, { private: false });
    if (known.problems.length > 0) {
      for (const problem of known.problems) console.error(`${against}: ${problem}`);
      return 1;
    }
    const ids = new Set(known.entries.map((e) => e.id));
    for (const [i, entry] of entries.entries())
      if (ids.has(entry.id)) problems.push(`entries.${i}.id: ${entry.id} is also an id in ${against}; ids are shared across both files`);
  }
  for (const problem of problems) console.error(problem);
  return problems.length === 0 ? 0 : 1;
}

process.exitCode = main(process.argv.slice(2));
