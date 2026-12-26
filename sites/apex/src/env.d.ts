/// <reference types="astro/client" />

/** Set by astro.config.mjs: whether this build has LOOK=chart. */
declare const __CHART__: boolean;

// Plain `tsc` (npm run check, after `astro check`) can't read .astro files, so
// tests that import a component see this fallback; `astro check` itself
// resolves the real component types.
declare module "*.astro" {
  import type { AstroComponentFactory } from "astro/runtime/server/index.js";
  const Component: AstroComponentFactory;
  export default Component;
}

// The opera house's virtual modules (src/opera/plugin.mjs).
declare module "virtual:opera" {
  const loaders: Record<string, () => Promise<{ default: { scene: unknown; art: Record<string, string> } }>>;
  export default loaders;
}
declare module "virtual:opera/posters" {
  const posters: Record<string, { narrow?: string; mid?: string; wide?: string }>;
  export default posters;
}
