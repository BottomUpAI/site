// The slime mould (src/wardian/mould.ts): what the rules predict shows up in the numbers they make. The model runs on the processor in the page
// too, so these tests run the real thing, not a copy. Nothing here knows a picture.
import { describe, expect, test } from "vitest";
import { Mould, SIDE, pathLength } from "../../src/wardian/mould";
import { MAX, REACH, clampToDish, freeSpot, nudge, placeName } from "../../src/wardian/mould-flakes";

const sum = (m: Mould, cx: number, cy: number, r: number) => { let s = 0; for (let j = Math.floor(cy - r); j <= cy + r; j++) for (let i = Math.floor(cx - r); i <= cx + r; i++) if ((i - cx) ** 2 + (j - cy) ** 2 <= r * r) s += m.trail[j * SIDE + i]!; return s; };
const digest = (m: Mould) => { let h = 0; for (let k = 0; k < m.n; k++) h = (Math.imul(h, 31) + Math.round(m.x[k]! * 100) + 7 * Math.round(m.y[k]! * 100)) | 0; return h; };

describe("the walkers", { timeout: 300000 }, () => {
  test("none is lost, made or put in the wall, and no two share a cell, whichever seed (and a restart) it began from", () => {
    for (const seed of [3, 4, 5, 6]) {
    const m = new Mould(seed); m.flakes = [{ x: 150, y: 190 }, { x: 240, y: 150 }]; m.shine(250, 240, 45); m.lamp = 1; m.sow(150, 190, 14); m.step(300);
    const seen = new Set<number>(); let bad = 0;
    for (let k = 0; k < m.n; k++) { const i = (m.y[k]! | 0) * SIDE + (m.x[k]! | 0); if (m.wall[i] || seen.has(i) || !Number.isFinite(m.x[k]!)) bad++; seen.add(i); }
    expect(m.n).toBe(5089); expect(bad).toBe(0); expect(seen.size).toBe(m.n);   // 5 percent of the dish: pi 180 squared is 101,788 cells
    let wallTrail = 0; for (let k = 0; k < m.trail.length; k++) if (m.wall[k]) wallTrail += m.trail[k]!;
    expect(wallTrail).toBe(0);
    }
  });

  // the web is measured as the cells that hold at least 2 of trail (the tubes are about the same width, so this goes with their length), and the
  // flakes are asked whether the web reaches them. Own measurements, 27 Dec 2026, three flakes, 5 percent walkers: seeds 2, 4 and 6 had 11,850, 11,418 and 12,077 cells at
  // 2,500 steps and 9,501, 8,390 and 9,579 at 5,500 (0.80, 0.73, 0.79); six seeds measured to 7,000 steps ended at about two thirds. Every flake joined at the end.
  const grown = new Map<string, ReturnType<typeof grow>>();   // a left-alone web is the same web whichever test asks for it (seeds 2 and 4 are asked twice): grown once, only read
  const web = (seed: number, steps: number, keep = false) => {
    if (keep) return grow(seed, steps, keep);
    const k = `${seed}/${steps}`; if (!grown.has(k)) grown.set(k, grow(seed, steps, keep));
    return grown.get(k)!;
  };
  const grow = (seed: number, steps: number, keep: boolean) => {
    const F = [{ x: 140, y: 192 }, { x: 250, y: 130 }, { x: 245, y: 270 }], m = new Mould(seed); m.flakes = F; m.sow(F[0]!.x, F[0]!.y, 14);
    const cells = () => { let c = 0; for (const v of m.trail) if (v >= 2) c++; return c; };
    m.step(2500); const early = cells();
    for (let t = 2500; t < steps; t += 500) { if (keep) m.disturb(); m.step(500); }
    return { early, late: cells(), joined: F.slice(1).every((f) => pathLength(m.trail, 2, F[0]!, f) < Infinity), m };
  };
  test("the web shortens: left alone it ends with under 85 percent of the trail it had at its widest, whatever the seed, and still joins every flake", () => {
    for (const seed of [2, 4, 6]) { const r = web(seed, 5500); expect(r.early).toBeGreaterThan(9000); expect(r.late).toBeLessThan(r.early * 0.85); expect(r.joined).toBe(true); }
  });
  test("it is the tightening that does it: the same walkers kept foraging by being disturbed keep their loops", () => {
    for (const seed of [2, 4]) { const tight = web(seed, 5500), kept = web(seed, 5500, true); expect(kept.late).toBeGreaterThan(tight.late * 1.15); }
  });

  test("the seed reaches the randomness: the same seed is the same mould, another is another", () => {
    const run = (seed: number) => { const m = new Mould(seed); m.flakes = [{ x: 150, y: 190 }]; m.sow(150, 190, 14); m.step(120); return m; };
    const a = run(11), b = run(11), c = run(12);
    expect(digest(a)).toBe(digest(b)); expect(a.trail).toEqual(b.trail);
    expect(digest(c)).not.toBe(digest(a)); expect(c.trail).not.toEqual(a.trail);
  });
});

