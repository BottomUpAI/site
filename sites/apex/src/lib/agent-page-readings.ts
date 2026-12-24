// What an agent's page reads from the live feeds: each reading is turned from a
// snapshot into the plain shape the drawing kit (packages/ui/src/agents) takes,
// or into a "missing" reading. Pure functions, no DOM, no clock: a page passes
// `now`. Every value is checked before it can be drawn, and nothing is trusted:
//
//   - a reading that is absent, "unknown", malformed, negative, fractional, huge
//     or time-travelling is MISSING: drawn "not reported", never as 0;
//   - older than 20 minutes (STALE_MINUTES) is STALE: drawn faded, and says so;
//   - a count is an integer from 0 to 100000; text only ever reaches a page
//     through an allow-list or the kit's escaping.
//
// MERGE NOTE: worker D writes src/lib/agent-readings.ts on branch agent-council
// (the council page's readers). This file is the agent page's own and does not
// depend on it. When both land, the shared steps (a light's reading, the queue's
// office row, an office's day counts) should move into one file; the two read
// the same fields by the same gap rules (metrics.json), so the merge is a rename.
import { HOME_ZONE, isStale, todayIn } from "@bottomuplabs/ui/live/core";
import { https, isCount, isDate, isInt, isObj, isOffice, isStr, isTime, type Loose } from "../scripts/render.ts";

export type FeedName = "systems" | "council" | "incidents" | "activity";
export type Snaps = Partial<Record<FeedName, unknown>>;
export type State = "ok" | "stale" | "missing";
/** A reading, as the kit takes it. `source` is a name from the feed (checked) or the feed's own name. */
export type Reading = { state: State; at: string | null; source: string } & Record<string, unknown>;

