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

export const homeSchema = z.object({
  name: z.string().min(1),
  focus: z.string().min(1),
  description: z.string().min(1),
  links: z.array(linkSchema),
});

export const aboutSchema = z.object({
  description: z.string().min(1),
  resume: httpsUrl,
  /** No longer read: the record is content/timeline/entries.json. The old
   *  block stays in about.md until he deletes it; the build warns meanwhile. */
  timeline: z.array(z.unknown()).optional(),
});

export type Link = z.infer<typeof linkSchema>;
