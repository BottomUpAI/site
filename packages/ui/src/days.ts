// Day records: one JSON file per day, written by Nathan's boot-camp tooling,
// never by hand and never into a post's prose.
//
//   2026-12-07.json   that day's record (version 2)
//   index.json        one level string per day, for the grid
//
// The shape is strict, so the exporter and the sites can't drift apart
// silently: an unknown key is a problem. Changing the shape is a change here,
// in the exporter, and a new `version`.
//
// Dates are text (YYYY-MM-DD) from start to finish, so nothing here depends on
// the time zone of the machine that builds.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const VERSION = 2;
export const BLOG = "https://blog.bottomuplabs.ai";
export const NOTEBOOKS = "https://notebooks.bottomuplabs.ai";

export const TASK_TYPES = ["Lesson", "Review", "Assessment", "Multistep", "Diagnostic", "Supplemental Diagnostic"] as const;
export const SUBJECTS = ["tensors", "dsa", "lean", "ml", "shaders"] as const;
export type Subject = (typeof SUBJECTS)[number];
export const SUBJECT_LABELS: Record<Subject, string> = { tensors: "Tensors", dsa: "DSA", lean: "Lean", ml: "ML", shaders: "Shaders" };

/** The index's columns, in the order of each day's level string. */
export const COLUMNS = ["mathacademy", "notebooks", "tensors", "dsa", "lean", "ml", "shaders", "system_design", "questions", "rowing", "reading"] as const;
export type Column = (typeof COLUMNS)[number];

export type Task = { type: (typeof TASK_TYPES)[number]; name: string; xp: number; course?: string };
export type Day = {
  version: 2;
  date: string;
  mathacademy?: { xp: number; course?: string; tasks: Task[] };
  cards?: Partial<Record<Subject, number>>;
  notebooks?: { id: string; title: string; event: "started" | "completed" }[];
  system_design?: number;
  questions?: number;
  rowing?: { km: number; minutes?: number };
  reading?: { kind: "read" | "watched"; title: string; href?: string }[];
  posts?: { title: string; href: string }[];
};
export type DayIndex = { version: 2; since: Partial<Record<Column, string>>; facets: Column[]; posts: string[]; days: Record<string, string> };

const NAME_MAX = 160;
const TITLE_MAX = 200;
const NOTEBOOK_ID = /^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*$/;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isInt = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value);
const oneLine = (value: unknown, max: number): value is string => typeof value === "string" && value.trim() !== "" && value.length <= max && !value.includes("\n");

