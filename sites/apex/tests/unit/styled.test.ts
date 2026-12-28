import { describe, expect, it, vi } from "vitest";
import { styled } from "../../src/scripts/styled.ts";

type Fake = { sheet: object | null; fire: Record<string, () => void>; addEventListener: (e: string, f: () => void) => void };
const link = (sheet: object | null): Fake => { const l: Fake = { sheet, fire: {}, addEventListener: (e, f) => void (l.fire[e] = f) }; return l; };
const doc = (...links: Fake[]) => ({ querySelectorAll: () => links }) as unknown as Document;
const settled = async (p: Promise<void>) => { let done = false; void p.then(() => (done = true)); await new Promise((r) => setImmediate(r)); return done; };

describe("styled", () => {
  it("is so at once when every sheet is in", async () => expect(await settled(styled(doc(link({}), link({}))))).toBe(true));
  it("waits for each sheet that is not, whether it comes or fails", async () => {
    const a = link(null), b = link(null), p = styled(doc(link({}), a, b));
    a.fire["load"]!();
    expect(await settled(p)).toBe(false);
    b.fire["error"]!();
    expect(await settled(p)).toBe(true);
  });
  it("does not wait for ever", async () => {
    vi.useFakeTimers();
    const p = styled(doc(link(null)), 500);
    vi.advanceTimersByTime(500);
    vi.useRealTimers();
    expect(await settled(p)).toBe(true);
  });
});
