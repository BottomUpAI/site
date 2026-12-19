import { z } from "astro/zod";
import { hasMarker } from "@bottomuplabs/ui/markers";

// A link target is a real https/mailto URL, or a [[WRITE: …]] marker for one
// Nathan hasn't supplied yet (the production gate catches those).
const href = z
  .string()
  .refine((value) => /^(https:\/\/|mailto:)\S+$/.test(value) || hasMarker(value), {
    message: "must be an https:// or mailto: URL, or a [[WRITE: …]] marker",
  });

const httpsUrl = z.string().regex(/^https:\/\/\S+$/, "must be an https:// URL");

export const linkSchema = z.object({
  label: z.enum(["GitHub", "LinkedIn", "Email", "Bluesky", "Substack", "Google Scholar"]),
  href,
});

export const timelineEntrySchema = z.object({
  // A year, a year and month, or a full date.
  date: z
    .string()
    .regex(/^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/, "must be YYYY, YYYY-MM or YYYY-MM-DD"),
  // The title is the link (when there is one); the detail is plain text under it.
  title: z.string().min(1),
  href: httpsUrl.optional(),
  detail: z.string().min(1).optional(),
});

export const homeSchema = z.object({
  name: z.string().min(1),
  focus: z.string().min(1),
  description: z.string().min(1),
  links: z.array(linkSchema),
});

export const aboutSchema = z.object({
  description: z.string().min(1),
  resume: httpsUrl,
  timeline: z.array(timelineEntrySchema),
});

export type Link = z.infer<typeof linkSchema>;
export type TimelineEntry = z.infer<typeof timelineEntrySchema>;

// Nathan's words for one page of the learning window. `hide: true` is the
// switch that publishes the page without them: no paragraph, and the page's
// own label as its description. It is his words or nothing, never a stand-in.
export const learningWordsSchema = z.object({
  description: z.string(),
  hide: z.boolean().default(false),
});