/** Whether text is a real calendar date written YYYY-MM-DD. */
export function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isHttps(value: unknown): value is string {
  if (typeof value !== "string" || !/^https:\/\/\S+$/.test(value)) return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

type Report = (message: string) => void;

/** Reports every key of `value` that is not allowed and every required key that is missing; false if `value` is not an object. */
function keys(value: unknown, required: string[], optional: string[], at: string, problem: Report): value is Record<string, unknown> {
  if (!isObject(value)) {
    problem(`${at}: must be an object`);
    return false;
  }
  for (const key of Object.keys(value)) if (!required.includes(key) && !optional.includes(key)) problem(`${at}: unknown key "${key}"`);
  for (const key of required) if (!(key in value)) problem(`${at}.${key}: required`);
  return true;
}

/** A list with something in it, each item an object with exactly these keys. */
function items(value: unknown, required: string[], optional: string[], at: string, problem: Report): Record<string, unknown>[] {
  if (!Array.isArray(value) || value.length === 0) {
    problem(`${at}: must be a list with something in it`);
    return [];
  }
  return value.filter((item, index): item is Record<string, unknown> => keys(item, required, optional, `${at}.${index}`, problem));
}

const FACETS: Record<string, (value: unknown, problem: Report) => void> = {
  mathacademy(value, problem) {
    if (!keys(value, ["xp", "tasks"], ["course"], "mathacademy", problem)) return;
    if (value["xp"] !== undefined && !isInt(value["xp"])) problem("mathacademy.xp: must be a whole number");
    if (value["course"] !== undefined && !oneLine(value["course"], NAME_MAX)) problem("mathacademy.course: must be a short line of text");
    if (value["tasks"] === undefined) return;
    if (!Array.isArray(value["tasks"])) return problem("mathacademy.tasks: must be a list");
    for (const [index, task] of value["tasks"].entries()) {
      const at = `mathacademy.tasks.${index}`;
      if (!keys(task, ["type", "name", "xp"], ["course"], at, problem)) continue;
      if (!(TASK_TYPES as readonly unknown[]).includes(task["type"])) problem(`${at}.type: must be one of MathAcademy's task types`);
      if (!oneLine(task["name"], NAME_MAX)) problem(`${at}.name: must be a short line of text`);
      if (task["course"] !== undefined && !oneLine(task["course"], NAME_MAX)) problem(`${at}.course: must be a short line of text`);
      if (!isInt(task["xp"])) problem(`${at}.xp: must be a whole number`);
    }
  },
  cards(value, problem) {
    if (!keys(value, [], [...SUBJECTS], "cards", problem)) return;
    if (Object.keys(value).length === 0) problem("cards: must name a subject");
    for (const [subject, count] of Object.entries(value)) if (!isInt(count) || count <= 0) problem(`cards.${subject}: must be a whole number above 0`);
  },
  notebooks(value, problem) {
    for (const [index, item] of items(value, ["id", "title", "event"], [], "notebooks", problem).entries()) {
      if (typeof item["id"] !== "string" || !NOTEBOOK_ID.test(item["id"])) problem(`notebooks.${index}.id: must be subject/name`);
      if (!oneLine(item["title"], TITLE_MAX)) problem(`notebooks.${index}.title: must be a short line of text`);
      if (item["event"] !== "started" && item["event"] !== "completed") problem(`notebooks.${index}.event: must be started or completed`);
    }
  },
  system_design(value, problem) {
    if (!isInt(value) || value < 1 || value > 999) problem("system_design: must be a whole number from 1 to 999");
  },
  questions(value, problem) {
    if (!isInt(value) || value < 0 || value > 999) problem("questions: must be a whole number from 0 to 999");
  },
  rowing(value, problem) {
    if (!keys(value, ["km"], ["minutes"], "rowing", problem)) return;
    for (const key of ["km", "minutes"]) {
      const amount = value[key];
      if (amount !== undefined && !(typeof amount === "number" && Number.isFinite(amount) && amount > 0 && amount < 10000)) problem(`rowing.${key}: must be a number above 0`);
    }
  },
  reading(value, problem) {
    for (const [index, item] of items(value, ["kind", "title"], ["href"], "reading", problem).entries()) {
      if (item["kind"] !== "read" && item["kind"] !== "watched") problem(`reading.${index}.kind: must be read or watched`);
      if (!oneLine(item["title"], TITLE_MAX)) problem(`reading.${index}.title: must be a short line of text`);
      if (item["href"] !== undefined && !isHttps(item["href"])) problem(`reading.${index}.href: must be an https:// address`);
    }
  },
  posts(value, problem) {
    for (const [index, item] of items(value, ["title", "href"], [], "posts", problem).entries()) {
      if (!oneLine(item["title"], TITLE_MAX)) problem(`posts.${index}.title: must be a short line of text`);
      if (!isHttps(item["href"]) || !item["href"].startsWith(`${BLOG}/`)) problem(`posts.${index}.href: must be an address on the blog`);
    }
  },
};

/**
 * Reads a day record.
 * @returns the day, or every problem with it, each "<where>: <key>: <what>".
 */
export function parseDay(json: string, where: string): { day: Day } | { problems: string[] } {
  const problems: string[] = [];
  const problem = (message: string) => problems.push(`${where}: ${message}`);

  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { problems: [`${where}: not valid JSON`] };
  }
  if (!isObject(data)) return { problems: [`${where}: must be an object`] };

  if (data["version"] !== VERSION) problem(`version: must be ${VERSION}`);
  if (!isDate(data["date"])) problem("date: must be a date like 2026-12-05");
  let facets = 0;
  for (const [key, value] of Object.entries(data)) {
    if (key === "version" || key === "date") continue;
    const check = FACETS[key];
    if (check === undefined) problem(`unknown key "${key}"`);
    else {
      facets += 1;
      check(value, problem);
    }
  }
  if (facets === 0) problem("must hold at least one facet");

  return problems.length > 0 ? { problems } : { day: data as Day };
}

