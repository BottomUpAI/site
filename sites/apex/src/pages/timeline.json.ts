import type { APIRoute } from "astro";
import { loadEntries } from "@bottomuplabs/ui/timeline/load";

// Every public entry, oldest first, for the résumé and other readers. His
// words go as Markdown; the file they came from stays out (no paths leave the
// build). The loader fails the build on any private entry, so none can be here.
export const GET: APIRoute = () => {
  const entries = loadEntries().map(({ words, ...entry }) => (words === undefined ? entry : { ...entry, words: { markdown: words.markdown } }));
  return new Response(JSON.stringify({ entries }, null, 2) + "\n", { headers: { "Content-Type": "application/json; charset=utf-8" } });
};
