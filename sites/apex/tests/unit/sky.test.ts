// The sky over home's ship: the sun, the moon, the ship's bells, and the title's ink on every sky of a year.
import { describe, expect, test } from "vitest";
import { contrast } from "@bottomuplabs/ui/contrast";
import { HOME_ZONE } from "@bottomuplabs/ui/live/core";
import { INK, minutesInZone, moonAt, skyAt, sunAt, watchAt } from "../../src/lib/sky";

describe("the sun over New York", () => {
  test("noon on the solstices", () => {
    // 2026-12-21 about 12:00 local (17:00 UTC): the winter sun is near its lowest noon, about 26 degrees.
    const w = sunAt(new Date("2026-12-21T17:02:00Z"));
    expect(w.alt).toBeGreaterThan(24);
    expect(w.alt).toBeLessThan(28);
    const s = sunAt(new Date("2026-06-21T16:57:00Z"));
    expect(s.alt).toBeGreaterThan(70);
    expect(s.alt).toBeLessThan(74);
  });
  test("dark at 3 am, up at 1 pm", () => {
    expect(sunAt(new Date("2026-12-24T08:00:00Z")).alt).toBeLessThan(-20);
    expect(sunAt(new Date("2026-12-24T18:40:00Z")).alt).toBeGreaterThan(20);
  });
});

describe("the moon", () => {
  test("a known full moon (2026-12-24 is near the full: 24 Dec 2026 01:28 UTC)", () => {
    const m = moonAt(new Date("2026-12-24T01:28:00Z"));
    expect(m.lit).toBeGreaterThan(0.97);
  });
  test("a known new moon", () => {
    expect(moonAt(new Date("2026-12-09T23:52:00Z")).lit).toBeLessThan(0.03);
  });
});

describe("the ship's bells", () => {
  const at = (h: number, m: number) => watchAt(h * 60 + m);
  test("the afternoon watch", () => {
    expect(at(13, 40)).toEqual({ name: "Afternoon watch", bells: 3, words: "three bells" });
    expect(at(12, 30).bells).toBe(1);
    expect(at(12, 0).bells).toBe(8);
    expect(at(15, 59).bells).toBe(7);
    expect(at(16, 0)).toMatchObject({ name: "First dog watch", bells: 8 });
  });
  test("the dog watches", () => {
    expect(at(17, 45).bells).toBe(3);
    expect(at(18, 0)).toMatchObject({ name: "Last dog watch", bells: 4 });
    expect(at(18, 30).bells).toBe(1);
    expect(at(19, 59).bells).toBe(3);
    expect(at(20, 0)).toMatchObject({ name: "First watch", bells: 8 });
  });
  test("midnight and the wrap", () => {
    expect(at(0, 0)).toMatchObject({ name: "Middle watch", bells: 8 });
    expect(at(23, 59).bells).toBe(7);
    expect(watchAt(-1).name).toBe("First watch");
  });
  test("one bell is singular", () => {
    expect(at(0, 30).words).toBe("one bell");
  });
});

describe("the title is readable on every sky of a year", () => {
  test("ink against the top and middle of the sky, every ten minutes of 24 days spread over a year", () => {
    let worst = 99;
    for (let d = 0; d < 360; d += 15) {
      for (let min = 0; min < 1440; min += 10) {
        const t = new Date(Date.UTC(2026, 0, 1 + d, 0, 0) + min * 60000);
        const sky = skyAt(t);
        const ink = INK[sky.ink];
        for (const k of ["--sky-top", "--sky-mid"] as const) {
          const c = contrast(ink, sky.vars[k]!);
          worst = Math.min(worst, c);
          expect(c, `${t.toISOString()} ${k} ${sky.vars[k]} ink ${ink}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
    expect(worst).toBeGreaterThanOrEqual(4.5);
  });
  test("the zone helper agrees with the clock", () => {
    expect(minutesInZone(new Date("2026-12-24T18:40:00Z"), HOME_ZONE)).toBe(13 * 60 + 40);
    expect(minutesInZone(new Date("2026-07-01T04:00:00Z"), HOME_ZONE)).toBe(0);
  });
});
