import { describe, expect, it } from "vitest";
import { spreadLabels } from "../../src/lib/spread-labels";

const gaps = (ys: number[]) => [...ys].sort((a, b) => a - b).map((y, i, s) => y - (s[i - 1] ?? -Infinity));

describe("spreadLabels", () => {
  it("leaves labels that already have room", () => expect(spreadLabels([10, 60, 120], 0, 200, 16)).toEqual([10, 60, 120]));
  it("pushes down the ones that crowd, in the order asked", () => {
    const ys = spreadLabels([100, 98, 101], 0, 300, 16);
    expect(ys[1]).toBe(98);
    expect(ys[0]).toBe(114);
    expect(ys[2]).toBe(130);
  });
  it("pulls a crowd back up from the bottom edge", () => {
    const ys = spreadLabels([310, 312, 314], 0, 320, 16);
    expect(Math.max(...ys)).toBeLessThanOrEqual(320);
    expect(Math.min(...gaps(ys).slice(1))).toBeGreaterThanOrEqual(16);
  });
  it("keeps the gap when there is no room at all", () => expect(Math.min(...gaps(spreadLabels([5, 5, 5, 5], 0, 20, 16)).slice(1))).toBeGreaterThanOrEqual(16));
  it("answers nothing for nothing", () => expect(spreadLabels([], 0, 10, 16)).toEqual([]));
});
