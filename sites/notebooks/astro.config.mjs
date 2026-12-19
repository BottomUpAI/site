// @ts-check
import { defineConfig } from "astro/config";
import { siteConfig } from "@bottomuplabs/ui/config";

// Notebooks renamed after they were published: the old address sends the
// reader on. Every subject was numbered from 01 on Dec 18, 2026. Only the real
// notebooks (NOTEBOOKS_DIR) were renamed; the fixture site has none.
const MOVED = {
  "/nes/00-meet-mario/": "/nes/01-meet-mario/",
  "/nes/01-one-neuron/": "/nes/02-one-neuron/",
  "/shaders/00-one-pixel-at-a-time/": "/shaders/01-one-pixel-at-a-time/",
  "/shaders/01-the-same-shaders-in-wgsl/": "/shaders/02-the-same-shaders-in-wgsl/",
};
const config = siteConfig({ site: "https://notebooks.bottomuplabs.ai", markers: false });
if (process.env["NOTEBOOKS_DIR"]) config.redirects = MOVED;

export default defineConfig(config);
