// The timeline's shapes: one entries file of dated, tagged entries (public in
// the site repo, private in boot-camp), and named views that select from it.
//
// The shape is strict: an unknown key, kind or tag, an impossible date or
// entries out of order fail. Dates carry their precision: a year, a month or a
// day, and `approx` when the source itself is approximate. Nothing here is
// shown more precisely than the file states it.
//
// Every description in an entries file is an agent's words, so `author` must
// name an agent (voiceOf in authorship/agents.ts). His own words for an entry
// come only from his file, read in load.ts.
//
// Keep this file to erasable TypeScript with explicit .ts imports: cli.ts runs
// under plain node.
import { z } from "astro/zod";
import { voiceOf } from "../authorship/agents.ts";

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

/** What an entry is about. Adding a tag is a one-line change here. */
export const TAGS = ["ai-safety", "day-job", "infra", "learning", "research"] as const;
export type Tag = (typeof TAGS)[number];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const pointSchema = z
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

export type Point = z.infer<typeof pointSchema>;

/** Entry and era ids: stable kebab-case slugs that never change once chosen. */
export const ID = /^[a-z0-9][a-z0-9-]*$/;
const id = z.string().regex(ID, "must be a kebab-case slug");
const text = z.string().trim().min(1);

const https = z
  .string()
  .refine((href) => {
    if (!/^https:\/\/\S+$/.test(href)) return false;
    try {
      return new URL(href).protocol === "https:";
    } catch {
      return false;
    }
  }, "must be an https link");

const author = text.superRefine((name, ctx) => {
  if (voiceOf(name) !== "agent")
    ctx.addIssue({
      code: "custom",
      message: `"${name}" is not an agent: descriptions here are agents' words (his own go in sites/apex/src/content/pages/timeline/<id>.md)`,
    });
});

export const entrySchema = z
  .object({
    id,
    date: pointSchema,
    end: pointSchema.optional(),
    kind: z.enum(KINDS),
    title: text,
    /** A link for the title. https only. */
    href: https.optional(),
    /** The agent's description. His file, if any, replaces it for display. */
    description: text,
    /** The agent that compiled the entry. Never a person. */
    author,
    /** Where the entry comes from: a repository or record, and a file,
     *  commit or method in it. Shown as text, never linked. */
    source: z.array(z.object({ name: text, detail: text.optional() }).strict()).min(1),
    /** Copied into the record by its keeper, who has not seen the source it names. The card says so. */
    unseen: z.literal(true).optional(),
    tags: z
      .array(z.enum(TAGS))
      .min(1)
      .refine((tags) => new Set(tags).size === tags.length, "tags must be unique"),
    /** Public unless it says private. Private entries live only in boot-camp. */
    visibility: z.enum(["public", "private"]).optional(),
  })
  .strict();

export type Entry = z.infer<typeof entrySchema>;

/** An entries file: ids unique, sorted by start date (oldest first), no entry
 *  ending before it starts. It may be empty (the private file starts so). */
export const entriesFileSchema = z
  .object({ entries: z.array(entrySchema) })
  .strict()
  .superRefine((file, ctx) => {
    const seen = new Map<string, number>();
    let last = "";
    for (const [i, entry] of file.entries.entries()) {
      const first = seen.get(entry.id);
      if (first !== undefined) ctx.addIssue({ code: "custom", path: ["entries", i, "id"], message: `${entry.id} is already the id of entries.${first}` });
      else seen.set(entry.id, i);
      if (entry.end !== undefined && sortKey(entry.end) < sortKey(entry.date))
        ctx.addIssue({ code: "custom", path: ["entries", i, "end"], message: "ends before it starts" });
      const key = sortKey(entry.date);
      if (key < last) ctx.addIssue({ code: "custom", path: ["entries", i, "date"], message: `"${entry.title}" is out of date order` });
      last = key;
    }
  });

export type EntriesFile = z.infer<typeof entriesFileSchema>;

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD")
  .refine((s) => {
    const [y, m, d] = s.split("-").map(Number) as [number, number, number];
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  }, "no such day");

/** A named view: entries with any of `select.tags`, starting on or before
 *  `select.through`, each in the era containing its start year. */
export const viewSchema = z
  .object({
    title: text,
    /** Who wrote the entries and from what: shown at the timeline's head. */
    note: text,
    eras: z.array(z.object({ id, title: text, from: z.number().int(), to: z.number().int() }).strict()).min(1),
    select: z
      .object({
        tags: z.array(z.enum(TAGS)).min(1),
        through: day.optional(),
      })
      .strict(),
  })
  .strict()
  .superRefine((view, ctx) => {
    let previous = -Infinity;
    for (const [i, era] of view.eras.entries()) {
      if (era.to < era.from) ctx.addIssue({ code: "custom", path: ["eras", i], message: `${era.id} ends before it starts` });
      if (era.from <= previous) ctx.addIssue({ code: "custom", path: ["eras", i], message: `${era.id} overlaps the era before it` });
      previous = era.to;
    }
  });

export type View = z.infer<typeof viewSchema>;
export type Era = View["eras"][number];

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
