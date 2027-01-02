/// <reference types="vitest/config" />
import { getViteConfig } from "astro/config";
import TimedSequencer from "./tests/shards/sequencer.ts";

export default getViteConfig({
  test: {
    // Every run's scratch folders go under one folder that is removed at the end (see packages/site-tools/test-tmp.mjs)
    globalSetup: ["../../packages/site-tools/test-tmp.mjs"],
    include: ["tests/unit/**/*.test.ts"],
    // DOM-heavy tests (the council and home renders) take 3 to 6 s on a loaded machine; the 5 s default timed out there. A hung test still fails, 25 s later.
    testTimeout: 30000,
    // Two test files build this site (home, day-line). Astro keeps its
    // content cache in the project, so two builds at once corrupt each other.
    fileParallelism: false,
    // `--shard=I/N` deals the files out by measured time (tests/shards/weights.json), each file once; vitest's own deal is by a hash of the name
    sequence: { sequencer: TimedSequencer },
  },
});
