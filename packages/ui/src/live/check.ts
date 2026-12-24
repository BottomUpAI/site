// The live snapshot contract: the five files home reads from /live/v1/<feed>.json,
// and the never-list that keeps private things out of them.
//
// schema.json holds one JSON Schema per feed, in a small subset; rules.json is
// the never-list applied on top. This file and plan 2's Python gate implement
// both and must agree over the shared fixtures in tests/live/fixtures. The
// rules both implementations follow, numbered, are in PARITY.md beside this
// file; comments below cite them as (P<n>).
//
// Problems are `path: message` lines; the path is dotted (`items.0.title`),
// and `(top)` names the file itself. No problem line ever repeats a value
// from the snapshot, and a key is named only when the schema knows it (P12):
// these lines land in logs and CI output.
//
// Keep this file to erasable TypeScript with explicit .ts imports: cli.ts runs
// under plain node. The JSON is imported, so this file stays out of the browser:
// home's script imports core.ts, which this file re-exports.
import rulesJson from "./rules.json" with { type: "json" };
import schemaJson from "./schema.json" with { type: "json" };

import { FEEDS, type Feed, type LightId, type Missing, type Office, type Role } from "./core.ts";

export { FEEDS, type Feed, OFFICES, type Office, ROLES, type Role, LIGHT_IDS, type LightId, MISSING, type Missing, STALE_MINUTES, HOME_ZONE, isStale, todayIn } from "./core.ts";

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
type QueueCounts = { open: number; held: number; finished: number };
export type Activity = {
  version: 1;
  feed: "activity";
  at: string;
  source: "agent counter";
  now?: { at: string; total: number; roles: Partial<Record<Role, number>>; missing?: Missing[] };
  hours: { at: string; peak: number }[];
  days: { date: string; runs: number; peak: number; roles: Partial<Record<Role, number>>; partial?: boolean }[];
  queue?: { at: string; offices: Partial<Record<Office, QueueCounts>>; days?: { date: string; filed: number; finished: number }[] } & QueueCounts;
  counts?: { at: string; waiting?: number; builds?: { used: number; limit: number }; questions?: number; missing?: CountName[] };
};
/** The three public counts of `activity.counts` (P23). */
export const COUNT_NAMES = ["waiting", "builds", "questions"] as const;
export type CountName = (typeof COUNT_NAMES)[number];
export type Snapshot = { today: Today; council: Council; systems: Systems; incidents: Incidents; activity: Activity };

/** A date-time more than this far after now is refused (P10). */
export const FUTURE_MINUTES = 5;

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
  minItems?: number;
  uniqueItems?: boolean;
  minimum?: number;
  maximum?: number;
  format?: "date" | "date-time";
  anyOf?: Schema[];
};
type Rules = {
  allowed: [string, string][];
  keys: string[];
  patterns: { name: string; regex: string; flags: string }[];
  words: string[];
  tlds: string[];
  invisible: [string, string][];
  allowedHosts: string[];
};
export type Extra = { words?: string[]; now?: Date };

export const SCHEMA = schemaJson as unknown as Record<Feed, Schema>;
export const RULES = rulesJson as Rules;

/** P2: own keys only; inherited names such as constructor are unknown. */
const own = (o: object, key: string) => Object.hasOwn(o, key);
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?Z$/;

