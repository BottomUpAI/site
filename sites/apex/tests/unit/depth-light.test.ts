// Light by depth (lib/depth-light.ts): every wave row has its own light at every hour, and the light moves in small steps from minute to minute.
import { describe, expect, test } from "vitest";
import { lightAt, lightness, lightVars, oklab, rowLook, STEP, stepsAt } from "../../src/lib/depth-light.ts";
import { ROWS } from "../../src/lib/stage.ts";
import { gelAt, sunAt } from "../../src/lib/sky.ts";

const at = (iso: string) => sunAt(new Date(iso));
const light = (iso: string) => {
  const s = at(iso);
  return rowLook(s.alt, s.hourAngle < 0);
};
const warmth = (c: number[]) => c[0]! - c[2]!; // red less blue: higher is warmer
/** Every number of the light as it would be drawn: colours premultiplied by their alpha (a nearly clear tint has no colour to speak of), each with the size of a step that would show (colours 0..255, the rest 0..2). */
const flat = (alt: number, morning: boolean): number[] => {
  const l = lightAt(alt, morning);
  const px = (c: number[]) => [c[0]! * c[3]!, c[1]! * c[3]!, c[2]! * c[3]!, c[3]! * 255].map((v) => v / 6);
  return [...[...l.rows, l.sky, l.dome, l.halo, l.rim].flatMap(px), ...[...l.town, ...l.ship, ...l.beast, l.foot, l.cloud].map((v) => v * 40)];
};

