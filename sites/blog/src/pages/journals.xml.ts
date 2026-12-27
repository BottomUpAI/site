// Every journal's entries together, newest first, as a feed: at its own address, new with the journals.
import type { APIRoute } from "astro";
import { atom } from "../lib/atom.ts";
import { journals } from "../lib/journals.ts";

export const GET: APIRoute = ({ site }) => {
  const { keepers, entries } = journals();
  return new Response(atom({ site: site!, path: "/journals.xml", title: "Journals · Bottom-Up Labs", entries, keepers }), { headers: { "content-type": "application/atom+xml" } });
};
