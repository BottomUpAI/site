// The timeline as growth rings (LOOK=chart). A ring a year, the oldest in the middle; round a ring the year runs clockwise from
// January at the top; an entry is an arc from its start to its end (an entry with no end is a month, one dated only to a year
// is the year). An entry that crosses New Year is cut at it and carried on in the next ring. A year's ring is as thick as the
// lanes its entries need, so the rings thicken as the record does. Pure geometry; the component draws it.
import type { Shown } from "@bottomuplabs/ui/timeline/load";
import { formatDate } from "@bottomuplabs/ui/timeline/schema";

export type Arc = { id: string; title: string; date: string; href?: string; year: number; lane: number; from: number; to: number; approx: boolean };
export type Ring = { year: number; lanes: number; r0: number; r1: number };

/** An entry's start and end as years with a fraction (Jan 1 = 0), end exclusive. */
export function span(e: Shown): [number, number] {
  const a = e.date.year + (e.date.month === undefined ? 0 : (e.date.month - 1) / 12);
  const end = e.end;
  const b = end ? end.year + (end.month === undefined ? 1 : end.month / 12) : e.date.month === undefined ? e.date.year + 1 : a + 1 / 12;
  return [a, Math.max(b, a + 1 / 12)];
}

export function layout(entries: Shown[], opts = { hub: 10, gap: 9, max: 180, lane: 9 }) {
  if (entries.length === 0) return { arcs: [] as Arc[], rings: [] as Ring[], radius: 0 };
  const segs = new Map<number, Omit<Arc, "lane">[]>();
  for (const e of [...entries].sort((p, q) => span(p)[0] - span(q)[0])) {
    const [a, b] = span(e);
    for (let y = Math.floor(a); y < b; y++) {
      const list = segs.get(y) ?? [];
      list.push({ id: e.id, title: e.title, date: formatDate(e.date, e.end), ...(e.href ? { href: e.href } : {}), year: y, from: Math.max(a, y) - y, to: Math.min(b, y + 1) - y, approx: !!(e.date.approx || e.end?.approx) });
      segs.set(y, list);
    }
  }
  // every year from the first to the last has its ring, an empty one too: the rings count the years as the grid below does
  const known = [...segs.keys()];
  const first = Math.min(...known);
  const years = Array.from({ length: Math.max(...known) - first + 1 }, (_, i) => first + i);
  const placed = years.map((y) => {
    const ends: number[] = [];
    const arcs = (segs.get(y) ?? []).map((s) => {
      let lane = ends.findIndex((x) => x <= s.from);
      if (lane < 0) lane = ends.length;
      ends[lane] = s.to;
      return { ...s, lane };
    });
    return { y, arcs, lanes: ends.length };
  });
  // an empty year is drawn as thin as one lane, so its year label has the room a ring's label has
  const total = placed.reduce((n, p) => n + Math.max(1, p.lanes), 0);
  // a long run of years shares the room: the gaps take at most half of it
  const gap = Math.min(opts.gap, (opts.max - opts.hub) / (2 * placed.length));
  const lh = Math.max(0.5, Math.min(opts.lane, (opts.max - opts.hub - gap * placed.length) / Math.max(1, total)));
  let r = opts.hub;
  const rings = placed.map((p) => {
    const ring = { year: p.y, lanes: p.lanes, r0: r, r1: r + Math.max(1, p.lanes) * lh };
    r = ring.r1 + gap;
    return ring;
  });
  return { arcs: placed.flatMap((p) => p.arcs), rings, radius: r - gap, lane: lh };
}
