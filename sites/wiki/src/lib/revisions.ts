// The revision dates a page shows (LOOK=chart): every one written out when there are few, else the first, the last and the count.
export type Group = { date: string; n: number };

/** Revisions oldest first, grouped by day. */
export function groups(revisions: string[]): Group[] {
  const out: Group[] = [];
  for (const date of revisions) {
    const last = out.at(-1);
    if (last?.date === date) last.n++;
    else out.push({ date, n: 1 });
  }
  return out;
}

/** The days to write out: all of them up to `max`, else the first and the last (`cut` says some were left out). */
export function shown(revisions: string[], max = 4): { days: Group[]; cut: boolean } {
  const all = groups(revisions);
  return all.length <= max ? { days: all, cut: false } : { days: [all[0]!, all.at(-1)!], cut: true };
}
