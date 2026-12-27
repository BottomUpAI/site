import type { APIRoute } from "astro";
import { councilPageOn } from "../lib/council-page.mjs";
import { TEXT_HEADERS, aboutMarkdown } from "../lib/labs-about";

export const GET: APIRoute = ({ site }) => new Response(aboutMarkdown(site!, councilPageOn()), { headers: TEXT_HEADERS });
