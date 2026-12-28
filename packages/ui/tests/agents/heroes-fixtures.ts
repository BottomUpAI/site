// FIXTURES: made-up readings for tests and screenshots. They are labelled as fixtures and never reach a built page.
import type { HeroHandle } from "../../src/agents/heroes";

export const SAMPLE: Record<HeroHandle, { value: number; of: number }> = {
  lintel: { value: 5, of: 6 }, tickwright: { value: 11, of: 12 }, detent: { value: 3, of: 5 }, isobath: { value: 3, of: 9 },
  collator: { value: 7, of: 9 }, hindcast: { value: 4, of: 15 }, halfrung: { value: 1, of: 3 }, concordator: { value: 9, of: 27 }, evenhand: { value: 1, of: 3 }, cartulary: { value: 6, of: 10 }, stet: { value: 7, of: 10 }, sightline: { value: 5, of: 8 },
};
const at = "2026-12-23T20:20:00Z";
export const ok = (value: number, of: number) => ({ state: "ok", value, of, at, source: "fixture" });
/** a spread of good readings: none, one, middle, all, one short, and a count past what the picture can show */
export function fixtureReadings(h: HeroHandle): unknown[] {
  const s = SAMPLE[h];
  return [undefined, ok(s.value, s.of), ok(0, s.of), ok(s.of, s.of), ok(s.of - 1, s.of), ok(1, s.of), ok(37, 100), ok(100, 100), ok(0, 1), ok(1, 1)];
}
