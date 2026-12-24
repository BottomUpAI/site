// Feed to reading: pure adapters from the live snapshots (council, activity, incidents) to the readings the agent parts draw
// (packages/ui/src/agents/*). They reuse the site's own readers (readNow, hourReadings in scripts/render.ts), so home and the
// council page agree on what a feed says. A field that is malformed is left out, and a reading that cannot be made is
// undefined (the panel then hides, or the part draws "not reported"): nothing is ever turned into a zero.
// No clock is read here: `now` is a parameter.
import { CHECKS, type Check, HOME_ZONE, isStale, OFFICES, ROLES, todayIn } from "@bottomuplabs/ui/live/core";
import { clock, daysBefore, https, hourReadings, isCheck, isCount, isDate, isObj, isOffice, isStr, isTime, type Loose, monthDay, readNow, tally } from "../scripts/render.ts";

export type Reading = Record<string, unknown>;

const HOUR = new Intl.DateTimeFormat("en-GB", { timeZone: "America/New_York", hour: "2-digit", hourCycle: "h23" });
/** The New York hour of an instant, as "16h". */
export const hourLabel = (at: string): string => `${Number(HOUR.format(new Date(at)))}h`;

/** The page's "now" panel: the big figure, the roles on now, and the hall of the hours the feed lists. */
export function nowReadings(s: Loose | undefined, now: Date): { big?: Reading; onwatch?: Reading; hall?: Reading; at?: string } {
  if (!s) return {};
  const { at, total, roles, notes, partial, silent } = readNow(s, now);
  const state = silent ? "stale" : "ok";
  const out: { big?: Reading; onwatch?: Reading; hall?: Reading; at?: string } = {};
  if (at !== undefined && isCount(total)) {
    // A silent source is never a zero: with one named, nobody is reported working.
    out.big = total === 0 && partial ? { state, words: "none reported working", notes } : { state, n: total, unit: total === 1 ? "agent working now" : "agents working now", notes };
    const items = tally(ROLES, roles).map(([label, n]) => ({ label, n }));
    if (items.length > 0 && !(total === 0 && partial)) out.onwatch = { state, items, total: { label: "all together", n: total } };
  }
  const hours = hourReadings(s, now);
  if (hours.length > 0) {
    // The last window is "now" when its hour holds the count's own time: it is this hour so far.
    const last = hours[hours.length - 1]!;
    const lamp = at !== undefined && Date.parse(last.at) <= Date.parse(at) && Date.parse(at) < Date.parse(last.at) + 3_600_000;
    out.hall = {
      state,
      lamp,
      windows: hours.slice(-24).map((h, i, all) => ({ v: h.reported ? h.n : null, label: lamp && i === all.length - 1 ? "now" : hourLabel(h.at), name: h.name, card: h.text })),
    };
  }
  const when = at ?? (isTime(s.at) ? s.at : undefined);
  if (when !== undefined) out.at = when;
  return out;
}

