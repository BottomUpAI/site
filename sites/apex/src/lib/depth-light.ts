// Light by depth on home's stage (HomeStage.astro, styles/stage.css): each wave row has its own batten, a plain alpha gradient laid over it
// (and everything behind it) between the rows; so at every hour each depth has its own hue, brightness and saturation, as on the old
// stages where each row of the set had its own lamps. Pure functions of the sun's altitude (and whether it is morning), continuous in both.
//
// Think of it as light: by day the far rows are paler and hazier (the air between); as the sun goes down the sky and the far rows glow and the
// near rows go darker and cooler; at night the moon silvers the far sea and the near rows are deep. The town and the ship have their own
// light (a small filter on a static board, a halo behind the ship) so they stand out from what is behind them.
import { gelAt } from "./sky.ts";
import { ROWS, smooth } from "./stage.ts";

export type RGBA = [number, number, number, number];
type RGB = [number, number, number];
/** `t` laid over `b` (straight alpha). */
export function over(b: RGBA, t: RGBA): RGBA {
  const a = t[3] + b[3] * (1 - t[3]);
  if (a <= 0) return [0, 0, 0, 0];
  return [0, 1, 2].map((k) => (t[k]! * t[3] + b[k]! * b[3] * (1 - t[3])) / a).concat(a) as RGBA;
}
const mix3 = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((k) => a[k]! + (b[k]! - a[k]!) * t) as RGB;
const lay = (c: RGB, a: number): RGBA => [c[0], c[1], c[2], Math.max(0, Math.min(1, a))];

/** The mean colour of each row's painted board (tools/art-means.mts): what the tints are laid over. */
const ART: RGB[] = [[151, 137, 117], [126, 111, 93], [166, 139, 107], [170, 152, 126], [106, 96, 82], [162, 137, 102], [180, 147, 110], [156, 128, 97], [129, 112, 90]];
/** The least step in lightness (OKLab L) between the means of a row and the one behind it (more where the painted boards are alike), and the range they keep to. */
export const STEP = [0, 0.045, 0.08, 0.075, 0.075, 0.045, 0.12, 0.03, 0.03];
/** The same at night, where the range of lightness is narrower and not every step fits. */
const STEP_NIGHT = [0, 0.045, 0.03, 0.075, 0.075, 0.045, 0.12, 0.03, 0.03];
const L_MIN = 0.05, L_TOP = 0.95, DARK = 0.9; // the most black the nudge may lay
/** The least step in lightness asked between a row and the one behind it at sun altitude `alt`: smaller at noon (the day's near rows stay bright and part by hue and chroma), bigger in the dark. */
export function stepsAt(alt: number): number[] {
  const night = smooth((4 - alt) / 16), day = smooth((alt - 8) / 30);
  return STEP.map((x, i) => (x + (STEP_NIGHT[i]! - x) * night) * (1 + 0.15 * night) * (1 - 0.35 * day));
}
const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
/** A colour (sRGB 0..255) in OKLab. */
export function oklab(c: ArrayLike<number>): [number, number, number] {
  const [r, g, b] = [lin(c[0]!), lin(c[1]!), lin(c[2]!)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), q = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * q, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * q, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * q];
}
export const lightness = (c: ArrayLike<number>): number => oklab(c)[0];
const WHITE: RGB = [255, 244, 224], BLACK: RGB = [2, 6, 22];
/** A layer of white (or of black) that brings `c` over to lightness `L`: the smallest nudge, alpha under 0.35 for light, 0.65 for dark. */
function nudge(c: RGB, L: number): RGBA {
  const l0 = lightness(c);
  if (Math.abs(l0 - L) < 1e-3) return [0, 0, 0, 0];
  const k = L > l0 ? WHITE : BLACK;
  let lo = 0, hi = L > l0 ? 0.35 : DARK;
  for (let i = 0; i < 18; i++) {
    const m = (lo + hi) / 2;
    const q = over([c[0], c[1], c[2], 1], lay(k, m));
    if ((lightness(q) < L) === (L > l0)) lo = m;
    else hi = m;
  }
  return lay(k, (lo + hi) / 2);
}

const NAVY: RGB = [3, 10, 34];
const SILVER: RGB = [172, 198, 228];
const HAZE_W = [1, 0.56, 0.38, 0.3, 0.18, 0.08, 0.02, 0, 0];
const LIFT: RGB = [255, 228, 176];
const HAZE: RGB = [226, 238, 240];
const MIST: RGB = [190, 214, 236];
const DUSK: RGB = [6, 9, 32];

