import { getCollection } from "astro:content";
import type { Notebook } from "./listing.ts";

/** Every notebook with a page, reset ones included. The loader writes exactly this shape. */
export async function everyNotebook(): Promise<Notebook[]> {
  return (await getCollection("notebooks")).map((entry) => entry.data as Notebook);
}

/** Every published notebook: what the lists and the sitemap show. A reset notebook is not one. */
export async function allNotebooks(): Promise<Notebook[]> {
  return (await everyNotebook()).filter((notebook) => notebook.reset === undefined);
}