describe("the light of each depth", () => {
  test("every number is finite and in its range, at every altitude and both sides of noon", () => {
    for (let alt = -90; alt <= 90; alt += 0.5)
      for (const morning of [true, false]) {
        const l = lightAt(alt, morning);
        expect(l.rows).toHaveLength(ROWS.length);
        for (const c of [...l.rows, l.sky, l.dome, l.halo, l.rim]) {
          expect(c.every(Number.isFinite)).toBe(true);
          for (const v of c.slice(0, 3)) expect(v >= -0.5 && v <= 255.5).toBe(true);
          expect(c[3]! >= 0 && c[3]! <= 1).toBe(true);
        }
        for (const v of [...l.town, ...l.ship, ...l.beast, l.foot, l.cloud]) expect(Number.isFinite(v) && v > 0).toBe(true);
      }
  });
  test("the custom properties are written for every row and are all there", () => {
    const v = lightVars(10, false);
    for (let i = 0; i < ROWS.length; i++) expect(v[`--l${i}`]).toMatch(/^rgb\(\d+ \d+ \d+ \/ [\d.]+\)$/);
    for (const k of ["--l-sky", "--l-dome", "--f-town", "--f-ship", "--f-beast", "--halo", "--rim", "--foot", "--cloud-o"]) expect(v[k]).toBeTruthy();
    expect(Object.values(v).join(" ")).not.toMatch(/NaN|undefined/);
  });
  test("minute by minute, over whole days (December, June, March), no channel jumps", () => {
    for (const day of ["2026-12-25", "2026-06-21", "2026-03-20"]) {
      let prev = flat(...((s) => [s.alt, s.hourAngle < 0] as [number, boolean])(at(`${day}T05:00:00Z`)));
      let worst = 0;
      for (let m = 1; m <= 1440; m++) {
        const s = at(new Date(Date.parse(`${day}T05:00:00Z`) + m * 60000).toISOString());
        const cur = flat(s.alt, s.hourAngle < 0);
        // colour channels are 0..255, everything else 0..2: judge each on its own scale
        cur.forEach((v, i) => (worst = Math.max(worst, Math.abs(v - prev[i]!))));
        prev = cur;
      }
      expect(worst, day).toBeLessThan(1); // under 6 levels of a colour channel (or .04 of an alpha) a minute (measured: 0.77 at worst)
    }
  });
  test("around the dawn and the dusk the light steps stay small, at a tenth of a degree", () => {
    for (const morning of [true, false]) {
      let prev = flat(30, morning);
      let worst = 0;
      for (let alt = 29.9; alt >= -30; alt -= 0.1) {
        const cur = flat(alt, morning);
        cur.forEach((v, i) => (worst = Math.max(worst, Math.abs(v - prev[i]!))));
        prev = cur;
      }
      expect(worst).toBeLessThan(2); // 12 in a colour channel, .05 in an alpha, in a tenth of a degree (the sun moves a quarter of a degree a minute at most)
    }
  });
  test("at noon and at midnight the morning and the evening are the same light (no jump where the hour angle changes sign)", () => {
    for (const alt of [26, -40, 60]) expect(flat(alt, true)).toEqual(flat(alt, false));
  });
  test("each depth stands apart from the one behind it (in OKLab, the board's mean under its light), at every hour and in every season's height", () => {
    for (let alt = -30; alt <= 60; alt += 1)
      for (const morning of [true, false]) {
        const looks = rowLook(alt, morning).map(oklab);
        for (let i = 1; i < looks.length; i++) expect(Math.hypot(...looks[i]!.map((v, k) => v - looks[i - 1]![k]!)), `alt ${alt} row ${i}`).toBeGreaterThan(0.1 * STEP[i]!);
      }
  });
  test("every row is lighter than the one in front of it, by 0.8 of the step asked, at every altitude (08:00, noon, dawn, dusk, night), never swapped", () => {
    for (let alt = -45; alt <= 62; alt += 1)
      for (const morning of [true, false]) {
        const L = rowLook(alt, morning).map(lightness), st = stepsAt(alt);
        for (let i = 1; i < L.length; i++) expect(L[i - 1]! - L[i]!, `alt ${alt} ${morning ? "am" : "pm"} row ${i}`).toBeGreaterThanOrEqual(0.8 * st[i]! - 1e-9);
      }
  });
  test("by day (noon) the far rows are paler than the near ones", () => {
    const L = light("2026-12-25T17:00:00Z").map(lightness);
    expect(L[0]!).toBeGreaterThan(L[3]!);
    expect(L[1]!).toBeGreaterThan(L[4]!);
    expect(L[0]!).toBeGreaterThan(L[8]!);
  });
  test("at sunset the far rows glow warm and the near rows are darker and cooler", () => {
    const L = light("2026-12-25T21:40:00Z"); // 16:40, sun just under the horizon
    const l = L.map(lightness);
    expect(l[0]!).toBeGreaterThan(l[8]!);
    expect(warmth(L[0]!)).toBeGreaterThan(warmth(L[8]!) + 10);
    expect(warmth(L[1]!)).toBeGreaterThan(warmth(L[7]!));
  });
  test("at night the moon's far sea is lighter than the near rows, which are deep", () => {
    const l = light("2026-12-26T03:00:00Z").map(lightness);
    expect(l[0]!).toBeGreaterThan(l[4]!);
    expect(l[4]!).toBeGreaterThan(l[8]! - 0.001);
    expect(l[8]!).toBeLessThan(0.45);
  });
  test("the morning is cooler than the same height of sun at dusk", () => {
    const m = lightAt(6, true), e = lightAt(6, false);
    expect(gelAt(6, true).rgb[2]).toBeGreaterThan(gelAt(6, false).rgb[2]);
    const wm = rowLook(6, true).slice(0, 4).map(warmth), we = rowLook(6, false).slice(0, 4).map(warmth);
    expect(wm.reduce((a, b) => a + b)).toBeLessThan(we.reduce((a, b) => a + b));
    expect(m.sky[3]).toBeLessThan(e.sky[3]! + 1e-9);
  });
  test("the town and the ship have their own light: dimmer town at night, the ship less so", () => {
    const day = lightAt(26, false), night = lightAt(-40, false);
    expect(night.town[0]).toBeLessThan(day.town[0]);
    expect(night.ship[0]).toBeGreaterThan(night.town[0]);
    expect(night.cloud).toBeLessThan(day.cloud);
  });
});
