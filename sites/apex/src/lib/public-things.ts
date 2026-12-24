// The list of public things (content/public-things.json), read at build time.
import { resolve } from "node:path";
import { builds, loadPublicThings } from "@bottomuplabs/site-tools/public-things.mjs";

/** PUBLIC_THINGS overrides the path (tests). Builds run from sites/apex. */
export const publicThingsPath = () => resolve(process.env["PUBLIC_THINGS"] || "../../content/public-things.json");
export const loadBuilds = () => builds(loadPublicThings(publicThingsPath()));
