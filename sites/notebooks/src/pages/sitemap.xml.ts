// Every page on the site, for crawlers. (/all/ is the one for people.)
import type { APIRoute } from "astro";
import { allNotebooks } from "../lib/content.ts";
import { subjects } from "../lib/listing.ts";

export const GET: APIRoute = async ({ site }) => {
  const notebooks = await allNotebooks();
  const paths = ["/", "/all/", ...subjects(notebooks).map((subject) => `/${subject.id}/`), ...notebooks.map((notebook) => `/${notebook.id}/`)];
  const urls = paths.map((path) => `  <url><loc>${new URL(path, site).href}</loc></url>`).join("\n");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, {
    headers: { "content-type": "application/xml" },
  });
};
