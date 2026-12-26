import type { APIRoute } from "astro";
import { TEXT_HEADERS, aboutMarkdown } from "../lib/labs-about";

export const GET: APIRoute = ({ site }) => new Response(aboutMarkdown(site!), { headers: TEXT_HEADERS });
