// The climb (LOOK=chart): every day's MathAcademy XP added up, first record to last, as one line on a 360 by 200 board.
// Pure geometry from the day records; the page draws it (components/Climb.astro). A day with no record adds nothing and
// is never a zero: a run of fourteen days or more with no record is a hatched band. Posts are flags on the line.
import type { Day } from "@bottomuplabs/ui/days";

/** The posts as the climb takes them: a title with no inline marks. */
export const flagsOf = (posts: { date: string; title: string; url: string }[]) =>
  posts.map(({ date, title, url }) => ({ date, title: title.replace(/[*_`]/g, ""), url }));

// `top` leaves room above the line's highest point for a flag (32 tall) raised one step (14), so no flag is cut by the board's edge.
export const BOARD = { w: 360, h: 200, left: 12, right: 348, base: 168, top: 48 };
/** How far a flag reaches above the point it stands on, unraised: pole and pennant (components/Climb.astro). */
export const FLAG = 32;
/** The fewest days with no record in a row that are drawn as a band. */
export const GAP_FROM = 14;

export type Flag = { date: string; x: number; y: number; title: string; url: string; lift: number; n: number };
export type Climb = {
  total: number;
  days: number;
  records: number;
  first: string;
  last: string;
  /** The SVG path of the line, flat across a stretch with no record. */
  path: string;
  gaps: { x: number; w: number; days: number }[];
  longest: { x: number; days: number } | undefined;
  best: { date: string; xp: number; x: number; y: number } | undefined;
  flags: Flag[];
  /** Where each year begins on the axis (not the first). */
  years: { year: string; x: number }[];
  /** The day pinned, if any: its x and y, and what had been added up by the end of it. */
  pin: { date: string; x: number; y: number; so_far: number; xp: number } | undefined;
};

const DAY = 864e5;
const at = (date: string) => Date.parse(`${date}T00:00:00Z`);
const f = (n: number) => String(Math.round(n * 10) / 10);

export function climb(days: Day[], posts: { date: string; title: string; url: string }[], pinned?: string): Climb | undefined {
  const first = days[0]?.date;
  const last = days.at(-1)?.date;
  if (first === undefined || last === undefined) return undefined;
  const span = Math.round((at(last) - at(first)) / DAY) + 1;
  const xp = new Map(days.map((d) => [d.date, d.mathacademy?.xp ?? 0]));
  const total = [...xp.values()].reduce((a, b) => a + b, 0);
  const X = (i: number) => BOARD.left + (span === 1 ? 0 : (i / (span - 1)) * (BOARD.right - BOARD.left));
  const Y = (v: number) => BOARD.base - (total === 0 ? 0 : (v / total) * (BOARD.base - BOARD.top));
  const dayAt = (i: number) => new Date(at(first) + i * DAY).toISOString().slice(0, 10);
  const index = (date: string) => Math.round((at(date) - at(first)) / DAY);

  let sum = 0;
  const sums: number[] = [];
  let path = "";
  const gaps: Climb["gaps"] = [];
  let run = 0;
  let best: Climb["best"];
  for (let i = 0; i < span; i++) {
    const date = dayAt(i);
    const has = xp.has(date);
    sum += xp.get(date) ?? 0;
    sums.push(sum);
    if (has) {
      if (run >= GAP_FROM) gaps.push({ x: X(i - run), w: X(i - 1) - X(i - run), days: run });
      if (run > 1) path += `H${f(X(i - 1))}`;
      path += `${path === "" ? "M" : "L"}${f(X(i))} ${f(Y(sum))}`;
      const got = xp.get(date) ?? 0;
      if (got > (best?.xp ?? 0)) best = { date, xp: got, x: X(i), y: Y(sum) };
      run = 0;
    } else run++;
  }
  const longest = gaps.reduce<Climb["longest"]>((m, g) => (m === undefined || g.days > m.days ? { x: g.x, days: g.days } : m), undefined);
  const flags = posts
    .filter((p) => p.date >= first && p.date <= last)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((p) => ({ date: p.date, x: X(index(p.date)), y: Y(sums[index(p.date)] ?? 0), title: p.title, url: p.url, lift: 0, n: 0 }));
  // Flags too close to stand side by side are raised, each a step above the one before.
  flags.forEach((fl, i) => {
    // the list numbers every post, newest first, so a flag takes its post's place in that list, not among the flags
    fl.n = posts.filter((p) => p.date >= fl.date).length;
    const before = flags[i - 1];
    if (before !== undefined && fl.x - before.x < 14) fl.lift = Math.min(before.lift + 14, 42);
  });
  // Never past the board's top edge: a run of close flags with too little room above them for full steps shares out the room it has,
  // in even steps, so no two of them stand on the same spot.
  for (let a = 0; a < flags.length; ) {
    let b = a + 1;
    while (b < flags.length && flags[b]!.x - flags[b - 1]!.x < 14) b++;
    const run = flags.slice(a, b);
    if (run.some((fl) => fl.lift > fl.y - FLAG - 1)) {
      const room = Math.max(0, Math.min(42, ...run.map((fl) => fl.y - FLAG - 1)));
      const step = Math.min(14, room / (run.length - 1));
      run.forEach((fl, j) => (fl.lift = Math.round(j * step * 10) / 10));
    }
    a = b;
  }
  const years: Climb["years"] = [];
  for (let y = Number(first.slice(0, 4)) + 1; `${y}-01-01` <= last; y++) years.push({ year: String(y), x: X(index(`${y}-01-01`)) });
  const pin =
    pinned !== undefined && pinned >= first && pinned <= last
      ? { date: pinned, x: X(index(pinned)), y: Y(sums[index(pinned)] ?? 0), so_far: sums[index(pinned)] ?? 0, xp: xp.get(pinned) ?? 0 }
      : undefined;
  return { total, days: span, records: days.length, first, last, path, gaps, longest, best, flags, years, pin };
}
