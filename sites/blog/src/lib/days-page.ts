// What the days page (pages/days/) draws, worked out from the day records and the index: the months as calendars, the
// weeks as lanes of the kinds of work, and each month's count of days per kind. Plain geometry and counts; no new data.
import { type Day, type DayIndex, GROUPS, squareClasses } from "@bottomuplabs/ui/days";

export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The mosaic's cells in the order they sit in a square, left to right, top to bottom (days.css), with the short name the table's heads use. */
export const KEY = [
  { letter: "m", label: "MathAcademy", short: "Ma" },
  { letter: "n", label: "Notebooks", short: "No" },
  { letter: "c", label: "Cards", short: "Ca" },
  { letter: "s", label: "System design", short: "Sy" },
  { letter: "q", label: "Questions", short: "Qu" },
  { letter: "e", label: "Reading", short: "Re" },
  { letter: "r", label: "Rowing", short: "Ro" },
] as const;
if (KEY.some((k) => !GROUPS.some((g) => g.letter === k.letter && g.label === k.label))) throw new Error("days-page KEY drifted from the days' GROUPS");

const utc = (date: string) => new Date(`${date}T00:00:00Z`);
const next = (date: string) => new Date(utc(date).getTime() + 86_400_000).toISOString().slice(0, 10);
/** Whether a square's classes show something of this kind. */
const has = (classes: string[], letter: string) => classes.some((c) => c.length === 2 && c[0] === letter && c[1] !== "0");

export type Cell = { date: string; n: number; day: Day | undefined; classes: string[] };
export type Month = { key: string; year: string; name: string; pad: number; cells: Cell[]; records: number; kinds: Record<string, number> };

/** Every month from the first record to the last, oldest first: its days, how many have a record and how many days held each kind. */
export function months(days: Day[], index: DayIndex): Month[] {
  const first = days[0]?.date;
  const last = days.at(-1)?.date;
  if (first === undefined || last === undefined) return [];
  const byDate = new Map(days.map((day) => [day.date, day]));
  const posts = new Set(index.posts);
  const out: Month[] = [];
  for (let date = first; date <= last; date = next(date)) {
    const key = date.slice(0, 7);
    if (out.at(-1)?.key !== key) out.push({ key, year: key.slice(0, 4), name: MONTH_NAMES[Number(key.slice(5)) - 1]!, pad: utc(date).getUTCDay(), cells: [], records: 0, kinds: {} });
    const month = out.at(-1)!;
    const day = byDate.get(date);
    // The zero levels and `a0` style nothing: left out, they are most of a quiet day's markup.
    const classes = squareClasses(date, index, posts.has(date)).filter((c) => !/^([mncsqre]0|a0)$/.test(c));
    month.cells.push({ date, n: Number(date.slice(8)), day, classes });
    if (day !== undefined) month.records += 1;
    for (const { letter } of KEY) if (has(classes, letter)) month.kinds[letter] = (month.kinds[letter] ?? 0) + 1;
  }
  return out;
}

/** How many days of each week (Sunday to Saturday, oldest first) held each kind, and where each month begins. */
export function lanes(months: Month[]): { weeks: number; lanes: { letter: string; label: string; counts: number[] }[]; ticks: { at: number; text: string; year?: string }[] } {
  const cells = months.flatMap((m) => m.cells);
  const first = cells[0] === undefined ? 0 : utc(cells[0].date).getUTCDay();
  const weeks = Math.ceil((cells.length + first) / 7);
  const counts = KEY.map(() => Array.from({ length: weeks }, () => 0));
  const ticks: { at: number; text: string; year?: string }[] = [];
  cells.forEach((cell, i) => {
    const week = Math.floor((i + first) / 7);
    KEY.forEach(({ letter }, k) => {
      if (has(cell.classes, letter)) counts[k]![week]! += 1;
    });
    // Each month's letter; the year under the first and under every January.
    if (cell.n === 1) ticks.push({ at: week, text: MONTH_NAMES[Number(cell.date.slice(5, 7)) - 1]![0]!, ...(cell.date.slice(5, 7) === "01" || ticks.length === 0 ? { year: cell.date.slice(0, 4) } : {}) });
  });
  // A record that starts mid-month gets its month at the left edge too, so the axis begins where the bars do, unless the
  // next month's tick is too near to leave room for it (an eighth of the width, and two weeks at the least).
  const start = cells[0];
  if (start !== undefined && start.n !== 1 && (ticks[0]?.at ?? weeks) >= Math.max(2, weeks / 8)) {
    ticks.unshift({ at: 0, text: MONTH_NAMES[Number(start.date.slice(5, 7)) - 1]![0]!, year: start.date.slice(0, 4) });
    const second = ticks[1];
    // the year once: a January tick that follows is in the next year and keeps its own
    if (second?.year === start.date.slice(0, 4)) delete second.year;
  }
  return { weeks, lanes: KEY.map((k, i) => ({ ...k, counts: counts[i]! })), ticks };
}
