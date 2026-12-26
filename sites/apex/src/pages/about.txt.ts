import type { APIRoute } from "astro";
import { TEXT_HEADERS, aboutPlain } from "../lib/labs-about";

export const GET: APIRoute = ({ site }) => new Response(aboutPlain(site!), { headers: TEXT_HEADERS });
