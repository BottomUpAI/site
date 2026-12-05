import { getCollection } from "astro:content";
import type { Notebook } from "./listing.ts";

/** Every published notebook. The loader writes exactly this shape. */
export async function allNotebooks(): Promise<Notebook[]> {
  return (await getCollection("notebooks")).map((entry) => entry.data as Notebook);
}
