// The live snapshot contract: the four files home reads from /live/v1/<feed>.json,
// and the never-list that keeps private things out of them.
//
// schema.json holds one JSON Schema per feed, in a small subset that this file
// and plan 2's Python gate (on the house server) both implement, and must agree on over
// the shared fixtures in tests/live/fixtures:
//
//   type (object, array, string, integer, boolean), properties, required,
//   additionalProperties: false (every object is closed), items, enum,
//   pattern (a search, as in JSON Schema; patterns never rely on `$`, whose
//   meaning differs between engines), maxLength (in code points), maxItems,
//   minimum, anyOf, and format: "date" (a real calendar YYYY-MM-DD) or
//   "date-time" (a real UTC instant, YYYY-MM-DDTHH:MM:SS[.fraction]Z).
//
// rules.json is the never-list, applied to every snapshot after the schema:
//
//   keys      refused as a key name anywhere, case-insensitively, except the
//             top-level `version`.
//   patterns  searched in every string value, except a string that a
//             `format` (date, date-time) accepts at that place, including
//             through anyOf. A match of the pattern named "hostname" is
//             excused when the host is in allowedHosts ("*.x" means any
//             subdomain of x).
//   words     matched case-insensitively as whole words: a word that starts
//             with a word character must not follow one, and one that ends
//             with a word character must not be followed by one. So "$"
//             refuses any "$", and "dr." refuses "Dr. Smith" but not "addr.".
//             Extra words (plan 2's private terms) match the same way.
//
// Problems are `path: message` lines; the path is dotted (`items.0.title`),
// and `(top)` names the file itself.
//
// Keep this file to erasable TypeScript with explicit .ts imports: cli.ts runs
// under plain node. The JSON is imported, so the browser bundle carries it.
import rulesJson from "./rules.json" with { type: "json" };
import schemaJson from "./schema.json" with { type: "json" };

export const FEEDS = ["today", "council", "systems", "incidents"] as const;
export type Feed = (typeof FEEDS)[number];

export const OFFICES = [
  "the Small Council",
  "the Castellan",
  "the Workshop",
  "the Citadel",
  "the Goldentooth Works",
  "the Garden",
  "the Library",
  "the Treasury",
  "the Night's Watch",
] as const;
export type Office = (typeof OFFICES)[number];

export const LIGHT_IDS = ["cluster-nodes", "cluster-alerts", "cluster-flux", "site", "site-deploy", "forge-mirror", "downdelving-prs"] as const;
export type LightId = (typeof LIGHT_IDS)[number];

/** A short plain label for where a reading came from ("Prometheus", "day file"). */
export type Source = string;
/** A figure with its time (ISO date-time, UTC, Z) and source. */
export type Reading<T> = { value: T; at: string; source: Source };

export type TodayKind = "anki" | "mathacademy" | "dsa" | "system_design" | "questions" | "reading" | "row" | "notebook";
export type Today = {
  version: 1;
  feed: "today";
  at: string;
  date: string;
  source: "day file";
  items: { kind: TodayKind; title: string; done: boolean }[];
  cards?: { due: Reading<number>; new: Reading<number>; settled: Reading<number> };
  notebook?: { id: string; title: string; at: string; source: "notebooks index" };
};
export type Council = {
  version: 1;
  feed: "council";
  at: string;
  source: "office runner";
  today: { at: string; by: Office; summary: string }[];
  days: { date: string; count: number; offices: Partial<Record<Office, number>> }[];
};
export type LightValue = number | "up" | "down" | "synced" | "failing" | "ok" | "failed" | "unknown" | string;
export type Light = {
  id: LightId;
  value: LightValue;
  of?: number;
  state: "ok" | "warn" | "bad" | "unknown";
  at: string;
  source: Source;
  spark?: number[];
};
export type Systems = { version: 1; feed: "systems"; at: string; lights: Light[] };
export type Incidents = {
  version: 1;
  feed: "incidents";
  at: string;
  source: "incident log";
  open: number;
  closed: number;
  items: { id: string; opened: string; closed?: string; by: Office; postmortem?: string }[];
};
export type Snapshot = { today: Today; council: Council; systems: Systems; incidents: Incidents };

/** Snapshots older than this are drawn faded. */
export const STALE_MINUTES = 20;
/** His day is a New York day. */
export const HOME_ZONE = "America/New_York";

type Schema = {
  type?: "object" | "array" | "string" | "integer" | "boolean";
  properties?: Record<string, Schema>;
  required?: string[];
  additionalProperties?: false;
  items?: Schema;
  enum?: unknown[];
  pattern?: string;
  maxLength?: number;
  maxItems?: number;
  minimum?: number;
  format?: "date" | "date-time";
  anyOf?: Schema[];
};
type Rules = {
  keys: string[];
  patterns: { name: string; regex: string; flags: string }[];
  words: string[];
  allowedHosts: string[];
};

export const SCHEMA = schemaJson as unknown as Record<Feed, Schema>;
export const RULES = rulesJson as Rules;

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?Z$/;

