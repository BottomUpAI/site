import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

// His line for the day. He writes it himself with `! today "…"`, which saves
// it as lines/YYYY-MM-DD.md: the line as he typed it plus a newline. No agent
// writes, edits or runs it. Home shows the newest file's line exactly as typed.

/** A day file's name. Anything else in the folder (`_template.md`, notes,
 *  backups, a name like 2026-13-45.md that is no real date) is not a line. */
const DAY_FILE = /^(\d{4}-\d{2}-\d{2})\.md$/;

/** Whether `name` is a day file named for a real calendar date. */
function isDayFile(name: string): boolean {
  const date = DAY_FILE.exec(name)?.[1];
  if (date === undefined) return false;
  const t = Date.parse(`${date}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === date;
}

/** Where the lines are: src/content/pages/lines, unless LINES_DIR names
 *  another folder (the tests' fixtures: tests/fixtures/lines). */
export function linesDir(): string {
  const named = process.env["LINES_DIR"];
  return resolve(named === undefined || named === "" ? "src/content/pages/lines" : named);
}

/** The newest day's line: the file's text minus one final newline, nothing
 *  else trimmed. No folder, no day file or an empty one means no line. A file
 *  holding more than one line fails the build, naming the file. */
export function latestLine(dir: string = linesDir()): { date: string; text: string } | undefined {
  if (!existsSync(dir)) return undefined;
  const newest = readdirSync(dir)
    .filter(isDayFile)
    .sort()
    .at(-1);
  if (newest === undefined) return undefined;
  const file = join(dir, newest);
  const raw = readFileSync(file, "utf8");
  const text = raw.endsWith("\n") ? raw.slice(0, -1) : raw;
  if (/[\r\n]/.test(text)) throw new Error(`${file}: his line must be one line; this file holds more than one`);
  if (text === "") return undefined;
  return { date: DAY_FILE.exec(newest)![1]!, text };
}
