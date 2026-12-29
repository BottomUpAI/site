// The deal of test files to `vitest --shard=I/N` (tests/shards/sequencer.ts): every file in exactly one shard, whatever N, whatever has been weighed.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { deal } from "../shards/sequencer";

const weights = JSON.parse(readFileSync(new URL("../shards/weights.json", import.meta.url), "utf8")) as Record<string, number>;
const fallback = Object.values(weights).sort((a, b) => a - b)[Object.keys(weights).length >> 1]!;   // what `deal` counts for a file nobody has weighed
const files = readdirSync(new URL(".", import.meta.url), { recursive: true }).map(String).filter((f) => f.endsWith(".test.ts")).map((f) => `tests/unit/${f}`);

describe("the shards", () => {
  test("together they are exactly the test files, each once, for any number of shards (a file in no shard would never run)", () => {
    for (let n = 1; n <= 12; n++) {
      const got = deal(files, weights, n);
      expect(got).toHaveLength(n);
      expect(got.flat().sort()).toEqual([...files].sort());
    }
  });
  test("a file nobody has weighed is still dealt, and so is one when nothing at all is weighed", () => {
    expect(deal([...files, "tests/unit/new-and-unweighed.test.ts"], weights, 6).flat()).toContain("tests/unit/new-and-unweighed.test.ts");
    expect(deal(files, {}, 4).flat().sort()).toEqual([...files].sort());
  });
  test("the same input is the same deal (every shard is a separate process and must agree)", () => {
    expect(deal(files, weights, 6)).toEqual(deal([...files].reverse(), weights, 6));
  });
  test("by measured time: no shard is more than a third over the mean unless one file alone is that long", () => {
    for (const n of [4, 6]) {
      const load = deal(files, weights, n).map((s) => s.reduce((t, f) => t + (weights[f] ?? fallback), 0)), mean = load.reduce((a, b) => a + b, 0) / n, longest = Math.max(...files.map((f) => weights[f] ?? fallback));
      expect(Math.max(...load)).toBeLessThanOrEqual(Math.max(mean * 1.34, longest + 1));
    }
  });
  test("the weights name files that exist (a renamed file would be dealt as the median until they are made again)", () => {
    const stale = Object.keys(weights).filter((f) => !files.includes(f));
    expect(stale.length).toBeLessThanOrEqual(Math.ceil(files.length / 10));
  });
});
