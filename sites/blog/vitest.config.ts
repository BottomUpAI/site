/// <reference types="vitest/config" />
import { getViteConfig } from "astro/config";

export default getViteConfig({
  test: {
    include: ["tests/unit/**/*.test.ts"],
    // Two test files build this site (pages, production). Astro keeps its
    // content cache in the project, so two builds at once corrupt each other.
    fileParallelism: false,
  },
});