export type Light = {
  /** One tint per wave row (ROWS order, far to near). */
  rows: RGBA[];
  /** The same where a far row meets the one in front: a shade darker, so the far boards read as boards (the near ones have their own painted foam). */
  crests: RGBA[];
  /** The night over the painted sky (under the sun, the moon and the clouds). */
  dome: RGBA;
  /** The sky board (over the sun and clouds, under the far sea): the horizon's haze or glow, fading upward. */
  sky: RGBA;
  /** brightness, saturate: the town and the far ships / the ship / the beast (small boards: a filter is drawn once or on a small layer). */
  town: [number, number];
  ship: [number, number];
  beast: [number, number];
  /** The halo behind the ship, and the edge light on the town, the ship and the beast. */
  halo: RGBA;
  rim: RGBA;
  /** The footlights' strength, 0..1; the clouds' opacity. */
  foot: number;
  cloud: number;
};

/** The light at sun altitude `alt` degrees (`morning`: the sun is before noon: cooler and thinner than the same height at dusk, as gelAt). */
export function lightAt(alt: number, morning: boolean): Light {
  const g = gelAt(alt, morning);
  const mk = morning ? Math.min(1, g.a / 0.08) : 0; // how much of the morning is in the light (nothing at noon and at midnight, so the sides of noon meet)
  const air = mix3(HAZE, MIST, mk);
  const night = smooth((4 - alt) / 16); // 0 by day .. 1 from -12 degrees (the same as --night)
  const deep = smooth((-2 - alt) / 10); // the dark proper
  const dusk = smooth((18 - alt) / 22) * (1 - 0.55 * mk); // the afternoon going down .. past sunset (the morning is not dusk: it stays lighter)
  const sunlit = smooth((alt - 1) / 14) * (1 - 0.3 * mk); // the day's warm light on the near boards and the footlights' spill
  const haze = smooth((alt + 2) / 6) * (0.45 + 0.55 * smooth((alt - 4) / 22)); // the day's air between the rows, most at noon
  const glow = Math.min(1, g.a / 0.5); // the sun's gold, rose, violet
  const n = ROWS.length - 1;
  const late = smooth((10 - alt) / 10); // as the sun goes down each row further in front sees a later hour's colour: gold far off, rose, violet, near
  const tints = ROWS.map((_, i) => {
    const f = i / n; // 0 far .. 1 near
    const far = 1 - f;
    const gi = gelAt(alt - 1.4 * i * late, morning);
    const steep = Math.max(0, (i - 3) / (n - 3)); // the dark of dusk comes on step by step over the near rows
    let c: RGBA = [0, 0, 0, 0];
    c = over(c, lay(NAVY, night * (0.4 + 0.14 * f) + deep * 0.06)); // the night, deepest near
    c = over(c, lay(SILVER, night * 0.34 * far ** 1.5 * (1 - 0.5 * deep))); // the moon on the far sea
    c = over(c, lay(air, haze * 0.4 * HAZE_W[i]! * (1 - night))); // air between us and the far rows, in steps
    c = over(c, lay(LIFT, sunlit * 0.13 * f ** 1.2)); // by day the near boards are warm and bright
    c = over(c, lay(gi.rgb, gi.a * (0.85 * far ** 1.2 + 0.22 * f))); // the sun's colour, strongest far
    c = over(c, lay(DUSK, dusk * (1 - 0.6 * night) * (0.04 * f + 0.36 * steep) * (1 - 0.4 * deep))); // the near rows go dark and cool
    return c;
  });
  // Where two neighbouring rows would come out too near in lightness, the nearer is nudged (a plain layer of light or dark), the far rows lifted and the near ones sunk: always a step, never a swap (min and max are continuous)
  const seen = tints.map((t, i) => over([...ART[i]!, 1], t).slice(0, 3) as RGB);
  const L = seen.map(lightness);
  const L_MAX = L_TOP - 0.28 * night; // the moon's far sea is lighter than the near rows, not white
  const st = stepsAt(alt);
  // two ways to make the steps: lift the far rows (haze) or sink the near ones; each is monotone with the steps, so is their mean: half of the work is done by each
  const up = L.slice(), down = L.slice();
  up[n] = Math.max(up[n]!, L_MIN);
  for (let i = n - 1; i >= 0; i--) up[i] = Math.max(up[i]!, up[i + 1]! + st[i + 1]!);
  down[0] = Math.min(down[0]!, L_MAX);
  for (let i = 1; i <= n; i++) down[i] = Math.min(down[i]!, down[i - 1]! - st[i]!);
  const T = L.map((_, i) => Math.max(L_MIN, (up[i]! + down[i]!) / 2));
  T[0] = Math.min(T[0]!, L_MAX);
  // what each row can reach: its painted mean under its tint, with the most white (or black) the nudge may lay; targets outside are clamped, so the chain is made of steps the rows can really take (the far rows' haze cannot reach white)
  const hi = seen.map((c) => lightness(over([...c, 1], lay(WHITE, 0.35)).slice(0, 3) as RGB)), lo = seen.map((c) => lightness(over([...c, 1], lay(BLACK, DARK)).slice(0, 3) as RGB));
  for (let k = 0; k < 4; k++) {
    for (let i = 0; i <= n; i++) T[i] = Math.max(lo[i]!, Math.min(T[i]!, hi[i]!));
    for (let i = n; i >= 1; i--) T[i - 1] = Math.min(hi[i - 1]!, Math.max(T[i - 1]!, T[i]! + st[i]!)); // lift the row behind if the one in front cannot go lower
    for (let i = 1; i <= n; i++) T[i] = Math.max(lo[i]!, Math.min(T[i]!, T[i - 1]! - st[i]!)); // and sink the one in front
  }
  const rows = tints.map((t, i) => over(t, nudge(seen[i]!, T[i]!)));
  const crests = rows.map((c, i) => (i <= 4 ? over(c, lay(DUSK, (0.22 - 0.06 * night) * (1 - 0.15 * i))) : c));
  const sky = over(lay(air, haze * 0.1 * (1 - night)), lay(g.rgb, g.a * 0.62));
  const lift = 1 - 0.5 * night;
  return {
    rows,
    crests,
    sky,
    dome: lay([4, 12, 40], night * 0.5),
    town: [+(1.04 - 0.16 * dusk - 0.36 * night).toFixed(3), +(1.05 - 0.35 * night).toFixed(3)],
    ship: [+(1.1 - 0.08 * dusk - 0.2 * night).toFixed(3), +(1.08 - 0.2 * night).toFixed(3)],
    beast: [+(1.1 - 0.1 * dusk - 0.3 * night).toFixed(3), +(1.08 - 0.3 * night).toFixed(3)],
    halo: over(lay(HAZE, 0.12 * haze), over(lay(g.rgb, g.a * 0.7), lay(SILVER, 0.3 * night))),
    rim: over(lay(g.rgb, Math.min(0.85, g.a * 1.6) * (1 - night)), lay([170, 205, 255], 0.8 * night * lift)),
    foot: +(0.34 + 0.2 * night + 0.1 * glow).toFixed(3),
    cloud: +(1 - 0.5 * night).toFixed(3),
  };
}

/** What each row's board looks like on average under its tint (the painted mean laid under the light): for the tests and the measuring tool. */
export const rowLook = (alt: number, morning: boolean): RGB[] => lightAt(alt, morning).rows.map((t, i) => over([...ART[i]!, 1], t).slice(0, 3) as RGB);

const css = (c: RGBA) => `rgb(${c.slice(0, 3).map(Math.round).join(" ")} / ${c[3].toFixed(3)})`;
/** The light as the custom properties the stage reads (the clock writes them with the sky's, scripts/stage.ts). */
export function lightVars(alt: number, morning: boolean): Record<string, string> {
  const l = lightAt(alt, morning);
  const f = ([b, s]: [number, number]) => `brightness(${b}) saturate(${s})`;
  const v: Record<string, string> = { "--l-sky": css(l.sky), "--l-dome": css(l.dome), "--f-town": f(l.town), "--f-ship": f(l.ship), "--f-beast": f(l.beast), "--halo": css(l.halo), "--rim": css(l.rim), "--foot": String(l.foot), "--cloud-o": String(l.cloud) };
  l.rows.forEach((c, i) => ((v[`--l${i}`] = css(c)), i <= 4 && (v[`--c${i}`] = css(l.crests[i]!))));
  return v;
}
