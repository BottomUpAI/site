// Deals the unit-test files out to `vitest --shard=I/N` by measured time, not by a hash of the name (vitest's own deal put 253 s of tests in one of
// four shards and 27 s in another). Same contract as vitest's: every file is in exactly one shard. Weights are seconds, in weights.json (made by
// tools/shard-weights.mjs from a vitest JSON report); a file with no weight counts as the median, so a new test file is never left out, only dealt roughly.
import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { BaseSequencer } from "vitest/node";

/** Longest-first onto the lightest shard (ties: the lower shard). Returns the N shards, each a list of the input keys. Pure: the same input is the same deal in every process. */
export function deal(keys: string[], weights: Record<string, number>, count: number): string[][] {
  const known = Object.values(weights).sort((a, b) => a - b), fallback = known.length ? known[known.length >> 1]! : 1;
  const w = (k: string) => weights[k] ?? fallback;
  const bins = Array.from({ length: count }, () => ({ load: 0, keys: [] as string[] }));
  for (const k of [...keys].sort((a, b) => w(b) - w(a) || (a < b ? -1 : 1))) {
    const bin = bins.reduce((m, b) => (b.load < m.load ? b : m));
    bin.load += w(k); bin.keys.push(k);
  }
  return bins.map((b) => b.keys);
}

export default class TimedSequencer extends BaseSequencer {
  override async shard(files: Parameters<BaseSequencer["shard"]>[0]) {
    const { root, shard } = this.ctx.config, { index, count } = shard!;
    const weights = JSON.parse(readFileSync(new URL("./weights.json", import.meta.url), "utf8")) as Record<string, number>;
    const key = (f: (typeof files)[number]) => relative(root, f.moduleId).split("\\").join("/");
    const byKey = new Map(files.map((f) => [key(f), f]));
    const all = deal([...byKey.keys()], weights, count);
    // run in every shard: the shards together are exactly the files vitest gave us, each once (two files with one key count as a failure); a file in no shard fails the run.
    // This guards the dealing; that the shard processes agree rests on one tree, one weights.json and `deal` being a pure function (tests/unit/shard-deal.test.ts)
    const flat = all.flat();
    if (byKey.size !== files.length || flat.length !== byKey.size || new Set(flat).size !== byKey.size || flat.some((k) => !byKey.has(k))) throw new Error("shards do not add up to the test files: a file is in none or in two");
    return all[index - 1]!.map((k) => byKey.get(k)!);
  }
}
