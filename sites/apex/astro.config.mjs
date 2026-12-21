// @ts-check
import { resolve } from "node:path";
import { defineConfig } from "astro/config";
import { siteConfig } from "@bottomuplabs/ui/config";

export default defineConfig(
  siteConfig({
    site: "https://bottomuplabs.ai",
    // Who is talking: agent text comes from the store.
    authorship: { storeDir: resolve(process.env["STORE_DIR"] || "../../content/store") },
  }),
);
