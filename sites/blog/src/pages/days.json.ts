// Every published day's record in one file, oldest first, for analysis later.
// Each is the record as validated, plus its day page's address.
import { dayPath } from "@bottomuplabs/ui/days";
import type { APIRoute } from "astro";
import { publishedDays } from "../lib/content.ts";

export const GET: APIRoute = ({ site }) => {
  const days = publishedDays().days.map((day) => ({ ...day, url: new URL(dayPath(day.date), site).href }));
  return new Response(`${JSON.stringify(days, null, 2)}\n`, { headers: { "content-type": "application/json" } });
};
