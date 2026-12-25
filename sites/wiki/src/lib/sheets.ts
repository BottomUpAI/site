// The drawer (LOOK=chart): a row for each page, with a ruler of dates shared by the whole wiki and a bead on it for each time
// the page was revised in place, several in one day stacked. Pure geometry; components/Sheets.astro draws it.
export type Bead = { x: number; y: number; date: string };
export type Axis = { from: string; to: string; days: number };

const DAY = 864e5;
const at = (date: string) => Date.parse(`${date}T00:00:00Z`);
/** The dates all the pages together span, first to last revision. */
export function axisOf(pages: { revisions: string[] }[]): Axis | undefined {
  const all = pages.flatMap((p) => p.revisions).sort();
  const from = all[0];
  const to = all.at(-1);
  return from === undefined || to === undefined ? undefined : { from, to, days: Math.round((at(to) - at(from)) / DAY) };
}

/** Beads for one page's revisions on a ruler `w` wide: left to right by date, several on one day stacked upward by `step`. */
export function beadsOf(revisions: string[], axis: Axis, w: number, pad: number, base: number, step: number): Bead[] {
  const seen = new Map<string, number>();
  return revisions.map((date) => {
    const k = seen.get(date) ?? 0;
    seen.set(date, k + 1);
    const t = axis.days === 0 ? 0.5 : Math.round((at(date) - at(axis.from)) / DAY) / axis.days;
    return { date, x: Math.round((pad + t * (w - 2 * pad)) * 10) / 10, y: base - k * step };
  });
}
