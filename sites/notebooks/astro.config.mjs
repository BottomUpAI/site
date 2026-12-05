// @ts-check
import { defineConfig } from "astro/config";
import { siteConfig } from "@bottomuplabs/ui/config";

export default defineConfig(siteConfig({ site: "https://notebooks.bottomuplabs.ai", markers: false }));
