import type { APIRoute } from "astro";
import manifest from "../stage/art/manifest.json";
import { stageCss } from "../lib/stage-css.ts";

// Where every board of home's stage stands, as a stylesheet (the pages carry no style attributes). Only the chart look has a stage.
const ART = import.meta.glob("../stage/art/*.webp", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const url = (n: string) => ART[`../stage/art/${n}-s.webp`]!;

export const GET: APIRoute = () =>
  new Response(stageCss(manifest, { curtain: url("curtain-side"), ply: url("plywood"), cream: url("cream-board") }), { headers: { "content-type": "text/css; charset=utf-8" } });
