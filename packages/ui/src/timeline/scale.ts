// Placing timeline entries on the calendar: a row per year, newest first, with
// a lead cell for entries dated only to their year and twelve month cells; the
// counts per month and per year that coarser rows use; and the text of an
// entry's hover card.
//
// An entry sits where it starts. Its end shows only in the card's date.
import type { Shown } from "./load.ts";
import { type Point, formatDate } from "./schema.ts";

export type YearRow = {
  year: number;
  /** Entries dated only to this year. */
  yearOnly: Shown[];
  /** Twelve months, index 0 = January: the entries starting in each. */
  months: Shown[][];
};

/** Every year from the earliest entry's to the latest's, newest first, empty
 *  years included. Entries keep their given order within a cell. */
export function yearRows(entries: Shown[]): YearRow[] {
  if (entries.length === 0) return [];
  const years = entries.map((e) => e.date.year);
  const first = Math.min(...years);
  const last = Math.max(...years);
  const rows = new Map<number, YearRow>();
  for (let year = last; year >= first; year--) rows.set(year, { year, yearOnly: [], months: Array.from({ length: 12 }, () => []) });
  for (const entry of entries) {
    const row = rows.get(entry.date.year)!;
    if (entry.date.month === undefined) row.yearOnly.push(entry);
    else row.months[entry.date.month - 1]!.push(entry);
  }
  return [...rows.values()];
}

/** "YYYY-MM", or nothing for a date known only to its year. */
export function monthKey(p: Point): string | undefined {
  return p.month === undefined ? undefined : `${p.year}-${String(p.month).padStart(2, "0")}`;
}

/** Entries starting in each month (year-only entries are in no month). */
export function monthCounts(entries: Shown[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    const key = monthKey(entry.date);
    if (key !== undefined) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** Entries starting in each year. */
export function yearCounts(entries: Shown[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const entry of entries) counts.set(entry.date.year, (counts.get(entry.date.year) ?? 0) + 1);
  return counts;
}

/** The label his words carry, wherever they show inside an agent's entry. */
export const HIS_LABEL = "✎ NATHAN";
/** After the source of an entry its keeper copied without seeing the original. */
export const UNSEEN = " · copied; original not seen";

/** What an entry's card says. The card is the compiling agent's: `label` is
 *  ◆ and its name, whoever wrote the body, since the title, tags and sources
 *  are always the agent's. `his` says the body is his words (his file), as one
 *  line of Markdown, to be marked ✎ NATHAN on its own; else it is the agent's
 *  description. */
export function cardText(e: Shown): { label: string; date: string; title: string; body: string; his: boolean; tags: string; source: string } {
  const his = e.voice === "me" && e.words !== undefined;
  return {
    label: `◆ ${e.author.toUpperCase()}`,
    date: formatDate(e.date, e.end),
    title: e.title,
    body: his ? e.words!.markdown.replace(/\s+/g, " ").trim() : e.description,
    his,
    tags: e.tags.join(" · "),
    source: e.source.map((s) => (s.detail === undefined ? s.name : `${s.name} (${s.detail})`)).join(" · ") + (e.unseen ? UNSEEN : ""),
  };
}
