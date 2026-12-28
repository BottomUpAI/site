// The young crystal is not a cage round a floating cube: at every moment of growth, from the first tick, all the metal that is drawn is one piece (with its parent crystal).
// Measured on what is drawn: the shader's own inside test (bismuth-drawn.ts) over the atlas pack() fills, smoothing included. Shown wrong if the rim stands off the cube on a wire, or the stairs hang free of the core.
import { describe, expect, test } from "vitest";
import { Cluster } from "../../src/wardian/bismuth-model";
import { pieces } from "./bismuth-drawn";

const SEEDS = [1, 2, 3, 5, 7, 9, 11, 13], MOMENTS = [1, 2, 4, 8, 16, 30, 55, 90, 150, 250, 350, 500, 700, 1100, 1700, 2800], SPECK = 25;   // a speck is under 25 voxels (a voxel is one cell wide): a bit of a thin tread the grid cannot hold, not a sliver

describe("the young crystal is one piece", { timeout: 900000 }, () => {
  for (const seed of SEEDS) test(`seed ${seed}: one piece at ${MOMENTS.length} moments from the first tick to the end`, () => {
    const c = new Cluster(seed), buf = new Float32Array(144 * 2048 * 4), bad: string[] = [];
    for (const at of MOMENTS) {
      while (c.ticks < at && c.progress() < 1) { c.setLever(c.progress()); c.step(1); }
      const r = pieces(c, buf), apart = r.sizes.slice(1).filter((s) => s >= SPECK);
      if (apart.length) bad.push(`tick ${c.ticks}: ${r.pieces} pieces, apart ${apart.join("+")} of ${r.total} voxels`);
    }
    expect(bad).toEqual([]);
  });
});
