// The drawer (LOOK=chart): each page is a sheet, and each time it was revised in place is another sheet under it. Every
// sheet carries a ruler of dates shared by the whole wiki, so the beads on it say when. Pure geometry; components/Sheets.astro draws it.
export type Bead = { x: number; y: number; date: string };
export type Axis = { from: string; to: string; days: number };

/** A drawer, or a page's ruler of dates, is drawn only for more than this many revisions: fewer is not a history. */
export const HISTORY_FROM = 5;

const DAY = 864e5;
const at = (date: string) => Date.parse(`${date}T00:00:00Z`);
/** The dates all the pages together span, first to last revision. */
export function axisOf(pages: { revisions: string[] }[]): Axis | undefined {
  const all = pages.flatMap((p) => p.revisions).sort();
  const from = all[0];
  const to = all.at(-1);
  return from === undefined || to === undefined ? undefined : { from, to, days: Math.round((at(to) - at(from)) / DAY) };
}

/** Beads for one page's revisions on a ruler `w` wide: left to right by date, several on one day stacked upward by `step`, squeezed to stay above the top edge. */
export function beadsOf(revisions: string[], axis: Axis, w: number, pad: number, base: number, step: number): Bead[] {
  const seen = new Map<string, number>();
  const per = new Map<string, number>();
  for (const d of revisions) per.set(d, (per.get(d) ?? 0) + 1);
  return revisions.map((date) => {
    const k = seen.get(date) ?? 0;
    seen.set(date, k + 1);
    const t = axis.days === 0 ? 0.5 : Math.round((at(date) - at(axis.from)) / DAY) / axis.days;
    return { date, x: Math.round((pad + t * (w - 2 * pad)) * 10) / 10, y: base - k * Math.min(step, (base - 4) / Math.max(1, (per.get(date) ?? 1) - 1)) };
  });
}

/** The edge of the stack: a strip of shadow, 3px deep, per sheet under the top one (at most `max`), alternating edge and paper. */
export function stackShadow(revisions: number, max = 6): string {
  const under = Math.min(Math.max(revisions - 1, 0), max);
  return Array.from({ length: under }, (_, i) => `${(i + 1) * 3}px ${(i + 1) * 3}px 0 0 var(--${i % 2 === 0 ? "plate-edge" : "sheet-under"})`).join(",") || "none";
}