function realDate(y: number, m: number, d: number): boolean {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** P9: a real calendar date, or a real UTC instant ending in Z. */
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

/** P5: the never-list reads each string twice, as written and in NFKC form,
 *  and refuses it if either hits: NFKC turns lookalikes such as the Kelvin
 *  sign into ASCII, but also composes "e" and a combining accent into "é",
 *  which would hide a word that the raw text (as published) still shows. */
const fold = (s: string) => s.normalize("NFKC");

const ranges = (list: [string, string][]) => list.map(([lo, hi]) => [parseInt(lo, 16), parseInt(hi, 16)] as const);
const within = (cp: number, list: (readonly [number, number])[]) => list.some(([lo, hi]) => cp >= lo && cp <= hi);

/** P16, the first screening rule: every snapshot string is printable ASCII
 *  plus a short punctuation list (allowed in rules.json). Anything else, such
 *  as combining marks, homoglyphs or ideographic stops, refuses the string. */
const ALLOWED = ranges(RULES.allowed);
const outside = (s: string) => [...s].some((ch) => !within(ch.codePointAt(0)!, ALLOWED));

/** P14: code points no snapshot string may hold: control characters and
 *  default-ignorable (invisible) code points, as ranges in rules.json. */
const INVISIBLE = ranges(RULES.invisible);
const invisible = (s: string) => [...s].some((ch) => within(ch.codePointAt(0)!, INVISIBLE));

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** P7: whole words, case-insensitive, with an optional plural `s` or `es`. */
function wordRegex(word: string): RegExp {
  const before = /^\w/.test(word) ? "(?<!\\w)" : "";
  const after = /\w$/.test(word) ? "(?:e?s)?(?!\\w)" : "";
  return new RegExp(before + escape(word) + after, "i");
}

function allowedHost(host: string): boolean {
  const h = host.toLowerCase();
  return RULES.allowedHosts.some((a) => (a.startsWith("*.") ? h.endsWith(a.slice(1)) : h === a));
}

// P6: regexes are compiled without the u flag (ASCII \w, \d, \b), as Python's
// re.ASCII does.
const PATTERNS = RULES.patterns.map((p) => ({ name: p.name, re: new RegExp(p.regex, `${p.flags}g`) }));
const WORDS = RULES.words.map((w) => ({ word: w, re: wordRegex(w) }));
const KEYS = new Set(RULES.keys.map((k) => k.toLowerCase()));
const TLDS = new Set(RULES.tlds);

/** P8: the hostname and url patterns are excused when the host (the whole
 *  match, or the url's group 1) is an allowed host; a hostname match also
 *  counts only when its last label is in tlds (so Node.js, nn.Linear and
 *  README.md pass). Others are never excused. */
function refused(name: string, match: RegExpExecArray): boolean {
  if (name === "hostname") return TLDS.has(match[0].split(".").pop()!.toLowerCase()) && !allowedHost(match[0]);
  if (name === "url") return !allowedHost(match[1] ?? "");
  return true;
}

type Context = { extra: RegExp[]; now: number };

/** Never-list problems with one string, as messages. */
function textProblems(s: string, ctx: Context, patterns: boolean): string[] {
  const texts = [s, fold(s)];
  const out: string[] = [];
  if (outside(s)) out.push("holds a character outside the allowed set");
  if (invisible(s)) out.push("holds an invisible or control character");
  if (patterns)
    for (const { name, re } of PATTERNS)
      if (texts.some((text) => [...text.matchAll(re)].some((m) => refused(name, m))))
        out.push(name === "hostname" || name === "url" ? `names a host that is not allowed (never-list pattern ${show(name)})` : `looks like ${name} (never-list pattern ${show(name)})`);
  for (const { word, re } of WORDS) if (texts.some((text) => re.test(text))) out.push(`refused word ${show(word)}`);
  if (ctx.extra.some((re) => texts.some((text) => re.test(text)))) out.push("refused private term");
  return out;
}

const sub = (schema: Schema | undefined, key: string) => (schema?.properties && own(schema.properties, key) ? schema.properties[key] : undefined);

/** P12: a key as it may appear in a path: itself when the schema knows it,
 *  else only its place among the object's keys. */
const seg = (schema: Schema | undefined, key: string, index: number) => (sub(schema, key) ? key : `(key #${index})`);

/** Schema problems for one value. */
function validate(schema: Schema, value: unknown, path: string, ctx: Context, out: string[]): void {
  if (schema.anyOf) {
    if (!schema.anyOf.some((branch) => problemsOf(branch, value, path, ctx).length === 0)) out.push(`${at(path)}: matches none of its allowed forms`);
    return;
  }
  switch (schema.type) {
    case "object": {
      if (!isObject(value)) return void out.push(`${at(path)}: must be an object`);
      const props = schema.properties ?? {};
      for (const key of schema.required ?? []) if (!own(value, key)) out.push(`${join(path, key)}: missing`);
      for (const [i, [key, v]] of Object.entries(value).entries()) {
        if (own(props, key)) validate(props[key]!, v, join(path, key), ctx, out);
        else out.push(`${join(path, seg(schema, key, i))}: unknown key`);
      }
      return;
    }
    case "array": {
      if (!Array.isArray(value)) return void out.push(`${at(path)}: must be an array`);
      if (schema.maxItems !== undefined && value.length > schema.maxItems) out.push(`${at(path)}: more than ${schema.maxItems} items`);
      if (schema.minItems !== undefined && value.length < schema.minItems) out.push(`${at(path)}: fewer than ${schema.minItems} items`);
      if (schema.uniqueItems && new Set(value.map(show)).size < value.length) out.push(`${at(path)}: items are not unique`);
      if (schema.items) for (const [i, v] of value.entries()) validate(schema.items, v, join(path, i), ctx, out);
      return;
    }
    case "string":
      if (typeof value !== "string") return void out.push(`${at(path)}: must be a string`);
      if (schema.maxLength !== undefined && [...value].length > schema.maxLength) out.push(`${at(path)}: longer than ${schema.maxLength} characters`);
      if (schema.pattern !== undefined && !new RegExp(schema.pattern).test(value)) out.push(`${at(path)}: does not match ${schema.pattern}`);
      if (schema.format) {
        if (!formatOk(schema.format, value)) out.push(`${at(path)}: not a real ${schema.format}`);
        else if (schema.format === "date-time" && Date.parse(value) - ctx.now > FUTURE_MINUTES * 60_000)
          out.push(`${at(path)}: more than ${FUTURE_MINUTES} minutes in the future`);
      }
      break;
    case "integer":
      // P3: booleans are never integers (typeof sees to that here).
      if (typeof value !== "number" || !Number.isInteger(value)) return void out.push(`${at(path)}: must be an integer`);
      if (schema.minimum !== undefined && value < schema.minimum) out.push(`${at(path)}: less than ${schema.minimum}`);
      if (schema.maximum !== undefined && value > schema.maximum) out.push(`${at(path)}: more than ${schema.maximum}`);
      break;
    case "boolean":
      if (typeof value !== "boolean") return void out.push(`${at(path)}: must be true or false`);
      break;
  }
  // P12: the allowed values are the schema's own; the value given is not repeated.
  if (schema.enum && !schema.enum.includes(value)) out.push(`${at(path)}: must be one of ${schema.enum.map(show).join(", ")}`);
}

function problemsOf(schema: Schema, value: unknown, path: string, ctx: Context): string[] {
  const out: string[] = [];
  validate(schema, value, path, ctx, out);
  return out;
}

/** P4: whether a string at this place is a date or date-time the schema
 *  accepts, which exempts it from the patterns (not from the words). */
function exempt(schema: Schema | undefined, s: string): boolean {
  if (!schema) return false;
  if (schema.format && formatOk(schema.format, s)) return true;
  return (schema.anyOf ?? []).some((branch) => exempt(branch, s));
}


/** Never-list problems: forbidden keys, patterns and words. */
function screen(schema: Schema | undefined, value: unknown, path: string, ctx: Context, out: string[]): void {
  if (typeof value === "string") {
    for (const p of textProblems(value, ctx, !exempt(schema, value))) out.push(`${at(path)}: ${p}`);
  } else if (Array.isArray(value)) {
    for (const [i, v] of value.entries()) screen(schema?.items, v, join(path, i), ctx, out);
  } else if (isObject(value)) {
    for (const [i, [key, v]] of Object.entries(value).entries()) {
      const name = seg(schema, key, i);
      if (KEYS.has(key.toLowerCase()) && !(path === "" && key === "version")) out.push(`${join(path, name)}: forbidden key ${show(key.toLowerCase())}`);
      screen(sub(schema, key), v, join(path, name), ctx, out);
    }
  }
}

/** P23: each of the three counts is given as a value or named in `missing`, once. Never both, never neither,
 *  so a count that was not read cannot pass as a number or be left out unsaid. Nothing is echoed (P12);
 *  the messages are the gate's, word for word. */
function countsProblems(feed: Feed, value: unknown): string[] {
  const counts = feed === "activity" && isObject(value) ? value["counts"] : undefined;
  if (!isObject(counts)) return [];
  const named = new Set(Array.isArray(counts["missing"]) ? counts["missing"].filter((n): n is string => typeof n === "string") : []);
  const out: string[] = [];
  for (const n of COUNT_NAMES) {
    const given = own(counts, n);
    if (given && named.has(n)) out.push(`counts.${n}: both given and named in missing`);
    else if (!given && !named.has(n)) out.push(`counts.${n}: neither given nor named in missing`);
  }
  return out;
}

/** Every problem with a snapshot of this feed, as `path: message` lines; an
 *  empty list means it may be published (and shown). `extra.words` adds
 *  private terms, matched like rules.json's words; `extra.now` is the time
 *  future date-times are judged against (default: now). */
export function checkSnapshot(feed: Feed, value: unknown, extra?: Extra): string[] {
  const schema = (FEEDS as readonly string[]).includes(feed) ? SCHEMA[feed] : undefined;
  if (!schema) return ["(top): unknown feed"];
  const ctx: Context = { extra: (extra?.words ?? []).map(wordRegex), now: (extra?.now ?? new Date()).getTime() };
  const out = problemsOf(schema, value, "", ctx);
  out.push(...countsProblems(feed, value));
  screen(schema, value, "", ctx, out);
  return out;
}

/** P3: every number in a snapshot is an integer, so a number written with a
 *  fraction or an exponent (1.0, 1e3) is refused, as Python's json does by
 *  reading it as a float. JSON.parse can't tell 1.0 from 1, so this reads the
 *  text: number tokens outside strings. */
export function numberProblems(text: string): string[] {
  for (const m of text.matchAll(/"(?:[^"\\]|\\.)*"|-?\d+(\.\d+)?([eE][+-]?\d+)?/g))
    if (m[1] !== undefined || m[2] !== undefined) return ["(top): a number has a fraction or an exponent; every number must be an integer"];
  return [];
}

/** checkSnapshot for a file's text: not JSON, a non-integer number, or any
 *  snapshot problem. Use this wherever the text is at hand (the CLI, home). */
export function checkText(feed: Feed, text: string, extra?: Extra): string[] {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return ["(top): not valid JSON"];
  }
  return [...numberProblems(text), ...checkSnapshot(feed, value, extra)];
}