const SOURCE = /^[A-Za-z][A-Za-z0-9 '-]{0,39}$/;
/** How far ahead of the visitor's clock a time may be and still be read: the live contract's FUTURE_MINUTES (check.ts), which the producer also allows. Not imported, so the schema stays out of the page's script; a test holds the two equal. */
export const FUTURE_MS = 5 * 60_000;
export const WINDOW_DAYS = 31;

/** The feed's source name if it is one the contract allows, else the fallback. */
export const sourceOf = (s: unknown, fallback: string): string => (isStr(s) && SOURCE.test(s) ? s : fallback);
export const missing = (source: string, extra: Record<string, unknown> = {}): Reading => ({ state: "missing", at: null, source, ...extra });
/** ok or stale from the time; a time in the future is not a reading at all. */
export function stateAt(at: unknown, now: Date): State {
  if (!isTime(at)) return "missing";
  if (Date.parse(at) - now.getTime() > FUTURE_MS) return "missing";
  return isStale(at, now) ? "stale" : "ok";
}
export const feedOf = (snaps: Snaps, feed: FeedName): Loose | undefined => {
  const s = snaps[feed] as unknown;
  return isObj(s) && s.version === 1 && s.feed === feed && isTime(s.at) ? (s as Loose) : undefined;
};
export const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** A light of the systems feed, if it is there and readable at all. */
export function light(snaps: Snaps, id: string, now: Date): { l: Record<string, unknown>; state: State; at: string; source: string } | undefined {
  const s = feedOf(snaps, "systems");
  const l = list(s?.lights).find((x) => isObj(x) && x.id === id);
  if (!isObj(l) || !isTime(l.at) || l.state === "unknown") return undefined;
  const state = stateAt(l.at, now);
  return state === "missing" ? undefined : { l, state, at: l.at as string, source: sourceOf(l.source, "systems") };
}

/** systems.cluster-nodes: `value` of `of` nodes ready. 0 of N is a true reading. */
export function readNodes(snaps: Snaps, now: Date): Reading {
  const x = light(snaps, "cluster-nodes", now);
  if (!x) return missing("systems");
  const { value, of } = x.l;
  if (!isCount(value) || !isInt(of) || (of as number) < 1 || (of as number) > 100 || (value as number) > (of as number)) return missing("systems");
  return { state: x.state, at: x.at, source: x.source, value, of };
}

/** systems.cluster-alerts: alerts firing now, with the range of the last day's samples when they are all readable. */
export function readAlerts(snaps: Snaps, now: Date): Reading {
  const x = light(snaps, "cluster-alerts", now);
  if (!x) return missing("systems");
  const value = x.l.value;
  if (!isCount(value)) return missing("systems");
  const r: Reading = { state: x.state, at: x.at, source: x.source, value };
  const spark = x.l.spark;
  if (Array.isArray(spark) && spark.length >= 2 && spark.length <= 288 && spark.every(isCount)) {
    r["hi"] = Math.max(value, ...(spark as number[]));
    r["lo"] = Math.min(value, ...(spark as number[]));
  }
  return r;
}

/** systems.cluster-flux: synced or failing. "unknown" (and anything else) is not reported. */
export function readFlux(snaps: Snaps, now: Date): Reading {
  const x = light(snaps, "cluster-flux", now);
  if (!x) return missing("systems");
  const word = x.l.value;
  const s = word === "synced" ? "ok" : word === "failing" ? "bad" : undefined;
  if (s === undefined) return missing("systems");
  const st = x.l.state;
  return { state: x.state, at: x.at, source: x.source, word, s: st === "ok" || st === "warn" || st === "bad" ? st : s };
}

const COUNTS = ["open", "held", "finished"] as const;
/** activity.queue, the row of `office`. In a fresh feed an office with no key has no lines: a true 0, 0, 0. A late feed with no key is not reported. */
export function readQueue(snaps: Snaps, office: string | null, now: Date): Reading {
  const s = feedOf(snaps, "activity");
  const q = s && isObj(s.queue) ? s.queue : undefined;
  if (!q || !office || !isOffice(office) || !isTime(q.at) || !isObj(q.offices)) return missing("agent counter");
  const state = stateAt(q.at, now);
  if (state === "missing") return missing("agent counter");
  const source = sourceOf(s?.source, "agent counter");
  const offices = q.offices as Record<string, unknown>;
  if (!Object.hasOwn(offices, office)) return state === "ok" ? { state, at: q.at as string, source, open: 0, held: 0, finished: 0 } : missing(source);
  const row = offices[office];
  if (!isObj(row) || !COUNTS.every((k) => isCount(row[k]))) return missing(source);
  return { state, at: q.at as string, source, open: row["open"], held: row["held"], finished: row["finished"] };
}

/** council.turns-by-day for `office`: a day a count, oldest first, 31 days ending today (New York). A date the feed does not list is a gap; a listed date with no key for the office is a true 0. Today is "partial": it is a lower bound until the day ends. */
export function readDays(snaps: Snaps, office: string | null, now: Date): Reading {
  const s = feedOf(snaps, "council");
  if (!s || !office || !isOffice(office) || !Array.isArray(s.days)) return missing("office runner");
  const state = stateAt(s.at, now);
  if (state === "missing") return missing("office runner");
  const source = sourceOf(s.source, "office runner");
  const today = todayIn(HOME_ZONE, now);
  const byDate = new Map<string, number | null>();
  for (const d of s.days as unknown[]) {
    if (!isObj(d) || !isDate(d.date) || d.date > today || !isCount(d.count) || !isObj(d.offices)) continue;
    const offices = d.offices as Record<string, unknown>;
    const v = Object.hasOwn(offices, office) ? (isCount(offices[office]) ? (offices[office] as number) : null) : 0;
    // two rows for one date cannot both be right: the date is not reported
    byDate.set(d.date, byDate.has(d.date) ? null : v);
  }
  if (byDate.size === 0) return missing(source);
  if (!byDate.has(today)) byDate.set(today, null);
  const dates = [...byDate.keys()].sort().slice(-WINDOW_DAYS);
  if (![...dates].some((d) => byDate.get(d) !== null)) return missing(source);
  return { state, at: s.at as string, source, days: dates.map((date) => ({ date, v: byDate.get(date) ?? null, ...(date === today ? { partial: true } : {}) })) };
}

/** incidents.recent for `office` (the item's `by`). An open incident has no `closed`. A garbled item makes the whole log not reported (the part says so). */
export function readIncidents(snaps: Snaps, office: string | null, now: Date): Reading {
  const s = feedOf(snaps, "incidents");
  if (!s || !office || !isOffice(office) || !Array.isArray(s.items)) return missing("incident log");
  const state = stateAt(s.at, now);
  if (state === "missing") return missing("incident log");
  const source = sourceOf(s.source, "incident log");
  const rows: Record<string, unknown>[] = [];
  for (const i of s.items as unknown[]) {
    if (!isObj(i) || i.by !== office) continue;
    const closed = i.closed === undefined || i.closed === null ? null : i.closed;
    if (!isStr(i.id) || !isTime(i.opened) || (closed !== null && !isTime(closed))) return missing(source);
    rows.push({ id: i.id, opened: i.opened, closed, ...(https(i.postmortem) !== undefined ? { postmortem: true } : {}), office });
  }
  return { state, at: s.at as string, source, rows };
}

// ---- the activity feed's own fields: the three counts, working now, the hours ----

const COUNT_KEYS = ["at", "waiting", "builds", "questions", "missing"];
const COUNT_NAMES = ["waiting", "builds", "questions"] as const;
/** The gate's date-time (P9): a real UTC instant with seconds, ending in Z. `counts.at` without seconds is refused by the gate, so it is refused here too. */
const GATE_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/;
type CountName = (typeof COUNT_NAMES)[number];
/** The publisher holds each count an hour (privacy), so the block is read for 90 minutes (metrics `fresh_minutes`): older is not reported, never faded. */
export const COUNTS_FRESH_MINUTES = 90;
/** The `counts` block of the activity feed (live contract, PARITY rule 23), only when it is whole and fresh: an absent, malformed (an unknown key, not an object, a `missing` that is not a list of the three names, once each), future or older-than-90-minutes `counts.at` is no block at all, never a zero, and never faded ("not reported"). Each count is then read on its own, so one bad or named-missing count leaves the others drawn. */
function counts(snaps: Snaps, now: Date): { c: Record<string, unknown>; named: ReadonlySet<CountName>; at: string; source: string } | undefined {
  const s = feedOf(snaps, "activity");
  const c = (s as Record<string, unknown> | undefined)?.counts;
  if (!s || !isObj(c) || !Object.keys(c).every((k) => COUNT_KEYS.includes(k)) || !isTime(c.at) || !GATE_INSTANT.test(c.at as string)) return undefined;
  const age = now.getTime() - Date.parse(c.at as string);
  if (age < -FUTURE_MS || age > COUNTS_FRESH_MINUTES * 60_000) return undefined;
  const m = c.missing;
  if (m !== undefined) {
    if (!Array.isArray(m) || m.length < 1 || m.length > COUNT_NAMES.length || !m.every((n) => COUNT_NAMES.includes(n as CountName)) || new Set(m).size !== m.length) return undefined;
  }
  // a count both given and named in `missing` is a contract break (the gate refuses the snapshot): no block at all
  if (m !== undefined && (m as CountName[]).some((n) => Object.hasOwn(c, n))) return undefined;
  return { c: c as Record<string, unknown>, named: new Set((m ?? []) as CountName[]), at: c.at as string, source: sourceOf(s.source, "agent counter") };
}
/** One count's raw value: given and not named in `missing` (a count both given and named makes the whole block unreadable: see counts()). */
function given(x: ReturnType<typeof counts>, name: CountName): unknown {
  return x && !x.named.has(name) && Object.hasOwn(x.c, name) ? x.c[name] : undefined;
}
/** The dial scales a page may choose for a count with no limit (the dial draws at most 100). */
export const WAITING_SCALES = [10, 20, 50, 100] as const;
/** activity.waiting-on-him: a number; the scale is the page's choice (the smallest of 10, 20, 50, 100 that holds it, else 100 with the needle pinned). 0 is a true reading only in a fresh block. */
export function readWaiting(snaps: Snaps, now: Date): Reading {
  const x = counts(snaps, now);
  const v = given(x, "waiting");
  if (!x || !isCount(v)) return missing("agent counter");
  return { state: "ok", at: x.at, source: x.source, value: v, of: WAITING_SCALES.find((k) => k > (v as number)) ?? 100 };
}
const utcDay = (t: string): string => new Date(Date.parse(t)).toISOString().slice(0, 10);
/** activity.builds-today: `used` of `limit`, for the builder's UTC day only (a `counts.at` of another UTC day than now is not reported). Used above the limit is drawn as given (the needle pinned). A limit that is not a whole number from 1 to 100000 is not reported (the gauge draws any valid one as a fraction of its face). */
export function readBuilds(snaps: Snaps, now: Date): Reading {
  const x = counts(snaps, now);
  const b = given(x, "builds");
  if (!x || !isObj(b) || !Object.keys(b).every((k) => k === "used" || k === "limit")) return missing("agent counter");
  const { used, limit } = b as Record<string, unknown>;
  if (!isCount(used) || !isInt(limit) || (limit as number) < 1 || (limit as number) > 100000) return missing("agent counter");
  // the builder's day turns at 00:00 UTC; a block from yesterday (UTC) still in the window counts a day that is over
  if (utcDay(x.at) !== utcDay(now.toISOString())) return missing("agent counter");
  return { state: "ok", at: x.at, source: x.source, value: used, of: limit };
}
/** activity.questions-this-week: a number only (a rolling 7 x 24 hours; the council's budget is three a day, so 21 is the ceiling a drawing's scale must reach). */
export function readQuestions(snaps: Snaps, now: Date): Reading {
  const x = counts(snaps, now);
  const v = given(x, "questions");
  if (!x || !isCount(v)) return missing("agent counter");
  return { state: "ok", at: x.at, source: x.source, value: v };
}

/** The sources `now.missing` may name (schema.json activity.now.missing). */
const NOW_SOURCES: readonly unknown[] = ["the laptop", "the server"];
/** activity.working-now for `office`: `now.roles[office]`. A late `now.at` is stale (the Mac asleep keeps its last count: drawn faded, saying so). An office with no key is a true 0 only when every source reported; with `now.missing` it is not reported. */
export function readWorking(snaps: Snaps, office: string | null, now: Date): Reading {
  const s = feedOf(snaps, "activity");
  const n = s && isObj(s.now) ? s.now : undefined;
  if (!n || !office || !isOffice(office) || !isTime(n.at) || !isObj(n.roles)) return missing("agent counter");
  const state = stateAt(n.at, now);
  if (state === "missing") return missing("agent counter");
  const source = sourceOf(s?.source, "agent counter");
  const roles = n.roles as Record<string, unknown>;
  // `missing` absent (the old contract) is every source reported; present, it is a silent source if it is well
  // formed, and a broken block if not: either way an office with no key is not reported, and a broken one is never read
  const silent = Object.hasOwn(n, "missing");
  const m = n.missing;
  if (silent && !(Array.isArray(m) && m.length >= 1 && m.length <= NOW_SOURCES.length && m.every((x) => NOW_SOURCES.includes(x)) && new Set(m).size === m.length)) return missing(source);
  if (!Object.hasOwn(roles, office)) return silent ? missing(source) : { state, at: n.at as string, source, value: 0 };
  return isCount(roles[office]) ? { state, at: n.at as string, source, value: roles[office] } : missing(source);
}

/** activity.peak-by-hour: the busiest count of each of the last 24 hours, oldest first, ending at the feed's current hour. An hour the feed does not list (or lists twice, or badly) is null: a gap, never 0. */
export function readCrowd(snaps: Snaps, now: Date): Reading {
  const s = feedOf(snaps, "activity");
  if (!s || !Array.isArray(s.hours)) return missing("agent counter");
  const state = stateAt(s.at, now);
  if (state === "missing") return missing("agent counter");
  const source = sourceOf(s.source, "agent counter");
  const HOUR = 3_600_000;
  const end = Math.floor(Date.parse(s.at as string) / HOUR) * HOUR;
  const byHour = new Map<number, number | null>();
  for (const h of s.hours as unknown[]) {
    if (!isObj(h) || !isTime(h.at)) continue;
    const t = Date.parse(h.at as string);
    if (t % HOUR !== 0 || t > end || t <= end - 24 * HOUR) continue;
    byHour.set(t, byHour.has(t) || !isCount(h.peak) ? null : (h.peak as number));
  }
  const samples = Array.from({ length: 24 }, (_, i) => byHour.get(end - (23 - i) * HOUR) ?? null);
  if (samples.every((v) => v === null)) return missing(source);
  return { state, at: s.at as string, source, samples };
}

/** Every reading of the metric catalogue an agent page draws, by metric id. */
export const READERS: Record<string, (snaps: Snaps, office: string | null, now: Date) => Reading> = {
  "systems.cluster-nodes": (s, _o, n) => readNodes(s, n),
  "systems.cluster-alerts": (s, _o, n) => readAlerts(s, n),
  "systems.cluster-flux": (s, _o, n) => readFlux(s, n),
  "activity.queue": (s, o, n) => readQueue(s, o, n),
  "council.turns-by-day": (s, o, n) => readDays(s, o, n),
  "incidents.recent": (s, o, n) => readIncidents(s, o, n),
  "activity.waiting-on-him": (s, _o, n) => readWaiting(s, n),
  "activity.builds-today": (s, _o, n) => readBuilds(s, n),
  "activity.questions-this-week": (s, _o, n) => readQuestions(s, n),
  "activity.working-now": (s, o, n) => readWorking(s, o, n),
  "activity.peak-by-hour": (s, _o, n) => readCrowd(s, n),
};
/** The feed each metric is read from (metrics.json `feed`). */
export const FEED_OF: Record<string, FeedName> = {
  "systems.cluster-nodes": "systems",
  "systems.cluster-alerts": "systems",
  "systems.cluster-flux": "systems",
  "activity.queue": "activity",
  "council.turns-by-day": "council",
  "incidents.recent": "incidents",
  "activity.waiting-on-him": "activity",
  "activity.builds-today": "activity",
  "activity.questions-this-week": "activity",
  "activity.working-now": "activity",
  "activity.peak-by-hour": "activity",
};
