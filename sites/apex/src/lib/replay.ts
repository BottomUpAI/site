// The replay's clock and record, as pure functions the page's script runs and
// the unit tests pin. No imports: this file is bundled for the browser.
//
// Time t is measured in days from the first day of the record: day d runs
// from t = d to t = d + 1, so "the end of day d" is t = d + 1.

/** [day index, dot index, what (0 added, 1-4 again/hard/good/easy, 5 overdue), state index after or -1] */
export type Beat = [number, number, number, number];

/** When each beat falls: its day, plus its place among that day's beats (spaced evenly, in stream order). */
export function beatTimes(beats: Beat[]): number[] {
  const perDay = new Map<number, number>();
  for (const b of beats) perDay.set(b[0], (perDay.get(b[0]) ?? 0) + 1);
  const seen = new Map<number, number>();
  return beats.map((b) => {
    const k = seen.get(b[0]) ?? 0;
    seen.set(b[0], k + 1);
    return b[0] + (k + 0.5) / (perDay.get(b[0]) ?? 1);
  });
}

/** The day the clock shows at time t: the day t falls in, where the end of a day still belongs to it. */
export function dayAt(t: number, last: number): number {
  return Math.min(last, Math.max(0, Math.ceil(t) - 1));
}

/** The time that shows day d whole: its end. */
export const endOf = (day: number) => day + 1;

/** Each dot at time t: whether its card had been added, and the state index its latest event left (-1 for none). */
export function recordAt(beats: Beat[], when: number[], t: number, dots: number): { born: Uint8Array; state: Int8Array; next: number } {
  const born = new Uint8Array(dots);
  const state = new Int8Array(dots).fill(-1);
  let next = 0;
  while (next < beats.length && when[next]! <= t) {
    const b = beats[next++]!;
    born[b[1]] = 1;
    if (b[3] >= 0) state[b[1]] = b[3];
  }
  return { born, state, next };
}
