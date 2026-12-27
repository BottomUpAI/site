import type { APIRoute } from "astro";
import { councilPageOn } from "../lib/council-page.mjs";
import { TEXT_HEADERS, aboutPlain } from "../lib/labs-about";

export const GET: APIRoute = ({ site }) => new Response(aboutPlain(site!, councilPageOn()), { headers: TEXT_HEADERS });
