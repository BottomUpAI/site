import { getViteConfig } from "astro/config";

export default getViteConfig({
  test: {
    // Every run's scratch folders go under one folder that is removed at the end (see packages/site-tools/test-tmp.mjs)
    globalSetup: ["../../packages/site-tools/test-tmp.mjs"],
    include: ["tests/**/*.test.ts"],
    // DOM-heavy tests (the council and home renders) take 3 to 6 s on a loaded machine; the 5 s default timed out there. A hung test still fails, 25 s later.
    testTimeout: 30000,
  },
});