/** Reads the grid's index: one digit, 0 to 4, per column per day. */
export function parseIndex(json: string, where: string): { index: DayIndex } | { problems: string[] } {
  const problems: string[] = [];
  const problem = (message: string) => problems.push(`${where}: ${message}`);

  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { problems: [`${where}: not valid JSON`] };
  }
  if (!keys(data, ["version", "since", "facets", "posts", "days"], [], "index", problem) || problems.length > 0) return { problems };

  if (data["version"] !== VERSION) problem(`version: must be ${VERSION}`);
  if (JSON.stringify(data["facets"]) !== JSON.stringify(COLUMNS)) problem(`facets: must be exactly ${COLUMNS.join(", ")}`);
  if (!isObject(data["since"])) problem("since: must be an object");
  else {
    for (const [column, date] of Object.entries(data["since"])) {
      if (!(COLUMNS as readonly string[]).includes(column)) problem(`since: unknown facet "${column}"`);
      else if (!isDate(date)) problem(`since.${column}: must be a date like 2026-12-05`);
    }
  }
  const days = data["days"];
  if (!isObject(days)) problem("days: must be an object");
  else {
    const shape = new RegExp(`^[0-4]{${COLUMNS.length}}$`);
    for (const [date, levels] of Object.entries(days)) {
      if (!isDate(date)) problem(`days: "${date}" is not a date`);
      else if (typeof levels !== "string" || !shape.test(levels)) problem(`days.${date}: must be one digit from 0 to 4 per facet`);
    }
  }
  const posts = data["posts"];
  if (!Array.isArray(posts) || posts.some((date) => typeof date !== "string" || !isObject(days) || !(date in days))) problem("posts: must be a list of days that have a record");

  return problems.length > 0 ? { problems } : { index: data as DayIndex };
}

export class DaysError extends Error {
  problems: string[];
  constructor(problems: string[]) {
    super(`the days folder has ${problems.length === 1 ? "a problem" : `${problems.length} problems`}:\n${problems.join("\n")}`);
    this.name = "DaysError";
    this.problems = problems;
  }
}

export type Days = { days: Day[]; index: DayIndex | undefined };

/**
 * Every day record in a folder, oldest first, with the grid's index. An empty
 * or missing folder is no days and no index.
 * @throws DaysError listing every problem found, not only the first.
 */
export function loadDays(dir: string): Days {
  if (!existsSync(dir)) return { days: [], index: undefined };
  const problems: string[] = [];
  const days: Day[] = [];
  let index: DayIndex | undefined;

  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name.startsWith(".") || entry.name.startsWith("_")) continue;
    if (entry.isDirectory() || !entry.name.endsWith(".json")) {
      problems.push(`${entry.name}: this folder holds only YYYY-MM-DD.json files and index.json`);
      continue;
    }
    const text = readFileSync(join(dir, entry.name), "utf8");
    if (entry.name === "index.json") {
      const parsed = parseIndex(text, entry.name);
      if ("problems" in parsed) problems.push(...parsed.problems);
      else index = parsed.index;
      continue;
    }
    const date = entry.name.slice(0, -".json".length);
    if (!isDate(date)) {
      problems.push(`${entry.name}: must be named YYYY-MM-DD.json`);
      continue;
    }
    const parsed = parseDay(text, entry.name);
    if ("problems" in parsed) problems.push(...parsed.problems);
    else if (parsed.day.date !== date) problems.push(`${entry.name}: date: ${parsed.day.date} does not match the file name`);
    else days.push(parsed.day);
  }

  if (problems.length === 0 && days.length > 0 && index === undefined) problems.push("index.json: missing (the exporter writes it beside the day records)");
  if (problems.length === 0 && index !== undefined) {
    const dated = new Set(days.map((day) => day.date));
    for (const date of Object.keys(index.days)) if (!dated.has(date)) problems.push(`index.json: days.${date}: no ${date}.json beside it`);
    for (const date of dated) if (!(date in index.days)) problems.push(`${date}.json: not in index.json`);
  }
  if (problems.length > 0) throw new DaysError(problems.sort());
  return { days, index };
}

// --- What a day says in words ---

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const utc = (date: string) => new Date(`${date}T00:00:00Z`);

/** "Dec 7, 2026". */
export function shortDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  return `${MONTHS[month - 1]!.slice(0, 3)} ${day}, ${year}`;
}

/** "Monday, December 7, 2026". */
export function longDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  return `${WEEKDAYS[utc(date).getUTCDay()]}, ${MONTHS[month - 1]} ${day}, ${year}`;
}

/** A day's address on the blog: /2026/12/07/. */
export function dayPath(date: string): string {
  return `/${date.slice(0, 4)}/${date.slice(5, 7)}/${date.slice(8, 10)}/`;
}

