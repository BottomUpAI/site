// The heartbeat: every card as a pulse at each of its real reviews.
//
// Drawn from the stream alone (src/lib/learning.ts). Nothing here invents a
// beat: a card pulses only where the feed has a review of it, it appears only
// where the feed says it was added, and its resting color is the state its
// latest event left. A day's events are spaced evenly through that day in the
// order they happened, because the feed carries days, not times of day.
import { GRADES, type Card, type Learning, STATES, type State, type Subject, daysBetween } from "./learning";

/** What happened, in the compact form the page's script reads. */
export const ADDED = 0;
export const OVERDUE = 5;
/** 1 to 4 are reviews: again, hard, good, easy. */
export const gradeCode = (g: (typeof GRADES)[number]) => GRADES.indexOf(g) + 1;

/** [day index, dot index, what, state index after (or -1)] */
export type Beat = [number, number, number, number];

export type Field = { subject: Subject; cards: Card[]; reviewed: number };

export type Heartbeat = {
  days: string[];
  fields: Field[];
  /** Subjects whose cards have no review yet. */
  quiet: Subject[];
  beats: Beat[];
};

/**
 * The fields, one per subject with reviews, each card a dot in the order the
 * cards were first reviewed (cards waiting for a first review come last), and
 * every card event in stream order, indexed by dot.
 */
export function heartbeat(L: Learning): Heartbeat {
  const days = L.days;
  const fields: Field[] = [];
  const quiet: Subject[] = [];
  // Plain code-point order: locale collation would put the "~" (never reviewed) before the digits.
  const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const order = (a: Card, b: Card) => cmp(a.first ?? "~", b.first ?? "~") || cmp(a.added ?? "", b.added ?? "") || cmp(a.id, b.id);
  for (const subject of L.subjects) {
    const cards = L.cardsOf((c) => c.subject === subject.id && !c.suspended && c.added !== undefined).sort(order);
    const reviewed = cards.filter((c) => c.first).length;
    if (reviewed === 0) quiet.push(subject);
    else fields.push({ subject, cards, reviewed });
  }
  const dot = new Map<string, number>();
  for (const f of fields) for (const c of f.cards) dot.set(c.id, dot.size);
  const at = (day: string) => Math.max(0, Math.min(days.length - 1, daysBetween(days[0] ?? day, day)));
  const beats: Beat[] = [];
  for (const e of L.stream.events) {
    if (!("card" in e)) continue;
    const i = dot.get(e.card);
    if (i === undefined || days.length === 0) continue;
    if (e.event === "added") beats.push([at(e.day), i, ADDED, -1]);
    else if (e.event === "review") beats.push([at(e.day), i, gradeCode(e.grade), STATES.indexOf(e.state)]);
    else if (e.event === "overdue") beats.push([at(e.day), i, OVERDUE, STATES.indexOf("overdue")]);
  }
  return { days, fields, quiet, beats };
}

export type Tick = { x: number; row: number; grade: (typeof GRADES)[number] };

/**
 * The still heartbeat of a field: one row per reviewed card, one tick per
 * review at its day. Several reviews of a card in one day share that day's
 * width in the order they happened, so a card that struggled shows as a burst.
 */
export function raster(L: Learning, cards: Card[], width: number): { ticks: Tick[]; rows: number; dayWidth: number } {
  const days = L.days;
  const dayWidth = days.length ? width / days.length : width;
  const ticks: Tick[] = [];
  const reviewed = cards.filter((c) => c.first);
  reviewed.forEach((c, row) => {
    const reviews = L.reviewsOf.get(c.id) ?? [];
    const perDay = new Map<string, number>();
    for (const r of reviews) perDay.set(r.day, (perDay.get(r.day) ?? 0) + 1);
    const seen = new Map<string, number>();
    for (const r of reviews) {
      const k = seen.get(r.day) ?? 0;
      seen.set(r.day, k + 1);
      const n = perDay.get(r.day) ?? 1;
      const x = (daysBetween(days[0] ?? r.day, r.day) + (k + 0.5) / n) * dayWidth;
      ticks.push({ x, row, grade: r.grade });
    }
  });
  return { ticks, rows: reviewed.length, dayWidth };
}

/** Per week (ending on the feed's last day, newest last): reviews, misses and cards reviewed. */
export function weeks(L: Learning, cards: Card[]): { from: string; to: string; reviews: number; misses: number; cards: number }[] {
  const days = L.days;
  if (days.length === 0) return [];
  const last = days.length - 1;
  const count = Math.ceil(days.length / 7);
  const out = Array.from({ length: count }, (_, w) => {
    const toIdx = last - (count - 1 - w) * 7;
    return { from: days[Math.max(0, toIdx - 6)]!, to: days[toIdx]!, reviews: 0, misses: 0, cards: new Set<string>() };
  });
  for (const c of cards) {
    for (const r of L.reviewsOf.get(c.id) ?? []) {
      const w = count - 1 - Math.floor((last - daysBetween(days[0]!, r.day)) / 7);
      const b = out[w];
      if (!b) continue;
      b.reviews += 1;
      if (r.grade === "again") b.misses += 1;
      b.cards.add(c.id);
    }
  }
  return out.map((b) => ({ ...b, cards: b.cards.size }));
}

/** How many of the field's cards are in each state now (cards not yet reviewed are waiting). */
export function fieldCounts(cards: Card[]): Record<State | "waiting", number> {
  const out = { missed: 0, learning: 0, rebuilt: 0, settled: 0, overdue: 0, waiting: 0 };
  for (const c of cards) out[c.state ?? "waiting"] += 1;
  return out;
}
