// Feed to reading: pure adapters from the live snapshots (council, activity, incidents) to the readings the agent parts draw
// (packages/ui/src/agents/*). They reuse the site's own readers (readNow, hourReadings in scripts/render.ts), so home and the
// council page agree on what a feed says. A field that is malformed is left out, and a reading that cannot be made is
// undefined (the panel then hides, or the part draws "not reported"): nothing is ever turned into a zero.
// No clock is read here: `now` is a parameter.
import { CHECKS, type Check, HOME_ZONE, isStale, OFFICES, ROLES, todayIn } from "@bottomuplabs/ui/live/core";
import { clock, hourReadings, isCheck, isCount, isDate, isObj, isOffice, isStr, isTime, type Loose, readNow, tally } from "../scripts/render.ts";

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

/** `at` is the feed's own time, used only to put turns in order; `shown` is the time the page draws everywhere. */
export type Turn = { at: string; shown: string; by: string; summary: string; check: Check | undefined; x: number };

/** Today's turns (New York's day), earliest first, those the page can draw. */
export function todaysTurns(s: Loose, now: Date): Turn[] {
  const today = todayIn(HOME_ZONE, now);
  const turns: Turn[] = [];
  for (const item of list(s.today)) {
    if (!isObj(item) || !isTime(item.at) || !isOffice(item.by) || !isStr(item.summary)) continue;
    const t = new Date(item.at);
    if (todayIn(HOME_ZONE, t) !== today) continue;
    const shown = fiveMinutes(t);
    turns.push({ at: item.at, shown: shown.toISOString().replace(".000Z", "Z"), by: item.by, summary: item.summary, check: isCheck(item.check) ? (item.check as Check) : undefined, x: dayFraction(shown) });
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
    turns: { state, rows: turns.map((t) => ({ at: t.at, shown: clock(t.shown, now, false), by: t.by, text: t.summary, ...(t.check ? { check: t.check } : {}) })) },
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
  const days = [...byDate].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([date, v]) => ({ date, v }));
  if (!days.some((d) => d.v > 0)) return {};
  return { reading: { state: isStale(s.at as string, now) ? "stale" : "ok", at: s.at, days }, at: s.at as string };
}
