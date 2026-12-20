// Timelines: dated entries in a JSON file in src/content/timelines/, shown in a
// post by a marker line (see embeds.ts). The first and so far only one is
// learning-before-boot-camp.json, for "The Darkness of Future Past".
//
// The shape is strict: an unknown key, an unknown era or kind, an impossible
// date or entries out of order fail the build. Dates carry their precision:
// a year, a month or a day, and `approx` when the source itself is approximate.
// Nothing here is shown more precisely than the file states it.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { z } from "astro/zod";

/** The kinds of entry, in the order the summary and the filter show them. */
export const KINDS = ["cards", "tool", "course", "book", "exercises", "project", "writing", "plan", "degree"] as const;
export type Kind = (typeof KINDS)[number];
export const KIND_LABELS: Record<Kind, { one: string; many: string }> = {
  cards: { one: "Cards", many: "Cards" },
  tool: { one: "Learning tool", many: "Learning tools" },
  course: { one: "Course", many: "Courses" },
  book: { one: "Book", many: "Books" },
  exercises: { one: "Exercises", many: "Exercises" },
  project: { one: "Project", many: "Projects" },
  writing: { one: "Writing", many: "Writing" },
  plan: { one: "Plan", many: "Plans" },
  degree: { one: "Degree", many: "Degree" },
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const point = z
  .object({
    year: z.number().int().min(1900).max(2100),
    month: z.number().int().min(1).max(12).optional(),
    day: z.number().int().min(1).max(31).optional(),
    /** The source gives this date only roughly ("about halfway through"). */
    approx: z.boolean().optional(),
  })
  .strict()
  .refine((d) => d.day === undefined || d.month !== undefined, "a day needs a month")
  .refine((d) => d.day === undefined || d.day <= new Date(Date.UTC(d.year, d.month!, 0)).getUTCDate(), "no such day");

export type Point = z.infer<typeof point>;

const id = z.string().regex(/^[a-z0-9][a-z0-9-]*$/);
const text = z.string().trim().min(1);

export const timelineSchema = z
  .object({
    title: text,
    /** Who wrote the entries and from what: shown at the timeline's head. */
    note: text,
    eras: z.array(z.object({ id, title: text, from: z.number().int(), to: z.number().int() }).strict()).min(1),
    entries: z
      .array(
        z
          .object({
            date: point,
            end: point.optional(),
            era: id,
            kind: z.enum(KINDS),
            title: text,
            description: text,
            /** Where the entry comes from: a repository or record, and a file,
             *  commit or method in it. Shown as text, never linked. */
            source: z.array(z.object({ name: text, detail: text.optional() }).strict()).min(1),
            tags: z.array(text).optional(),
          })
          .strict(),
      )
      .min(1),
  })
  .strict()
  .superRefine((timeline, ctx) => {
    const eras = new Map(timeline.eras.map((era) => [era.id, era]));
    let previous = -Infinity;
    for (const [i, era] of timeline.eras.entries()) {
      if (era.to < era.from) ctx.addIssue({ code: "custom", path: ["eras", i], message: `${era.id} ends before it starts` });
      if (era.from <= previous) ctx.addIssue({ code: "custom", path: ["eras", i], message: `${era.id} overlaps the era before it` });
      previous = era.to;
    }
    let last = "";
    for (const [i, entry] of timeline.entries.entries()) {
      const era = eras.get(entry.era);
      if (era === undefined) ctx.addIssue({ code: "custom", path: ["entries", i, "era"], message: `no era ${entry.era}` });
      else if (entry.date.year < era.from || entry.date.year > era.to)
        ctx.addIssue({ code: "custom", path: ["entries", i, "date"], message: `${entry.date.year} is outside the era ${era.id} (${era.from} to ${era.to})` });
      if (entry.end !== undefined && sortKey(entry.end) < sortKey(entry.date))
        ctx.addIssue({ code: "custom", path: ["entries", i, "end"], message: "ends before it starts" });
      const key = sortKey(entry.date);
      if (key < last) ctx.addIssue({ code: "custom", path: ["entries", i, "date"], message: `"${entry.title}" is out of date order` });
      last = key;
    }
  });

export type Timeline = z.infer<typeof timelineSchema>;
export type Entry = Timeline["entries"][number];

/** YYYY-MM-DD, with a missing month or day sorting first. */
export function sortKey(d: Point): string {
  return `${d.year}-${String(d.month ?? 0).padStart(2, "0")}-${String(d.day ?? 0).padStart(2, "0")}`;
}

/** The machine-readable date, as precise as the source: 2025, 2025-08 or 2025-08-14. */
export function isoDate(d: Point): string {
  return [String(d.year), d.month && String(d.month).padStart(2, "0"), d.day && String(d.day).padStart(2, "0")].filter(Boolean).join("-");
}

function show(d: Point, withYear: boolean): string {
  if (d.month === undefined) return String(d.year);
  const month = MONTHS[d.month - 1]!;
  if (d.day === undefined) return withYear ? `${month} ${d.year}` : month;
  return withYear ? `${month} ${d.day}, ${d.year}` : `${month} ${d.day}`;
}

/** A date or range for people, no more precise than the source:
 *  "Aug 14, 2025", "Dec 2011", "about 2010", "May 27 to Jun 2, 2022". */
export function formatDate(start: Point, end?: Point): string {
  const about = start.approx || end?.approx ? "about " : "";
  if (end === undefined) return `${about}${show(start, true)}`;
  const sameYear = start.year === end.year && start.month !== undefined && end.month !== undefined;
  return `${about}${show(start, !sameYear)} to ${show(end, true)}`;
}

/** One cell of the summary: a kind in one half of a year. */
export type Cell = {
  /** Entries dated to a month or a day in this half. */
  count: number;
  /** Entries dated only to this half's year (shown across both halves). */
  yearOnly: number;
};

/** The summary: per kind, entries by the half-year each starts in. An entry
 *  dated only to a year belongs to neither half, so it is counted apart, in
 *  `yearOnly` on both halves of its year. Totals are per year. */
export function halfYearGrid(timeline: Timeline): {
  years: number[];
  rows: { kind: Kind; cells: Cell[]; total: number }[];
  totals: number[];
} {
  const first = timeline.eras[0]!.from;
  const lastYear = timeline.eras.at(-1)!.to;
  const years = Array.from({ length: lastYear - first + 1 }, (_, i) => first + i);
  const rows = KINDS.map((kind) => {
    const mine = timeline.entries.filter((e) => e.kind === kind);
    const cells = years.flatMap((year) => {
      const yearOnly = mine.filter((e) => e.date.year === year && e.date.month === undefined).length;
      return [1, 2].map((half) => ({
        count: mine.filter((e) => e.date.year === year && e.date.month !== undefined && (e.date.month <= 6 ? 1 : 2) === half).length,
        yearOnly,
      }));
    });
    return { kind, cells, total: mine.length };
  }).filter((row) => row.total > 0);
  const totals = years.map((year) => timeline.entries.filter((e) => e.date.year === year).length);
  return { years, rows, totals };
}

/** Where the timelines are: src/content/timelines. */
export function timelinesDir(): string {
  return resolve("src/content/timelines");
}

export class TimelineError extends Error {}

/** A timeline by name, checked. Throws, failing the build, if it is missing or wrong. */
export function loadTimeline(name: string, dir: string = timelinesDir()): Timeline {
  const file = join(dir, `${name}.json`);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name) || !existsSync(file)) throw new TimelineError(`no timeline named "${name}" (looked for ${file})`);
  const parsed = timelineSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `  ${issue.path.join(".")}: ${issue.message}`);
    throw new TimelineError(`${file} is not a valid timeline:\n${problems.join("\n")}`);
  }
  return parsed.data;
}
