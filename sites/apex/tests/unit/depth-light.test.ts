import { describe, expect, test } from "vitest";
import { BOARDS, footlight, hourOf, litMatrix, lightValues, matrixFor, type BoardId } from "../../src/lib/depth-light.ts";
import { skyAt } from "../../src/lib/sky.ts";

// The light by depth: one colour matrix per board, alpha untouched (boards stay opaque), far boards take the sky's colour and lose contrast a little,
// near boards stay dark and rich, neighbours stay apart, and over minutes nothing steps.
const at = (m: number, day = "2026-12-25") => hourOf(skyAt(new Date(Date.parse(`${day}T00:00:00-05:00`) + m * 60_000)));
const ROWS = BOARDS.filter((b) => b.z >= 0 && ["far-a", "swell", "chop-c", "ship-swell", "far-b", "chop-b", "breaker-a", "breaker-b", "foam"].includes(b.id)).map((b) => b.id as BoardId);
const ids = [...BOARDS.map((b) => b.id), "foam-lit"] as BoardId[];
const apply = (m: number[], c: [number, number, number]) => [0, 1, 2].map((r) => m[r * 5]! * c[0] + m[r * 5 + 1]! * c[1] + m[r * 5 + 2]! * c[2] + m[r * 5 + 4]!);

describe("depth light", () => {
  test("every matrix is whole, and leaves alpha exactly as it is (a board never becomes see-through, nor opaque where it was not)", () => {
    for (let m = 0; m < 1440; m += 20) for (const id of ids) {
      const v = id === "foam-lit" ? litMatrix() : matrixFor(id, at(m));
      expect(v).toHaveLength(20);
      expect(v.every(Number.isFinite)).toBe(true);
      expect(v.slice(15)).toEqual([0, 0, 0, 1, 0]);
      expect(v[3]).toBe(0); expect(v[8]).toBe(0); expect(v[13]).toBe(0); // alpha does not feed colour
    }
  });
  test("slight by day: a mid-grey board moves by less than 0.16 in any channel from noon to the afternoon, at any depth", () => {
    for (const m of [8 * 60, 12 * 60, 15 * 60 + 31]) for (const id of ids.filter((i) => i !== "foam-lit" && i !== "cloud" && i !== "sky")) {
      const o = apply(matrixFor(id, at(m)), [0.5, 0.5, 0.5]);
      for (const c of o) expect(Math.abs(c - 0.5), `${id} at ${m}`).toBeLessThan(0.16);
    }
  });
  test("morning, noon and mid-afternoon differ a little", () => {
    for (const id of ["far-a", "chop-c", "foam", "town"] as BoardId[]) {
      const [a, b, c] = [8 * 60, 12 * 60, 15 * 60 + 31].map((m) => matrixFor(id, at(m)));
      const d = (x: number[], y: number[]) => Math.max(...x.map((v, i) => Math.abs(v - y[i]!)));
      expect(d(a!, b!), `${id} morning/noon`).toBeGreaterThan(0.012);
      expect(d(b!, c!), `${id} noon/afternoon`).toBeGreaterThan(0.012);
    }
  });
  test("far boards are lighter and flatter than near ones by day; near ones are darker and richer", () => {
    const h = at(12 * 60);
    const far = apply(matrixFor("far-a", h), [0.2, 0.3, 0.4]), near = apply(matrixFor("foam", h), [0.2, 0.3, 0.4]);
    const lum = (c: number[]) => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
    expect(lum(far)).toBeGreaterThan(lum(near));
    const farHi = apply(matrixFor("far-a", h), [0.9, 0.9, 0.9]), farLo = far;
    const nearHi = apply(matrixFor("foam", h), [0.9, 0.9, 0.9]), nearLo = near;
    expect(lum(farHi) - lum(farLo)).toBeLessThan(lum(nearHi) - lum(nearLo)); // the far board's range is the shorter
  });
  test("each row is lit a little differently from the next, at every hour (the pictures' own steps are in tests/e2e/stage-light.spec.ts)", () => {
    for (let m = 0; m < 1440; m += 30) {
      const h = at(m);
      for (let i = 1; i < ROWS.length; i++) {
        const a = matrixFor(ROWS[i - 1]!, h), b = matrixFor(ROWS[i]!, h);
        expect(Math.max(...a.map((v, k) => Math.abs(v - b[k]!))), `${ROWS[i]} at ${m}`).toBeGreaterThan(0.02);
      }
    }
  });
  test("the tweaks are slight: no row is made more than 6 % brighter or darker than its depth says", () => {
    for (const b of BOARDS) expect(Math.abs((b.tw ?? 1) - 1)).toBeLessThanOrEqual(0.06 + 1e-9);
  });
  test("at night the far boards are silvered and the near ones deep", () => {
    const h = at(23 * 60);
    expect(h.night).toBeGreaterThan(0.9);
    const lum = (id: BoardId) => apply(matrixFor(id, h), [0.5, 0.5, 0.5]).reduce((p, c) => p + c, 0) / 3;
    expect(lum("far-a")).toBeGreaterThan(lum("foam") + 0.08);
  });
  test("over minutes nothing steps (no entry moves more than 0.012 in a minute), on a December day and in June", () => {
    let seen = 0;
    for (const day of ["2026-12-25", "2026-06-21"]) {
      let prev: Record<string, string> | null = null;
      for (let m = 0; m < 1440; m++) {
        const v = lightValues(at(m, day));
        if (prev) for (const id of ids) {
          const a = prev[id]!.split(" ").map(Number), b = v[id]!.split(" ").map(Number);
          // all twenty entries are looked at, and only one that steps (or is no number) is handed to expect: half a million calls to it took the test's whole time limit
          for (let i = 0; i < 20; i++) { const d = Math.abs(a[i]! - b[i]!); if (!(d < 0.012)) expect(d, `${day} ${id} entry ${i} at ${m}`).toBeLessThan(0.012); }
          seen++;
        }
        prev = v;
      }
    }
    expect(seen).toBe(2 * 1439 * ids.length); // every board, every minute of both days
  });
  test("the footlights come up as the day dims, and never take a board's opacity", () => {
    expect(footlight(at(12 * 60))).toBeLessThan(footlight(at(16 * 60 + 20)));
    expect(footlight(at(16 * 60 + 20))).toBeLessThan(footlight(at(22 * 60)) + 1e-9);
    expect(litMatrix().slice(15)).toEqual([0, 0, 0, 1, 0]);
  });
});
