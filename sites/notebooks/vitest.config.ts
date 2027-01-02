/// <reference types="vitest/config" />
import { getViteConfig } from "astro/config";

export default getViteConfig({
  test: {
    // Every run's scratch folders go under one folder that is removed at the end (see packages/site-tools/test-tmp.mjs)
    globalSetup: ["../../packages/site-tools/test-tmp.mjs"],
    include: ["tests/unit/**/*.test.ts"],
  },
});