describe("each control is a cause", { timeout: 120000 }, () => {
  test("a flake draws the trail to itself: the same walkers, with and without it", () => {
    const run = (flake: boolean) => { const m = new Mould(5); m.flakes = flake ? [{ x: 250, y: 150 }] : []; m.sow(190, 190, 20); m.step(500); return sum(m, 250, 150, 14); };
    expect(run(true)).toBeGreaterThan(run(false) * 2);
  });

  test("moving a flake moves the trail: the web runs to where it is now", () => {
    const m = new Mould(6), f = { x: 250, y: 150 }; m.flakes = [{ x: 150, y: 192 }, f]; m.sow(150, 192, 14); m.step(900);
    const before = sum(m, 250, 150, 14); f.x = 150; f.y = 290; m.step(900);
    expect(sum(m, 150, 290, 14)).toBeGreaterThan(before * 0.8 + 1); expect(sum(m, 250, 150, 14)).toBeLessThan(before * 0.5);
  });

  test("the lamp drives them out: the same walkers, with it off and on", () => {
    const run = (lamp: number) => { const m = new Mould(7); m.shine(190, 190, 40); m.lamp = lamp; m.flakes = [{ x: 190, y: 190 }]; m.sow(190, 190, 30); m.step(400); let inside = 0; for (let k = 0; k < m.n; k++) if (Math.hypot(m.x[k]! - 190, m.y[k]! - 190) < 40) inside++; return { inside, trail: sum(m, 190, 190, 36) }; };
    const dark = run(0), lit = run(1);
    expect(lit.inside).toBeLessThan(dark.inside * 0.7); expect(lit.trail).toBeLessThan(dark.trail * 0.5);
  });
});

describe("measuring a path", () => {
  test("a straight trail is as long as it is, a gap is no way through", () => {
    const t = new Float32Array(SIDE * SIDE); for (let i = 100; i <= 200; i++) t[192 * SIDE + i] = 5;
    expect(pathLength(t, 2, { x: 100, y: 192 }, { x: 200, y: 192 }, 1)).toBeCloseTo(98, 0);   // rounded: within a cell of each end
    t[192 * SIDE + 150] = 0; expect(pathLength(t, 2, { x: 100, y: 192 }, { x: 200, y: 192 }, 1)).toBe(Infinity);
    const d = new Float32Array(SIDE * SIDE); for (let i = 0; i <= 60; i++) d[(100 + i) * SIDE + 100 + i] = 5;
    expect(pathLength(d, 2, { x: 100, y: 100 }, { x: 160, y: 160 }, 0.5)).toBeCloseTo(60 * Math.SQRT2, 3);   // not Float32 rounded: a rounded total once made every path "stale" and Infinity
  });
});

describe("flakes", () => {
  test("stay on the glass, are found by the keyboard's spot, and are named plainly", () => {
    const c = SIDE / 2, f = clampToDish(c + 300, c); expect(Math.hypot(f.x - c, f.y - c)).toBeCloseTo(REACH, 5);
    expect(clampToDish(c + 20, c + 20)).toEqual({ x: c + 20, y: c + 20 });
    const fl = [{ x: c - 100, y: c }, { x: c + 100, y: c }, { x: c, y: c - 100 }], s = freeSpot(fl);   // the empty part is the bottom
    expect(s.y).toBeGreaterThan(c + 60);
    expect(Math.min(...fl.map((a) => Math.hypot(a.x - s.x, a.y - s.y)))).toBeGreaterThan(90);
    expect(placeName({ x: c - 90, y: c - 90 })).toBe("the upper left of the dish"); expect(placeName({ x: c, y: c + 120 })).toBe("the bottom of the dish"); expect(placeName({ x: c + 5, y: c })).toBe("the middle of the dish"); expect(placeName({ x: c + 120, y: c })).toBe("the right of the dish");
    expect(nudge({ x: c + REACH, y: c }, 8, 0).x).toBeLessThanOrEqual(c + REACH + 1e-9); expect(MAX).toBe(8);
  });
});
