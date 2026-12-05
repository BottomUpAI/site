import { defineCollection } from "astro:content";
import { notebooksLoader } from "./lib/loader.ts";

// Every published notebook in the notebooks repo (see src/lib/loader.ts).
const notebooks = defineCollection({ loader: notebooksLoader() });

export const collections = { notebooks };
