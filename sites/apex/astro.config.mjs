// @ts-check
import { resolve } from "node:path";
import { defineConfig } from "astro/config";
import { siteConfig } from "@bottomuplabs/ui/config";
import { buildStampIntegration } from "./src/lib/build-stamp.mjs";

const config = siteConfig({
  site: "https://bottomuplabs.ai",
  // Who is talking: agent text comes from the store.
  authorship: {
    storeDir: resolve(process.env["STORE_DIR"] || "../../content/store"),
  },
});
// /build.json: the commit and time of this build, for the live-snapshot check.
config.integrations = [...(config.integrations ?? []), buildStampIntegration()];

export default defineConfig(config);
