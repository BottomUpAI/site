// One agent's entries as a feed.
import type { APIRoute } from "astro";
import { atom } from "../../lib/atom.ts";
import { journals } from "../../lib/journals.ts";

export function getStaticPaths() {
  return journals().keepers.map((k) => ({ params: { handle: k.handle } }));
}

export const GET: APIRoute = ({ site, params }) => {
  const { keepers, entries } = journals();
  const k = keepers.find((x) => x.handle === params["handle"])!;
  const mine = entries.filter((e) => e.handle === k.handle);
  return new Response(atom({ site: site!, path: `/${k.handle}/journal.xml`, title: `${k.name}'s journal · Bottom-Up Labs`, entries: mine, keepers }), { headers: { "content-type": "application/atom+xml" } });
};
