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
const FUTURE_MS = 60_000;
export const WINDOW_DAYS = 31;

/** The feed's source name if it is one the contract allows, else the fallback. */
const sourceOf = (s: unknown, fallback: string): string => (isStr(s) && SOURCE.test(s) ? s : fallback);
const missing = (source: string, extra: Record<string, unknown> = {}): Reading => ({ state: "missing", at: null, source, ...extra });
/** ok or stale from the time; a time in the future is not a reading at all. */
function stateAt(at: unknown, now: Date): State {
  if (!isTime(at)) return "missing";
  if (Date.parse(at) - now.getTime() > FUTURE_MS) return "missing";
  return isStale(at, now) ? "stale" : "ok";
}
const feedOf = (snaps: Snaps, feed: FeedName): Loose | undefined => {
  const s = snaps[feed] as unknown;
  return isObj(s) && s.version === 1 && s.feed === feed && isTime(s.at) ? (s as Loose) : undefined;
};
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** A light of the systems feed, if it is there and readable at all. */
function light(snaps: Snaps, id: string, now: Date): { l: Record<string, unknown>; state: State; at: string; source: string } | undefined {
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

/** Every reading of the metric catalogue an agent page draws, by metric id. */
export const READERS: Record<string, (snaps: Snaps, office: string | null, now: Date) => Reading> = {
  "systems.cluster-nodes": (s, _o, n) => readNodes(s, n),
  "systems.cluster-alerts": (s, _o, n) => readAlerts(s, n),
  "systems.cluster-flux": (s, _o, n) => readFlux(s, n),
  "activity.queue": (s, o, n) => readQueue(s, o, n),
  "council.turns-by-day": (s, o, n) => readDays(s, o, n),
  "incidents.recent": (s, o, n) => readIncidents(s, o, n),
};
/** The feed each metric is read from (metrics.json `feed`). */
export const FEED_OF: Record<string, FeedName> = {
  "systems.cluster-nodes": "systems",
  "systems.cluster-alerts": "systems",
  "systems.cluster-flux": "systems",
  "activity.queue": "activity",
  "council.turns-by-day": "council",
  "incidents.recent": "incidents",
};
