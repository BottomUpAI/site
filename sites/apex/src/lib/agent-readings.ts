// Feed to reading: pure adapters from the live snapshots (council, activity, incidents) to the readings the agent parts draw
// (packages/ui/src/agents/*). They reuse the site's own readers (readNow, hourReadings in scripts/render.ts), so home and the
// council page agree on what a feed says. A field that is malformed is left out, and a reading that cannot be made is
// undefined (the panel then hides, or the part draws "not reported"): nothing is ever turned into a zero.
// No clock is read here: `now` is a parameter.
import { ROLES } from "@bottomuplabs/ui/live/core";
import { hourReadings, isCount, isTime, type Loose, readNow, tally } from "../scripts/render.ts";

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
