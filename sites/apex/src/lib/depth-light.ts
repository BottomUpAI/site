// The hour's light on the painted boards, by depth (Nathan, Dec 25: "I would expect the boards at different depths to be affected slightly different").
// Boards are painted wood: opaque, always. The light never lies over a board and never lets the next one show: it changes the board's OWN colours,
// by one colour matrix per board (an SVG feColorMatrix applied to the board as a filter; alpha is passed through untouched, so the board's edges and
// its opacity are exactly its own). Far boards take the sky's colour and lose a little contrast (air between); near boards stay dark and rich;
// the front row catches the footlights along its crests only (a lit copy of its picture, faded in over its top band, also at full opacity underneath).
// Everything is continuous in the sun's altitude, so over minutes nothing steps. Pure functions: tests/unit/depth-light.test.ts.
import { gelAt, type Sky } from "./sky.ts";

/** The boards, with how near each stands (0 far .. 1 near) and `tw`, a small brightness tweak of a wave row: the rows' own paint is near in tone at some crests (swell / chop-c, ship-swell / far-b ...), so the rows are given alternate +-6 % so that every crest keeps a step of colour from the row behind (found by tools/tune-rows.mts; checked in the picture by tests/e2e/stage-light.spec.ts). Rows are named by their id in ROWS (lib/stage.ts). */
export const BOARDS: readonly { id: string; z: number; tw?: number }[] = [
  { id: "far-a", z: 0 },
  { id: "swell", z: 0.12, tw: 1.06 },
  { id: "chop-c", z: 0.25, tw: 0.94 },
  { id: "ship-swell", z: 0.37, tw: 1.06 },
  { id: "far-b", z: 0.5, tw: 0.94 },
  { id: "chop-b", z: 0.62, tw: 1.02 },
  { id: "breaker-a", z: 0.74, tw: 1.06 },
  { id: "breaker-b", z: 0.87, tw: 0.94 },
  { id: "foam", z: 1, tw: 1.06 },
  { id: "town", z: 0.1, tw: 0.95 }, // the town on the far shore: seen through the same air as the far sea, but kept legible
  { id: "farship", z: 0.02 },
  { id: "ship", z: 0.6 },
  { id: "beast", z: 0.8 },
  { id: "cloud", z: 0 }, // a cloud takes the sky's own colour
  { id: "sky", z: 0 }, // the backdrop: warmed and cooled by the hour like the rest
];
export type BoardId = string;

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => ((t = clamp(t)), t * t * (3 - 2 * t));
type RGB = [number, number, number];
const hex = (c: string): RGB => [parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255];
const mixRGB = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** A 4x5 colour matrix, row-major, as feColorMatrix wants it (offsets in 0..1; the alpha row is always the identity). */
export type Matrix = number[];

/** What the hour is, in the few numbers the light needs. */
export type Hour = { night: number; warm: RGB; warmA: number; haze: RGB; morning: boolean; high: number };
export function hourOf(sky: Pick<Sky, "alt" | "night" | "hourAngle" | "vars">): Hour {
  const g = gelAt(sky.alt, sky.hourAngle < 0);
  const low = sky.vars["--sky-low"] ?? "#8aa0b8";
  return {
    night: sky.night,
    warm: [g.rgb[0] / 255, g.rgb[1] / 255, g.rgb[2] / 255],
    warmA: g.a,
    haze: hex(low),
    morning: sky.hourAngle < 0,
    high: smooth((sky.alt - 4) / 22), // 0 at the low sun, 1 at the Decembers' noon and above
  };
}

/** The matrix for a board that stands `z` near (0 far .. 1 near), kind `k`, at the hour `h`. */
export function matrixFor(id: BoardId, h: Hour): Matrix {
  const board = BOARDS.find((b) => b.id === id);
  const z = board?.z ?? 1;
  const far = 1 - z;
  const day = 1 - h.night;
  const isCloud = id === "cloud", isSky = id === "sky", isTown = id === "town";
  // air between: far boards take the sky's colour at the horizon, a little; more in the morning mist, less at noon
  const mist = (h.morning ? 0.05 : 0) * (1 - h.high);
  let k = day * (0.11 * far ** 1.4 + mist * far) + h.night * (0.22 * far ** 1.2);
  if (isTown) k *= 0.3;
  if (isCloud) k = day * 0.1 + h.night * 0.3;
  if (isSky) k = 0;
  const hazeC = mixRGB(h.haze, h.warm, clamp(h.warmA * 1.4) * 0.55 * day);
  // light on the board's own colours: the low sun's gold (stronger on far boards: the near ones are in their own shade), the night's blue (deeper near)
  const wa = clamp(h.warmA * 0.55 * (0.45 + 0.55 * far) * (isSky ? 0.7 : 1));
  const gDay: RGB = [lerp(1, h.warm[0], wa), lerp(1, h.warm[1], wa), lerp(1, h.warm[2], wa)];
  const gNight: RGB = isCloud || isSky ? [0.5, 0.58, 0.82] : [lerp(0.55, 0.36, z), lerp(0.64, 0.46, z), lerp(0.9, 0.74, z)];
  const g: RGB = mixRGB(gDay, gNight, h.night);
  // brightness: far lighter, near darker and richer; contrast the other way about
  const dayB = isSky ? 1 : 1.04 - 0.15 * z + 0.02 * h.high * far;
  const nightB = isCloud || isSky ? 1 : 1.18 - 0.2 * z;
  const b = lerp(dayB, nightB, h.night) * (board?.tw ?? 1);
  const c = isSky ? 1 : lerp(1.02 - 0.07 * far + 0.07 * z, 1 - 0.05 * far + 0.04 * z, h.night);
  const s = isSky ? 1 : lerp(1.14 + 0.14 * z + (isTown ? 0.1 : 0), 0.8 + 0.15 * z, h.night);
  // out = c * ((1-k) * diag(g*b) * Sat(s) * in + k * hazeC - .5) + .5
  const L = [0.2126, 0.7152, 0.0722];
  const m: Matrix = [];
  for (let r = 0; r < 3; r++) {
    const gain = (1 - k) * g[r]! * b * c;
    for (let col = 0; col < 3; col++) m.push(gain * (lerp(L[col]!, col === r ? 1 : 0, s) ));
    m.push(0);
    m.push(c * k * hazeC[r]! + 0.5 * (1 - c));
  }
  return [...m.slice(0, 15), 0, 0, 0, 1, 0];
}

/** The footlights' lit copy of the front row: warmer and brighter (the lamps are gold); its strength is `footlight()`. */
export function litMatrix(): Matrix {
  return [1.25, 0.1, 0, 0, 0.04, 0.05, 1.12, 0, 0, 0.02, 0, 0.05, 0.9, 0, 0, 0, 0, 0, 1, 0];
}
/** How much of the footlights' light the front row catches (0..1): the lamps are lit when the day is dim, and at their best at dusk and in the night. */
export function footlight(h: Hour): number {
  return clamp(0.32 + 0.68 * (h.night + (1 - h.night) * clamp(h.warmA * 2.5)));
}

/** Every board's matrix as the attribute value (rounded, so an unchanged hour writes nothing). */
export function lightValues(h: Hour): Record<BoardId, string> {
  const out = {} as Record<BoardId, string>;
  for (const b of BOARDS) out[b.id] = matrixFor(b.id, h).map((v) => +v.toFixed(3)).join(" ");
  out["foam-lit"] = litMatrix().join(" ");
  return out;
}
