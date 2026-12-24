/// <reference types="vitest/config" />
import { getViteConfig } from "astro/config";

export default getViteConfig({
  test: {
    include: ["tests/unit/**/*.test.ts"],
    // DOM-heavy tests (the council and home renders) take 3 to 6 s on a loaded machine; the 5 s default timed out there. A hung test still fails, 25 s later.
    testTimeout: 30000,
    // Two test files build this site (home, day-grid). Astro keeps its
    // content cache in the project, so two builds at once corrupt each other.
    fileParallelism: false,
  },
});
