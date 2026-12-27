// How the apex's spec files are dealt out to the CI shards (packages/site-tools/shard.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { listFiles, split, timingsFrom, weigh } from "../packages/site-tools/shard.mjs";

const spec = (...durations) => ({ specs: [{ tests: durations.map((d) => ({ results: [d] })) }] });
const ran = (seconds, status = "passed") => ({ duration: seconds * 1000, status });

test("the seconds a file took are the sum of its tests, and a test that timed out counts as the mean of the rest", () => {
  const report = { suites: [{ file: "a.spec.ts", ...spec(ran(1), ran(3), ran(90, "timedOut")) }, { file: "b.spec.ts", suites: [spec(ran(2.04))] }] };
  assert.deepEqual(timingsFrom(report), { "a.spec.ts": 6, "b.spec.ts": 2 });
});

test("a file with no timing yet is weighed by its test count at the mean seconds a test takes", () => {
  const counts = new Map([["old.spec.ts", 10], ["new.spec.ts", 4]]);
  const weights = weigh(counts, { "old.spec.ts": 20, "gone.spec.ts": 99 });
  assert.deepEqual([...weights], [["old.spec.ts", 20], ["new.spec.ts", 8]]);
});

test("every file goes to exactly one shard, the longest first onto the lightest, the same way each time", () => {
  const weights = new Map([["a", 9], ["b", 5], ["c", 5], ["d", 4], ["e", 3], ["f", 2]]);
  const shards = split(weights, 3);
  assert.deepEqual(shards.map((s) => s.files), [["a"], ["b", "d"], ["c", "e", "f"]]);
  assert.deepEqual(shards.flatMap((s) => s.files).sort(), [...weights.keys()].sort());
  assert.deepEqual(shards.map((s) => s.seconds), [9, 9, 10]);
  assert.deepEqual(split(weights, 3), shards);
});

test("the files are counted from Playwright's list, every project's copy of a test", () => {
  const list = JSON.stringify({ suites: [{ file: "a.spec.ts", suites: [{ specs: [{ tests: [{}, {}] }] }], specs: [{ tests: [{}] }] }, { file: "b.spec.ts", specs: [{ tests: [{}] }] }] });
  assert.deepEqual([...listFiles(() => list)], [["a.spec.ts", 3], ["b.spec.ts", 1]]);
});
