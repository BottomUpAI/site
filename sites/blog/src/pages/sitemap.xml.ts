// Every page on the site, for crawlers.
import type { APIRoute } from "astro";
import { dayPath } from "@bottomuplabs/ui/days";
import { publishedDays, listedPosts } from "../lib/content.ts";
import { journals } from "../lib/journals.ts";

export const GET: APIRoute = async ({ site }) => {
  const paths = ["/", ...journals().keepers.map((k) => `/${k.handle}/`), "/days/", ...(await listedPosts()).map((post) => post.url), ...publishedDays().days.map((day) => dayPath(day.date)).reverse()];
  const urls = paths.map((path) => `  <url><loc>${new URL(path, site).href}</loc></url>`).join("\n");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, {
    headers: { "content-type": "application/xml" },
  });
};
