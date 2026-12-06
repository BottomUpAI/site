// Every published day's record in one file, oldest first, for analysis later.
// Each is the JSON beside its post, as validated, plus the post's address.
import type { APIRoute } from "astro";
import { publishedPosts } from "../lib/content.ts";

export const GET: APIRoute = async ({ site }) => {
  const days = (await publishedPosts())
    .filter((post) => post.data !== undefined)
    .map((post) => ({ ...post.data, url: new URL(post.url, site).href }))
    .reverse();
  return new Response(`${JSON.stringify(days, null, 2)}\n`, { headers: { "content-type": "application/json" } });
};
