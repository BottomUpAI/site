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
import { KINDS, pointSchema as point, sortKey } from "@bottomuplabs/ui/timeline/schema";

// The kinds, dates and half-year grid now live in the shared timeline module;
// they are re-exported here until the blog reads views from it.
export { KINDS, KIND_LABELS, type Kind, type Point, formatDate, isoDate, sortKey } from "@bottomuplabs/ui/timeline/schema";
export { halfYearGrid } from "@bottomuplabs/ui/timeline/load";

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
