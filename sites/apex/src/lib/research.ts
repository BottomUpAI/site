// The research room: one YAML file in src/content/research/ is one study. The index line, the page and the chart all read
// that file, so a new study is one file and no code. The schema below is the whole contract; tests/unit/research.test.ts
// holds every number on a page to the write-up it came from.
import { z } from "astro/zod";

const text = z.string().min(1);
const unit = z.number().min(0).max(1);

const intervalRow = z.object({ label: text, k: z.number().int().min(0), n: z.number().int().positive(), lo: unit, hi: unit });
const intervals = z.object({
  // "wilson": the tests recompute each row's range from k and n; "stated": the write-up gives another kind, copied as given.
  interval: z.enum(["wilson", "stated"]).default("wilson"),
  kind: z.literal("intervals"), title: text, axis: text, max: z.number().positive().max(1), read: text,
  band: z.tuple([unit, unit]).optional(), band_label: text.optional(),
  rows: z.array(intervalRow).min(1),
});
// A strip draws every run as a mark: runs are [right, of] pairs, grouped by arm.
const strip = z.object({
  kind: z.literal("strip"), title: text, axis: text, read: text,
  arm_label: text.default("Arm"), right_label: text.default("Right"), part_label: text.default("anything less"),
  ref: z.object({ at: unit, label: text }).optional(),
  zone: z.object({ from: unit, label: text }),
  groups: z.array(z.object({ label: text, runs: z.array(z.tuple([z.number().int().min(0), z.number().int().positive()])).min(1) })).min(1),
});

export const studySchema = z.object({
  n: z.number().int().positive(),
  date: z.coerce.date(),
  title: text,
  answer: text,
  // `kind` picks the stamp's frame (research.css knows ceiling, void and weak; any other word gets the plain frame).
  strength: z.object({ kind: text, word: text, line: text }),
  verdict: z.array(text).min(1),
  asked: z.array(text).min(1),
  did: z.array(text).min(1),
  try: z.object({
    intro: text, show: text, note: text.optional(), ask: text, answer: text, steps: z.array(text).min(1),
    claim: z.object({ a: text, b: text, c: text }).optional(),
  }),
  chart: z.discriminatedUnion("kind", [intervals, strip]),
  not_shown: z.array(text).min(1),
  breaker: z.array(text).min(1),
  models: z.array(z.object({ job: text, who: text })).min(1),
  facts: z.array(text).min(1),
  // Figures the page states that no write-up states, because the page works them out (a p-value as "17 in 1,000", an example's
  // arithmetic). Each is a phrase as it appears on the page; the numbers test lets them through and a reviewer reads them.
  derived: z.array(text).optional(),
});
export type Study = z.infer<typeof studySchema>;
export type Chart = Study["chart"];

/** The page address of a study: its file name without the order number. */
export const studySlug = (id: string) => id.replace(/^\d+-/, "");
export const longDate = (d: Date) => d.toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Marks of a strip, stacked three wide in tenths of the axis; a run is a "full" mark when it reaches the zone. */
export function stripMarks(runs: [number, number][], zoneFrom: number) {
  const seen = new Map<number, number>();
  const marks = runs.map(([k, n]) => {
    const bin = Math.round((k / n) * 10);
    const i = seen.get(bin) ?? 0;
    seen.set(bin, i + 1);
    return { bin, col: i % 3, row: Math.floor(i / 3), full: k / n >= zoneFrom };
  });
  return { marks, rows: Math.max(...marks.map((m) => m.row)) + 1, full: marks.filter((m) => m.full).length };
}

const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;
/** What a screen reader hears in place of the chart; the table under it has the same figures. */
export function chartSummary(c: Chart): string {
  if (c.kind === "intervals")
    return `${c.title}. ${c.rows.map((r) => `${r.label}: ${r.k} of ${r.n}, range ${pct(r.lo)} to ${pct(r.hi)}`).join(". ")}.`;
  return `${c.title}. ${c.groups.map((g) => `${g.label}: ${g.runs.length} runs, ${stripMarks(g.runs, c.zone.from).full} ${c.zone.label}`).join(". ")}.`;
}
export { pct };