// --- today: the turns -------------------------------------------------------------------------------------------

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const ny = () => new Intl.DateTimeFormat("en-US", { timeZone: HOME_ZONE, hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23" });
let hms: Intl.DateTimeFormat | undefined;

/** Where a time falls in its New York day, 0 (midnight) to just under 1, by the wall clock. A day with a daylight-saving change is
 *  23 or 25 hours long, but its axis is still 0 to 24 on the wall: in the autumn hour that repeats, both readings of 01:30 land together. */
export function dayFraction(at: Date): number {
  hms ??= ny();
  const p = Object.fromEntries(hms.formatToParts(at).map((x) => [x.type, Number(x.value)])) as Record<string, number>;
  return ((p["hour"]! % 24) * 3600 + p["minute"]! * 60 + p["second"]!) / 86400;
}

/** A turn's time as the page draws it: floored to five minutes (never nearest: a turn is never drawn in the future or past midnight). */
export function fiveMinutes(at: Date): Date {
  const STEP = 5 * 60_000;
  return new Date(Math.floor(at.getTime() / STEP) * STEP);
}

/** A turn's words as the page draws them: never longer than this, so one long summary is clipped, not a reason to drop the log. */
export const SUMMARY_MAX = 300;
const clip = (s: string, max = SUMMARY_MAX): string => (s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`);

/** `at` is the feed's own time, used only to put turns in order; `shown` is the time the page draws everywhere. */
export type Turn = { at: string; shown: string; by: string; summary: string; check: Check | undefined; x: number };

/** Today's turns (New York's day), earliest first, those the page can draw. */
export function todaysTurns(s: Loose, now: Date): Turn[] {
  const today = todayIn(HOME_ZONE, now);
  const turns: Turn[] = [];
  for (const item of list(s.today)) {
    if (!isObj(item) || !isTime(item.at) || !isOffice(item.by) || !isStr(item.summary) || item.summary.trim() === "") continue;
    const t = new Date(item.at);
    if (todayIn(HOME_ZONE, t) !== today) continue;
    const shown = fiveMinutes(t);
    turns.push({ at: item.at, shown: shown.toISOString().replace(".000Z", "Z"), by: item.by, summary: clip(item.summary.trim()), check: isCheck(item.check) ? (item.check as Check) : undefined, x: dayFraction(shown) });
  }
  return turns.map((t, i) => [t, i] as const).sort((a, b) => Date.parse(a[0].at) - Date.parse(b[0].at) || a[1] - b[1]).map(([t]) => t);
}

/** The council feed's turns today: the lanes (a lane for each office with a turn), the log, the tally of checks (only if some turn has one). */
export function todayReadings(s: Loose | undefined, now: Date): { lanes?: Reading; turns?: Reading; checks?: Reading; at?: string } {
  if (!s) return {};
  const turns = todaysTurns(s, now);
  if (turns.length === 0) return {};
  const state = isStale(s.at as string, now) ? "stale" : "ok";
  const old = state === "stale";
  const lanes = OFFICES.filter((o) => turns.some((t) => t.by === o)).map((office) => ({
    label: office,
    turns: turns.filter((t) => t.by === office).map((t) => {
      const when = clock(t.shown, now, false);
      return {
        x: t.x,
        name: `${office}, ${when}: ${t.summary}${t.check ? `, ${t.check}` : ""}`,
        card: `${office} · ${when} · ${t.summary}${t.check ? ` · ${t.check}` : ""}${old ? ` · ${clock(s.at as string, now)}` : ""}`,
      };
    }),
  }));
  const out: { lanes?: Reading; turns?: Reading; checks?: Reading; at?: string } = {
    lanes: { state, lanes, ...(todayIn(HOME_ZONE, now) === todayIn(HOME_ZONE, new Date(s.at as string)) ? { nowX: dayFraction(now) } : {}) },
    turns: { state, rows: turns.map((t) => ({ at: t.shown, shown: clock(t.shown, now, false), by: t.by, text: t.summary, ...(t.check ? { check: t.check } : {}) })) },
    at: s.at as string,
  };
  const checked = turns.filter((t) => t.check !== undefined);
  if (checked.length > 0) out.checks = { state, items: CHECKS.map((check) => ({ label: check, n: checked.filter((t) => t.check === check).length })) };
  return out;
}

// --- offices: the days --------------------------------------------------------------------------------------------

/** The council feed's days as an almanac reading: one count a day, all offices together, ascending by date. A day that is not a real date,
 *  is after New York's today, or has no readable count is no day (its tile is hatched, "not reported", never 0); a date listed twice
 *  keeps the last. With no day that has any action, nothing (an all-zero listing is not a reading worth a page). */
export function officesReading(s: Loose | undefined, now: Date): { reading?: Reading; at?: string } {
  if (!s) return {};
  const today = todayIn(HOME_ZONE, now);
  const byDate = new Map<string, number>();
  for (const d of list(s.days)) if (isObj(d) && isDate(d.date) && d.date <= today && isCount(d.count) && isObj(d.offices)) byDate.set(d.date, d.count);
  // The newest 400 days at most (the almanac's own cap): a longer listing is cut at the old end, not dropped.
  const days = [...byDate].sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(-400).map(([date, v]) => ({ date, v }));
  if (!days.some((d) => d.v > 0)) return {};
  return { reading: { state: isStale(s.at as string, now) ? "stale" : "ok", at: s.at, days }, at: s.at as string };
}

// --- queue: by office, and by day --------------------------------------------------------------------------------------

/** The days a grid covers: the last `max` calendar days up to the newest the snapshot lists, oldest first, including days in between it
 *  doesn't list. */
export function dayWindow(dates: string[], max = 31): string[] {
  if (dates.length === 0) return [];
  const sorted = [...dates].sort();
  const end = sorted[sorted.length - 1]!;
  const out: string[] = [];
  for (let back = 0; back < max; back++) {
    const d = daysBefore(end, back);
    if (d < sorted[0]!) break;
    out.unshift(d);
  }
  return out;
}

const QUEUE = ["open", "held", "finished"] as const;
type Counts = Record<(typeof QUEUE)[number], number>;
const counts = (v: unknown): Counts | undefined => (isObj(v) && QUEUE.every((k) => isCount(v[k])) ? (v as unknown as Counts) : undefined);
const sumOf = (c: Counts) => c.open + c.held + c.finished;

/** The activity feed's queue: a row for each office with a count (open, held, finished all counts, and some work), the total, and the
 *  days of filed and finished (sorted by date, the last of a date wins, a day the feed lacks is a gap, never a zero). The queue has its own time. */
export function queueReadings(s: Loose | undefined, now: Date): { ledger?: Reading; flow?: Reading; at?: string } {
  const q = s && isObj(s.queue) && isTime(s.queue.at) ? s.queue : undefined;
  if (!s || !q) return {};
  const state = isStale(q.at as string, now) ? "stale" : "ok";
  const out: { ledger?: Reading; flow?: Reading; at?: string } = { at: q.at as string };
  const offices = isObj(q.offices) ? (q.offices as Record<string, unknown>) : {};
  const rows = OFFICES.flatMap((o) => {
    const c = Object.hasOwn(offices, o) ? counts(offices[o]) : undefined;
    return c && sumOf(c) > 0 ? [{ label: o, open: c.open, held: c.held, finished: c.finished }] : [];
  });
  const totals = counts(q);
  const total = totals && sumOf(totals) > 0 ? { open: totals.open, held: totals.held, finished: totals.finished } : undefined;
  if (rows.length > 0 || total) out.ledger = { state, rows, ...(total ? { total } : {}) };
  const byDate = new Map<string, { filed: number; finished: number }>();
  for (const d of list(q.days)) if (isObj(d) && isDate(d.date) && d.date <= todayIn(HOME_ZONE, now) && isCount(d.filed) && isCount(d.finished)) byDate.set(d.date, { filed: d.filed, finished: d.finished });
  const dates = dayWindow([...byDate.keys()]);
  if (dates.length >= 2) out.flow = { state, days: dates.map((date) => ({ label: monthDay(date), ...(byDate.get(date) ?? { filed: null, finished: null }) })) };
  return out;
}

// --- incidents ---------------------------------------------------------------------------------------------------------

const DAY_MS = 86_400_000;
/** An incident axis never covers more than this many days: older incidents are pinned to its left edge and say so, so one old incident
 *  can't squeeze the rest. */
export const MAX_SPAN_DAYS = 400;
/** An incident time later than the snapshot by more than this is not a reading of anything that happened. */
export const FUTURE_SLACK_MS = 5 * 60_000;

/** A position along a span, 0 to 1, clamped. */
export const along = (t: number, from: number, to: number) => (to <= from ? 0 : Math.min(1, Math.max(0, (t - from) / (to - from))));

/** The span an incident axis covers: from the earliest opening (or 30 days before its end, if that is earlier) to the snapshot's time or the
 *  latest incident time, whichever is later. */
export function incidentSpan(opened: number[], closed: number[], at: number, minDays = 30, maxDays = MAX_SPAN_DAYS): [number, number] {
  const end = Math.max(at, ...opened, ...closed);
  return [Math.max(end - maxDays * DAY_MS, Math.min(end - minDays * DAY_MS, ...opened)), end];
}

/** The incidents feed: the feed's own open and closed numbers (the items are only the recent ones), and the log of the items with their place
 *  on one axis. Only an absent or null `closed` means open; any other value that is not a time is garbled, and a closing before its opening
 *  cannot be drawn as a bar: both say so and have none. A postmortem is a link only for an allowed https host. */
export function incidentsReadings(s: Loose | undefined, now: Date): { log?: Reading; counts?: Reading; at?: string } {
  type Inc = { id: string; by: string; opened: number; closed: number | undefined; openedAt: string; closedAt: string | undefined; href: string | undefined; garbled: boolean };
  let incs: Inc[] = [];
  for (const item of list(s?.items)) {
    if (!isObj(item) || !isStr(item.id) || item.id.trim() === "" || item.id.length > 120 || !isTime(item.opened) || !isOffice(item.by)) continue;
    const absent = item.closed === undefined || item.closed === null;
    const closedAt = isTime(item.closed) ? item.closed : undefined;
    incs.push({ id: item.id, by: item.by, opened: Date.parse(item.opened), closed: closedAt === undefined ? undefined : Date.parse(closedAt), openedAt: item.opened, closedAt, href: https(item.postmortem), garbled: !absent && closedAt === undefined });
  }
  // At most the newest 100 (the log's own cap): the rest are cut, one by one, never the whole log.
  incs = incs.sort((a, b) => a.opened - b.opened).slice(-100);
  if (!s) return {};
  const state = isStale(s.at as string, now) ? "stale" : "ok";
  const chips = ([["open", s.open, "open"], ["closed", s.closed, "closed in 90 days"]] as const).flatMap(([, n, label]) => (isCount(n) ? [{ label, n }] : []));
  if (incs.length === 0) {
    // A feed that lists no incident at all, is fresh and does not itself count any says so, with its own counts. Anything else
    // (stale, items that are there but unreadable, a count above zero) is not "none on record": the panel keeps what it can read.
    const none = !Array.isArray(s.items) || s.items.length > 0 || state !== "ok" || chips.some((c) => c.n > 0) ? undefined : true;
    if (none === undefined && chips.length === 0) return {};
    const to = Date.parse(s.at as string);
    return {
      ...(none ? { log: { state, at: s.at, from: monthDay(todayIn(HOME_ZONE, new Date(to - 30 * DAY_MS))), to: s.at, items: [] } } : {}),
      ...(chips.length > 0 ? { counts: { state, items: chips } } : {}),
      at: s.at as string,
    };
  }
  // A time more than FUTURE_SLACK_MS after the snapshot cannot have happened: it is unreadable, drawn as such, and never stretches the axis.
  const horizon = Date.parse(s.at as string) + FUTURE_SLACK_MS;
  const unreadable = (i: Inc) => i.garbled || (i.closed !== undefined && i.closed < i.opened) || i.opened > horizon || (i.closed !== undefined && i.closed > horizon);
  const [start, end] = incidentSpan(incs.flatMap((i) => (i.opened > horizon ? [] : [i.opened])), incs.flatMap((i) => (i.closed === undefined || unreadable(i) ? [] : [i.closed])), Date.parse(s.at as string));
  const items = incs.map((i) => {
    const bad = unreadable(i);
    const x0 = along(i.opened, start, end);
    const x1 = bad ? x0 : i.closed === undefined ? 1 : along(i.closed, start, end);
    const early = i.opened < start || (!bad && i.closed !== undefined && i.closed < start);
    return {
      id: i.id, by: i.by, opened: i.openedAt, closed: i.closedAt ?? null, x0, x1,
      ...(bad ? { bad: i.garbled ? "garbled" : i.opened > horizon || (i.closed !== undefined && i.closed > horizon) ? "future" : "backwards" } : {}),
      ...(early ? { early: true } : {}),
      ...(i.href ? { href: i.href } : {}),
    };
  });
  return {
    log: { state, at: s.at, from: monthDay(todayIn(HOME_ZONE, new Date(start))), to: new Date(end).toISOString(), items },
    ...(chips.length > 0 ? { counts: { state, items: chips } } : {}),
    at: s.at as string,
  };
}