/** 52.67 minutes as "52:40"; an hour or more as "1:02:40". */
export function duration(minutes: number): string {
  const seconds = Math.round(minutes * 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60];
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const cardTotal = (day: Day) => Object.values(day.cards ?? {}).reduce((sum, n) => sum + (n ?? 0), 0);

/** The day's figures in a line: "MathAcademy 58 XP, 55 cards, rowed 10 km". */
export function summary(day: Day): string {
  const parts: string[] = [];
  if (day.mathacademy !== undefined) parts.push(`MathAcademy ${day.mathacademy.xp} XP`);
  if (day.cards !== undefined) parts.push(count(cardTotal(day), "card", "cards"));
  if (day.notebooks !== undefined) parts.push(count(new Set(day.notebooks.map((notebook) => notebook.id)).size, "notebook", "notebooks"));
  if (day.system_design !== undefined) parts.push(count(day.system_design, "system design piece", "system design pieces"));
  if (day.questions !== undefined) parts.push(count(day.questions, "question", "questions"));
  if (day.rowing !== undefined) parts.push(`rowed ${day.rowing.km} km`);
  if (day.reading !== undefined) parts.push(`${day.reading.length} read or watched`);
  if (day.posts !== undefined) parts.push(count(day.posts.length, "post", "posts"));
  return parts.join(", ");
}

// --- The grid ---

/** What the grid shades: the index's columns, with the five card subjects as one. */
export const GROUPS = [
  { key: "mathacademy", letter: "m", label: "MathAcademy", columns: ["mathacademy"] },
  { key: "notebooks", letter: "n", label: "Notebooks", columns: ["notebooks"] },
  { key: "cards", letter: "c", label: "Cards", columns: [...SUBJECTS] },
  { key: "system_design", letter: "s", label: "System design", columns: ["system_design"] },
  { key: "questions", letter: "q", label: "Questions", columns: ["questions"] },
  { key: "reading", letter: "e", label: "Reading", columns: ["reading"] },
  { key: "rowing", letter: "r", label: "Rowing", columns: ["rowing"] },
] as const satisfies readonly { key: string; letter: string; label: string; columns: readonly Column[] }[];

/**
 * The classes that shade a day's square: for each group, its letter and level
 * (the highest level among its columns) from the day the group's record
 * begins, and nothing before; `a` and how many groups have anything, 4 at
 * most; `p` when the day has a post.
 */
export function squareClasses(date: string, index: DayIndex, hasPost: boolean): string[] {
  const levels = index.days[date];
  const classes: string[] = [];
  let active = 0;
  for (const group of GROUPS) {
    const columns: readonly Column[] = group.columns;
    const since = columns.map((column) => index.since[column]).filter((d) => d !== undefined).sort()[0];
    if (since === undefined || date < since) continue;
    const level = levels === undefined ? 0 : Math.max(...columns.map((column) => Number(levels[COLUMNS.indexOf(column)])));
    if (level > 0) active += 1;
    classes.push(`${group.letter}${level}`);
  }
  classes.push(`a${Math.min(active, 4)}`);
  if (hasPost) classes.push("p");
  return classes;
}

export type Square = { date: string; day: Day | undefined; classes: string[] };
export type Week = { label: string; pad: number; squares: Square[] };

const next = (date: string) => new Date(utc(date).getTime() + 86_400_000).toISOString().slice(0, 10);

/**
 * Every day from the first record to the last, in weeks that start on Sunday.
 * A week that holds the first of a month is labeled with the month (and the
 * year, in January and in the first week).
 */
export function weeks(days: Day[], index: DayIndex, posts: ReadonlySet<string>): Week[] {
  const first = days[0]?.date;
  const last = days.at(-1)?.date;
  if (first === undefined || last === undefined) return [];
  const byDate = new Map(days.map((day) => [day.date, day]));
  const out: Week[] = [];
  for (let date = first; date <= last; date = next(date)) {
    const weekday = utc(date).getUTCDay();
    if (out.length === 0 || weekday === 0) out.push({ label: "", pad: out.length === 0 ? weekday : 0, squares: [] });
    const week = out.at(-1)!;
    const [year, month, dayOfMonth] = date.split("-") as [string, string, string];
    if (dayOfMonth === "01" || date === first) week.label = `${MONTHS[Number(month) - 1]!.slice(0, 3)}${month === "01" || date === first ? ` ${year}` : ""}`;
    week.squares.push({ date, day: byDate.get(date), classes: squareClasses(date, index, posts.has(date)) });
  }
  return out;
}
