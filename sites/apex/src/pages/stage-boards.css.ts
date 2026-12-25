import type { APIRoute } from "astro";

// Where every board of home's stage stands, as a stylesheet (the pages carry no style attributes). Only the chart look has a stage:
// elsewhere __CHART__ is false and neither the pictures nor the sheet are built.
const made = __CHART__ ? await import("../lib/stage-sheet.ts") : undefined;

export const GET: APIRoute = () =>
  made ? new Response(made.sheet(), { headers: { "content-type": "text/css; charset=utf-8" } }) : new Response("", { status: 404 });