function realDate(y: number, m: number, d: number): boolean {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

function formatOk(format: "date" | "date-time", s: string): boolean {
  const m = (format === "date" ? DATE : DATE_TIME).exec(s);
  if (!m) return false;
  const [y, mo, d, h = 0, mi = 0, se = 0] = m.slice(1).map(Number) as number[];
  return realDate(y!, mo!, d!) && h < 24 && mi < 60 && se < 60;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const at = (path: string) => path || "(top)";
const join = (path: string, key: string | number) => (path ? `${path}.${key}` : String(key));
const show = (v: unknown) => JSON.stringify(v);

/** Schema problems for one value. */
function validate(schema: Schema, value: unknown, path: string, out: string[]): void {
  if (schema.anyOf) {
    if (!schema.anyOf.some((branch) => problemsOf(branch, value, path).length === 0)) out.push(`${at(path)}: matches none of its allowed forms`);
    return;
  }
  switch (schema.type) {
    case "object": {
      if (!isObject(value)) return void out.push(`${at(path)}: must be an object`);
      const props = schema.properties ?? {};
      for (const key of schema.required ?? []) if (!(key in value)) out.push(`${join(path, key)}: missing`);
      for (const [key, v] of Object.entries(value)) {
        const sub = props[key];
        if (sub) validate(sub, v, join(path, key), out);
        else out.push(`${join(path, key)}: unknown key`);
      }
      return;
    }
    case "array": {
      if (!Array.isArray(value)) return void out.push(`${at(path)}: must be an array`);
      if (schema.maxItems !== undefined && value.length > schema.maxItems) out.push(`${at(path)}: more than ${schema.maxItems} items`);
      if (schema.items) for (const [i, v] of value.entries()) validate(schema.items, v, join(path, i), out);
      return;
    }
    case "string":
      if (typeof value !== "string") return void out.push(`${at(path)}: must be a string`);
      if (schema.maxLength !== undefined && [...value].length > schema.maxLength) out.push(`${at(path)}: longer than ${schema.maxLength} characters`);
      if (schema.pattern !== undefined && !new RegExp(schema.pattern).test(value)) out.push(`${at(path)}: does not match ${schema.pattern}`);
      if (schema.format && !formatOk(schema.format, value)) out.push(`${at(path)}: not a real ${schema.format}`);
      break;
    case "integer":
      if (typeof value !== "number" || !Number.isInteger(value)) return void out.push(`${at(path)}: must be an integer`);
      if (schema.minimum !== undefined && value < schema.minimum) out.push(`${at(path)}: less than ${schema.minimum}`);
      break;
    case "boolean":
      if (typeof value !== "boolean") return void out.push(`${at(path)}: must be true or false`);
      break;
  }
  if (schema.enum && !schema.enum.includes(value)) out.push(`${at(path)}: must be one of ${schema.enum.map(show).join(", ")}, not ${show(value)}`);
}

function problemsOf(schema: Schema, value: unknown, path: string): string[] {
  const out: string[] = [];
  validate(schema, value, path, out);
  return out;
}

/** Whether a string at this place is a date or date-time the schema accepts,
 *  which exempts it from the patterns. */
function exempt(schema: Schema | undefined, s: string): boolean {
  if (!schema) return false;
  if (schema.format && formatOk(schema.format, s)) return true;
  return (schema.anyOf ?? []).some((branch) => exempt(branch, s));
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function wordRegex(word: string): RegExp {
  const before = /^\w/.test(word) ? "(?<!\\w)" : "";
  const after = /\w$/.test(word) ? "(?!\\w)" : "";
  return new RegExp(before + escape(word) + after, "i");
}

function allowedHost(host: string): boolean {
  const h = host.toLowerCase();
  return RULES.allowedHosts.some((a) => (a.startsWith("*.") ? h.endsWith(a.slice(1)) : h === a));
}

const PATTERNS = RULES.patterns.map((p) => ({ name: p.name, re: new RegExp(p.regex, `${p.flags}g`) }));
const WORDS = RULES.words.map((w) => ({ word: w, re: wordRegex(w) }));
const KEYS = new Set(RULES.keys.map((k) => k.toLowerCase()));

/** Never-list problems: forbidden keys, patterns and words. */
function screen(schema: Schema | undefined, value: unknown, path: string, extra: RegExp[], out: string[]): void {
  if (typeof value === "string") {
    if (!exempt(schema, value))
      for (const { name, re } of PATTERNS) {
        const hits = [...value.matchAll(re)].map((m) => m[0]);
        if (hits.some((hit) => name !== "hostname" || !allowedHost(hit)))
          out.push(`${at(path)}: ${name === "hostname" ? "names a host that is not allowed" : `looks like ${name}`} (never-list pattern ${show(name)})`);
      }
    for (const { word, re } of WORDS) if (re.test(value)) out.push(`${at(path)}: refused word ${show(word)}`);
    if (extra.some((re) => re.test(value))) out.push(`${at(path)}: refused private term`);
  } else if (Array.isArray(value)) {
    for (const [i, v] of value.entries()) screen(schema?.items, v, join(path, i), extra, out);
  } else if (isObject(value)) {
    for (const [key, v] of Object.entries(value)) {
      if (KEYS.has(key.toLowerCase()) && !(path === "" && key === "version")) out.push(`${join(path, key)}: forbidden key ${show(key)}`);
      screen(schema?.properties?.[key], v, join(path, key), extra, out);
    }
  }
}

/** Every problem with a snapshot of this feed, as `path: message` lines; an
 *  empty list means it may be published (and shown). `extra.words` adds
 *  private terms, matched like rules.json's words. */
export function checkSnapshot(feed: Feed, value: unknown, extra?: { words?: string[] }): string[] {
  const schema = (FEEDS as readonly string[]).includes(feed) ? SCHEMA[feed] : undefined;
  if (!schema) return [`(top): unknown feed ${show(feed)}`];
  const out = problemsOf(schema, value, "");
  screen(schema, value, "", (extra?.words ?? []).map(wordRegex), out);
  return out;
}

/** Whether a snapshot time is older than STALE_MINUTES (or not a time at all). */
export function isStale(atTime: string, now: Date): boolean {
  const t = Date.parse(atTime);
  return Number.isNaN(t) || now.getTime() - t > STALE_MINUTES * 60_000;
}

/** The calendar date ("YYYY-MM-DD") at `now` in a time zone. */
export function todayIn(zone: string, now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
