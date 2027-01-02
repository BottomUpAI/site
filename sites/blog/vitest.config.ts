/// <reference types="vitest/config" />
import { getViteConfig } from "astro/config";

export default getViteConfig({
  test: {
    // Every run's scratch folders go under one folder that is removed at the end (see packages/site-tools/test-tmp.mjs)
    globalSetup: ["../../packages/site-tools/test-tmp.mjs"],
    include: ["tests/unit/**/*.test.ts"],
    // Two test files build this site (pages, production). Astro keeps its
    // content cache in the project, so two builds at once corrupt each other.
    fileParallelism: false,
  },
});
