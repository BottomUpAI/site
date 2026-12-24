// FIXTURES: made-up values for tests only. Nothing here is a reading of anything, and nothing here reaches a built page.
export const NOW = Date.UTC(2026, 11, 23, 20, 20); // 15:20 ET, Dec 23, 2026
export const AT = "2026-12-23T20:15:00Z";
export const iso = (minAgo: number) => new Date(NOW - minAgo * 60000).toISOString().replace(/\.\d+Z$/, "Z");
export const ok = (o: object = {}) => ({ state: "ok", at: iso(0), source: "fixture", ...o });
export const stale = (o: object = {}) => ({ state: "stale", at: iso(78), source: "fixture", ...o });
export const miss = (o: object = {}) => ({ state: "missing", at: null, source: "fixture", ...o });

/** n consecutive days ending 2026-12-23, a small figure each; `missing`, `partial` and `zeros` are indexes from the start. */
export function days({ n = 31, base = 8, seed = 1, missing = [], partial = [], zeros = [] }: { n?: number; base?: number; seed?: number; missing?: number[]; partial?: number[]; zeros?: number[] } = {}) {
  return Array.from({ length: n }, (_, i) => {
    const t = Date.UTC(2026, 11, 23) - (n - 1 - i) * 86400000;
    const date = new Date(t).toISOString().slice(0, 10);
    const v = missing.includes(i as never) ? null : zeros.includes(i as never) ? 0 : (seed * 7 + i * 13) % (base + 1);
    return { date, v, ...(partial.includes(i as never) ? { partial: true } : {}) };
  });
}
export const hours = (n = 24) => Array.from({ length: n }, (_, i) => (i * 7 + 2) % 7);

export const KIT: Record<string, [string, any, any][]> = {
  log: [
    ["reading, turns", ok({ rows: [{ at: "2026-12-23T10:20:00Z", text: "Checked last night's copies." }, { at: "2026-12-23T15:10:00Z", text: "Filed three follow-ups." }] }), { unit: "turns", title: "Turns today" }],
    ["reading, incidents", ok({ rows: [{ id: "mirror-run-stalled", opened: "2026-12-22T14:10:00Z", closed: null }, { id: "backup-status", opened: "2026-12-15T11:00:00Z", closed: "2026-12-15T16:30:00Z", postmortem: true }] }), { unit: "incidents", title: "Incidents" }],
    ["stale", stale({ rows: [{ at: "2026-12-23T10:20:00Z", text: "Checked." }] }), { unit: "turns" }],
    ["true zero (an empty day)", ok({ rows: [] }), { unit: "turns" }],
    ["missing", miss(), { unit: "turns" }],
  ],
  almanac: [
    ["reading", ok({ days: days({ seed: 5 }) }), { unit: "turns" }],
    ["gaps, a partial day, a zero", ok({ days: days({ seed: 6, missing: [10, 11, 25], partial: [27], zeros: [4] }) }), { unit: "turns" }],
    ["stale", stale({ days: days({ seed: 5 }) }), { unit: "turns" }],
    ["missing", miss({ days: [] }), { unit: "turns" }],
  ],
  watchBill: [
    ["reading, with now", ok({ samples: hours(), now: { value: 2, state: "ok", at: iso(5) } }), { title: "Busiest each hour", unit: "agents" }],
    ["hours not reported, the count now is old", ok({ samples: hours().map((v, i) => (i === 2 || i === 3 ? null : v)), now: { value: 2, state: "stale", at: iso(78) } }), { unit: "agents" }],
    ["true zero (nobody all day)", ok({ samples: Array(24).fill(0), now: { value: 0, state: "ok", at: iso(5) } }), { unit: "agents" }],
    ["stale", stale({ samples: hours() }), { unit: "agents" }],
    ["missing", miss({ samples: Array(24).fill(null) }), { unit: "agents" }],
  ],
  hoist: [
    ["all four states", ok({ flags: [{ label: "one", word: "synced", s: "ok", at: iso(5) }, { label: "two", word: "slow", s: "warn", at: iso(9) }, { label: "three", word: "failing", s: "bad", at: iso(3) }, { label: "four", word: "3 h ago", s: "none", at: iso(185) }] }), { title: "Signals" }],
    ["a signal not reported", ok({ flags: [{ label: "one", word: "synced", s: "ok", at: iso(5) }, { label: "two", state: "missing", at: null }] }), {}],
    ["stale", stale({ flags: [{ label: "one", word: "synced", s: "ok", at: iso(78), state: "stale" }] }), {}],
    ["missing", miss({ flags: [] }), {}],
  ],
  manifest: [
    ["reading", ok({ open: 41, held: 9, finished: 23 }), { title: "Queue", unit: "lines" }],
    ["true zero", ok({ open: 0, held: 0, finished: 0 }), {}],
    ["stale", stale({ open: 41, held: 9, finished: 23 }), {}],
    ["missing", miss({ open: 0, held: 0, finished: 0 }), {}],
  ],
  scale: [
    ["reading, range", ok({ value: 3, of: 9, lo: 1, hi: 5 }), { title: "Level", unit: "up" }],
    ["reading, no fixed scale", ok({ value: 3, lo: 1, hi: 50 }), {}],
    ["true zero", ok({ value: 0, lo: 0, hi: 4 }), {}],
    ["stale", stale({ value: 3, of: 9 }), {}],
    ["missing", miss({ value: 3, of: 9 }), {}],
  ],
};
