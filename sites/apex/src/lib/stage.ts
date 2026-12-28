// The painted stage on home (HomeStage.astro, src/scripts/stage.ts; LOOK=chart): where every board stands, and how the set moves.
// Pure functions of a moment (no DOM), so the build and the browser agree and a test can sweep every pose.
//
// Units: 1 u = 1% of the set's width (CSS: calc(var(--su) * n)); y is height above the floor. A board hangs from a pin: a point of
// its own picture (fractions, x right, y down). Everything is a rigid board: it slides, tilts or pivots; nothing bends or fades,
// and nothing swaps for another picture in view. What a stagehand could do with a flat board, a pin, a rail, a string or a lamp.
import { HOME_ZONE, todayIn } from "@bottomuplabs/ui/live/core";
import { minutesInZone } from "./sky.ts";


export const SET_H = 116; // the set's height in u (the clouds and the gull are tuned to it)
/** The proscenium opening is as wide as the window, up to this many u (1600 px at 6.4 px a u); a window narrower than 100 u scales the whole set down, a wider one shows more stage at the same scale, and past this the house is dark. */
export const OPEN_MAX = 250;
/** The opening's width in u for a stage `px` wide, at `su` px to the u. */
export const openingW = (px: number, su: number) => Math.min(OPEN_MAX, px / su);
/** Where a board stands across the opening: `l` from the left edge, `c` from the middle (the ship, the beast and the lamps are one group), `r` from the right edge. x is its place on a stage 100 u wide. */
export type Anchor = "l" | "c" | "r";
export const STAGE_H = 112; // the stage's height in u: heights above the floor (the rows' crests, the horizon, bodyY) are measured from its bottom

export type Part = {
  id: string;
  /** The picture's name in art/ (no tier, no extension). */
  art: string;
  /** Layer, back to front: a number, so a board can be put between two others. */
  z: number;
  /** Width in u. */
  w: number;
  pin: [number, number];
  /** Where the pin stands: x from the left, y above the floor. */
  at: [number, number];
  /** Loaded after the first screen. */
  late?: boolean;
  /** Mirrored (a board painted facing the other way). */
  flip?: boolean;
  /** Which edge or the middle of the opening it keeps its x from (default: the middle). */
  ax?: Anchor;
  /** How deep it stands in the light: 0 far .. 3 near. */
  depth: 0 | 1 | 2 | 3;
};

// The sea: rows of wave boards, back to front. `top` is the height of the board's crest line above the floor, `ar` its picture's
// height / width (set by manifest.json at build), `cam` the row's offset cam: [amplitude u, rate, phase, bob u].
export type Row = { id: string; /** u the row's boards are slid left on a wide opening, so no two rows meet in a mirror seam at the same x */ off: number; art: string; z: number; top: number; depth: 0 | 1 | 2 | 3; cam: [number, number, number, number]; flip?: boolean };
export const ROWS: Row[] = [
  { id: "far-a", off: 35, art: "swell-far-a", z: 10, top: 52, depth: 0, cam: [1.2, 0.5, 0.0, 0.15] }, // long low swells at the horizon
  { id: "swell", off: 0, art: "swell-ship", z: 20, top: 48, depth: 1, cam: [1.6, -0.6, 0.4, 0.25] },
  { id: "chop-c", off: 23, art: "chop-c", z: 30, top: 39, depth: 1, cam: [2.2, 0.7, 1.1, 0.3] },
  { id: "ship-swell", off: 81, art: "swell-far-b", z: 44, top: 34.5, depth: 2, cam: [2.4, 0.9, 2.2, 0.3] }, // the ship's own low swell: even and low, so it hides her hull's foot at every x
  { id: "far-b", off: 75, art: "chop-a", z: 64, top: 33, depth: 2, cam: [1.8, -0.7, 1.3, 0.2] }, // the beast's: his boards and their rings stand behind it; its scalloped crest is the line his head ends in (a calm band left a flat one)
  { id: "chop-b", off: 9, art: "chop-b", z: 72, top: 27, depth: 3, cam: [3, -1.1, 3.1, 0.4] },
  { id: "breaker-a", off: 69, art: "wave3", z: 76, top: 22, depth: 3, cam: [3.6, 0.8, 0.7, 0.5] }, // tall curling breakers: the foreground only, nothing stands behind them
  { id: "breaker-b", off: 31, art: "wave5", z: 80, top: 17, depth: 3, cam: [4.6, -0.9, 3.4, 0.6] },
  { id: "foam", off: 92, art: "foam-low", z: 84, top: 10.5, depth: 3, cam: [2.4, -1.3, 2.7, 0.25] },
];

const B = 3; // `depth` of the beast's boards
export const PARTS: Part[] = [
  { id: "ship", art: "ship", z: 40, w: 34, pin: [0.5, 0.86], at: [31, 32.8], depth: 2 },
  // the ship's own water: a wake streaming behind her and a wave thrown up at her bow (both ride with her, behind her swell)
  { id: "wake", art: "wake", z: 43, w: 26, pin: [0.97, 0.8], at: [18, 30.9], flip: true, depth: 2 },
  { id: "bow", art: "bow-wave", z: 43, w: 14, pin: [0.2, 0.95], at: [46, 30.9], flip: true, depth: 2 },
  // the beast, small: arms from behind, the head, the arms across the ship, the coil that holds the sailor; each comes up through its own churned ring
  { id: "curl-r", art: "arm-curl-r", z: 36, w: 13, pin: [0.5, 0.97], at: [92, 25], late: true, depth: B },
  { id: "grip-back", art: "grip-back", z: 39, w: 28, pin: [0.1, 0.95], at: [42, 31], late: true, depth: B },
  { id: "grip-front", art: "grip-front", z: 46, w: 30, pin: [0.97, 0.15], at: [60, 33], late: true, depth: B },
  { id: "head", art: "head-open", z: 48, w: 30, pin: [0.5, 0.95], at: [72, 25], late: true, depth: B },
  { id: "coil-back", art: "coil-back", z: 41, w: 16, pin: [0.5, 0.98], at: [13, 30], late: true, depth: B },
  { id: "sailor", art: "sailor-held", z: 42, w: 6.5, pin: [0.5, 0.6], at: [13, 35], late: true, depth: B },
  { id: "coil-front", art: "coil-front", z: 43, w: 14, pin: [0.5, 0.5], at: [13, 33.5], late: true, depth: B },
  { id: "churn-head", art: "churn-head", z: 63, w: 44, pin: [0.5, 0.78], at: [72, 22], late: true, depth: B },
  { id: "churn-grip", art: "churn-arm", z: 63, w: 20, pin: [0.5, 0.6], at: [57, 26], late: true, depth: B },
  { id: "churn-curl", art: "churn-arm", z: 63, w: 16, pin: [0.5, 0.6], at: [92, 25], depth: B },
];
export const EYES: Part = { id: "eyes", art: "eyes-pair", z: 37, w: 25, pin: [0.5, 0.95], at: [72, 28], late: true, depth: B };

// The rest of the set, in u.
// The harbor town is a board cut straight on one side. Mirrored it runs off the left of the set, behind the curtain (the lighthouse points out to
// open sea, the kraken's side is left clear and the sun goes down over water); unmirrored it runs off the right. Its cut side stands 0.3 u inside
// the set's edge, under the tab curtain on that side, whose cloth there is 4 u wide or more at every height the town stands at.
export const TOWN_LEFT = true;
export const COAST = { art: "coast-day", w: 62, y: 40.5, z: 12, mirror: TOWN_LEFT, x: TOWN_LEFT ? 0.3 : 100 - 0.3 - 62 };
/** Hung boards: `pin` is the point of the board's own top edge the ring is fixed to (fractions of its picture, x right, y down). */
export const CLOUDS = [
  { art: "cloud1", w: 28, x: 2, y: 77, pin: [0.42, 0.01] },
  { art: "cloud2", w: 32, x: 64, y: 77, pin: [0.45, 0.02] },
  // the middle one stands lower and to the right of the sign's lead (SIGN.bob): its body is clear of it and its wire is out of its column, at every sway
  { art: "cloud3", w: 24, x: 50, y: 68, pin: [0.52, 0.01] },
  // two more for a wide opening (not drawn on a phone): x is the share of the free width, as the first three are at 100 u
  { art: "cloud2", w: 30, x: 0.26, y: 72, pin: [0.45, 0.02], wide: true },
  { art: "cloud1", w: 26, x: 0.4, y: 60, pin: [0.42, 0.01], wide: true },
] as { art: string; w: number; x: number; y: number; pin: readonly [number, number]; wide?: boolean }[];
/** A cloud's left edge as a share of the opening's free width (the opening less the cloud): at 100 u this is the old x, wider it spreads. */
export const cloudShare = (c: (typeof CLOUDS)[number]) => (c.wide ? c.x : c.x / (100 - c.w));
/** The hung boards' planes, back to front, one each and for good: a board's wire and ring are its own children, so they stand at its depth wherever it goes. */
export const PLANES = { sun: 2, moon: 3, cloud0: 4, cloud1: 5, cloud2: 6, cloud3: 7, cloud4: 8, gull: 9 } as const;
/**
 * The painted sign (the site's name): a hung board with a plane of its own, ABOVE every board of the set and the gels and lamps' glow (z 90-94: its
 * letters keep their painted colours at every hour) and BELOW the frame (z 96), so its two wires start from behind the valance. It never overlaps the
 * curtains (below), so standing behind them costs nothing. The picture is 1516 x 501; `ring` is where each of its painted brass rings has its hole
 * (fractions of the picture, x right, y down), where the wires end; `top` is where the picture's top edge hangs below the stage's top, in u.
 * 60 u wide leaves 4.5 u of clear opening between the sign and the curtain's cloth (15.3 u from the set's edge at this height) on a phone, where the set is 100 u.
 * `bob`: the brass lead hanging under the middle, as fractions of the picture (it must hang clear of the town, the clouds and the masts).
 */
export const SIGN = { art: "sign", z: 95, w: 60, top: 17, ring: [[0.089, 0.06], [0.91, 0.06]], bob: { x: [0.465, 0.535], y: [0.72, 1] }, sway: 0.5 } as const;
/** How far the sign has swung on its wires, in degrees about the top of the stage (the board hangs by two wires; a flat board swings a little, never far). Still: none. */
export const signSway = (t: number, still: boolean) => (still ? 0 : SIGN.sway * (0.75 * Math.sin(t * 0.55 + 0.7) + 0.25 * Math.sin(t * 1.3)));
/** One ring for every hung piece (the sun's own, cut from its art): its width in u, how deep it sinks into the board's edge (fraction of its height), and where its hole is (fractions of the ring picture). */
export const RING = { w: 1.9, sink: 0.25, hole: [0.5, 0.5] as [number, number] };
export const GULL_PIN = [0.45, 0.285] as const;
/** Two far ships on the horizon of a wide opening (not drawn on a phone): x is the share of the opening's width where each stands, by its middle. */
export const FAR_SHIPS = [{ x: 0.62, w: 11, flip: false }, { x: 0.87, w: 9, flip: true }];
export const FAR_SHIP_Y = 47.4;
/** The passing ship's night: one course a day, drawn from the date in New York, so everyone who looks that night sees the same ship in the same place.
 *  She runs along a straight track at the horizon (behind the farthest swell, as the far ships stand), enters from one edge and leaves by the other, and between
 *  crossings the stage is empty. Which way, how near (size and height), how long a crossing takes, how long the stage waits and when the first crossing starts are
 *  the night's. Every crossing ends before midnight, and none is on stage at midnight, so the course never changes under a visitor's eyes. */
export type Course = { dir: 1 | -1; w: number; y: number; cross: number; cycle: number; first: number };
const hash = (str: string): number => {
  let h = 2166136261;
  for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
/** A small seeded sequence in [0, 1). */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export function courseOf(day: string): Course {
  const r = seeded(hash(`pass:${day}`));
  const near = Math.floor(r() * 3); // 0 far and small, 2 near, large and lower
  const cross = 240 + Math.floor(r() * 180); // seconds from one edge to the other
  const cycle = cross + 480 + Math.floor(r() * 600); // a crossing, then the stage waits
  return { dir: r() < 0.5 ? 1 : -1, w: [8.5, 10.5, 12.5][near]!, y: [48.4, 47.4, 46.5][near]!, cross, cycle, first: Math.floor(r() * cycle) };
}
/** How far along the track she is, 0 at the edge she enters by to 1 at the edge she leaves by; undefined while she is off the stage. `sod`: seconds since midnight in New York. */
export function passAt(c: Course, sod: number): number | undefined {
  if (sod < c.first) return undefined;
  const k = Math.floor((sod - c.first) / c.cycle);
  const into = sod - c.first - k * c.cycle;
  return into < c.cross && c.first + k * c.cycle + c.cross <= 86400 ? into / c.cross : undefined;
}
/** The New York day and the seconds since its midnight, at `ms` (the zone's offset is whole minutes, so the seconds are the clock's own). */
export function newYorkClock(ms: number): { day: string; sod: number } {
  const t = new Date(ms);
  return { day: todayIn(HOME_ZONE, t), sod: minutesInZone(t, HOME_ZONE) * 60 + t.getUTCSeconds() };
}
export const BODY_W = { sun: 14, moon: 12, gull: 7 };
export const GULL_Y = 72;
export const LAMPS = [7.2, 20.4, 34.7, 49.5, 62.2, 78.6, 92.8];
/** Wave rows are four boards side by side (every other one mirrored): the pitch is a hair under the board's width, so the sawn rims meet. */
export const ROW_W = 125, ROW_PITCH = 123.2, ROW_LEFT = -12.5, ROW_COPIES = 4;
export const TILE_PITCH = 98.8; // the valance and the footlights repeat across a wide stage

/** The ship's own ports: twelve in a row on the hull band, as fractions of the ship's picture (one lit for each agent at work). */
export const PORT = { x0: 0.13, x1: 0.73, y: 0.75, d: 0.045, n: 12 };

// ---- the hour ----

export const SKIES = ["sky-day", "sky-dusk", "sky-night"] as const;
/** The height of the horizon on the stage: the crest line of the farthest swell (a body at 0 degrees is half behind it). */
export const HORIZON_Y = 52;
/** Where the sun or the moon hangs, as a function of its true altitude in degrees: x in u from the sky's own box (390 wide), y the height of its centre above the floor.
 *  Honest and gentle: monotone in altitude; the last 8 degrees lift it clear of the water (at 9 degrees it stands 4 u above the sea), the rest climbs
 *  with the square-root-ish curve of the real day (Dec noon 26 deg, June noon 73 deg: 66 u to 72 u, under the sign); below the horizon it
 *  drops faster than it rose, so it is out of sight behind the swell by -5. */
export function bodyY(alt: number): number {
  if (alt <= 0) return HORIZON_Y + 1.6 * Math.max(alt, -12);
  return HORIZON_Y + 8 * smooth(alt / 8) + 12 * (Math.min(alt, 73) / 73) ** 0.6;
}
export function bodyAt(b: { x: number; alt: number }, W = 100, r = BODY_W.sun / 2): { x: number; y: number } {
  const x = Math.max(6, Math.min(94, (b.x / 390) * 100));
  // the sign hangs in the middle of the opening: a body standing under it is kept clear of its lower edge (never touching, whatever the swing), and the cap is let go
  // gradually beside it, so a body that drifts sideways does not jump
  const signBottom = STAGE_H - (SIGN.top + (SIGN.w * 501) / 1516);
  const side = Math.abs((x * W) / 100 - W / 2) - SIGN.w / 2 - r;
  const free = bodyY(73);
  const cap = signBottom - r - 3.2; // the ring above the disc stands 1.3 u over it, and the disc's picture a little over its middle
  return { x, y: Math.min(bodyY(b.alt), cap + (free - cap) * smooth(side / 10)) };
}
/** How much of the painted dusk and night backdrops stands over the day's (0..1 each), by the sun's altitude: a long fade, never a swap. */
export function skyMix(alt: number): { dusk: number; night: number } {
  return { dusk: smooth((6 - alt) / 6), night: smooth((-5 - alt) / 9) };
}
/** The dark part of the moon's disc, as an SVG path in a box of radius r: the lit part of the opposite phase. */
export function moonShadow(lit: number, waxing: boolean, r: number): string {
  const l = 1 - lit;
  const rx = Math.abs(1 - 2 * l) * r;
  const side = waxing ? 0 : 1; // the dark side of a waxing moon is its left
  const sweep = l > 0.5 ? 1 : 0;
  return `M0 ${-r}A${r} ${r} 0 0 ${side ? 1 : 0} 0 ${r}A${rx.toFixed(2)} ${r} 0 0 ${side ? sweep : 1 - sweep} 0 ${-r}`;
}

// ---- the kraken ----

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (t: number) => ((t = clamp(t)), t * t * (3 - 2 * t));
export const seg = (p: number, a: number, b: number) => smooth((p - a) / (b - a));
/** The order of the sequence, as stretches of P (0 under the sea, 1 the whole scene). */
export const STAGES = { churn: [0, 0.14], arm: [0.1, 0.36], head: [0.3, 0.62], grip: [0.55, 0.8], sailor: [0.66, 0.84], look: [0.84, 0.94] } as const;
export const stageAt = (p: number, k: keyof typeof STAGES) => seg(p, STAGES[k][0], STAGES[k][1]);
export const RISE_S = 5.5, SINK_S = 2.4, UP_MS = 9000;
export const STILL_P = 0.9; // the one composed pose shown when nothing may move

export type Beast = { mode: "down" | "up" | "watch"; until: number; greeted: boolean };
export const beastStart = (): Beast => ({ mode: "down", until: 0, greeted: false });
/** Only an open incident raises him: up once on arrival, then he sinks to his two eyes while it stays open; when it closes he goes. */
export function beastStep(s: Beast, incident: boolean, now: number): Beast {
  let n = { ...s };
  if (n.mode === "up" && now >= n.until) n.mode = incident ? "watch" : "down";
  if (!incident) {
    n.greeted = false;
    n.mode = "down";
  }
  if (incident && !n.greeted && n.mode !== "up") n = { mode: "up", until: now + UP_MS, greeted: true };
  return n;
}
export const beastTarget = (s: Beast) => (s.mode === "up" ? 1 : 0);
export function approach(v: number, target: number, dt: number): number {
  const d = (target > v ? 1 / RISE_S : 1 / SINK_S) * dt;
  return Math.abs(target - v) <= d ? target : v + Math.sign(target - v) * d;
}

export type Pose = [number, number, number]; // dx u, dy u (up), degrees
const wob = (t: number, f: number, ph: number, a: number) => a * Math.sin(t * f + ph);

/** A rare, small sign of him with no incident: a ripple and the tip of an arm for a few seconds, once in a long while. 0..1. */
export function sign(t: number): number {
  const c = t % 83;
  return c > 5 && c < 11 ? Math.sin(((c - 5) / 6) * Math.PI) : 0;
}

/** Every board of the beast for P and time `t`: the pose of each, and the height of his eyes above the water (0 = hidden). `lid` is how far the lids are up. */
export function beastPoses(P: number, t: number, still: boolean, sg = 0): { parts: Record<string, Pose>; shown: Record<string, boolean>; ship: Pose; lids: number; churn: number } {
  const w = still ? 0 : 1;
  const s = (k: keyof typeof STAGES) => stageAt(P, k);
  const ar = s("arm"), hd = s("head"), gp = s("grip"), sl = s("sailor"), lk = s("look");
  const parts: Record<string, Pose> = {
    "curl-r": [0, -22 * (1 - Math.max(ar, hd)), 10 * (1 - ar) + wob(t * w, 1.1, 0, 2.5 * ar)],
    head: [-2 * lk, -30 * (1 - hd) - 1 * lk, wob(t * w, 0.9, 0, 1.2 * hd) + 4 * lk],
    "grip-back": [-3 * (1 - gp), -14 * (1 - gp), -10 * (1 - gp)],
    "grip-front": [6 * (1 - gp), -12 * (1 - gp), 22 * (1 - gp) + 14 * gp + wob(t * w, 7, 0, 0.5 * seg(gp, 0.9, 1))],
    "coil-back": [0, -22 * (1 - sl), 0],
    sailor: [0, -22 * (1 - sl), wob(t * w, 1.3, 0, 2.5 * sl)],
    "coil-front": [0, -22 * (1 - sl), wob(t * w, 1.1, 0, 2 * sl)],
    // the churned rings stand a little out of the water while their board is up, and sink behind the front waves when it goes
    "churn-head": [0, -12 * (1 - s("churn")), 0],
    "churn-grip": [0, -12 * (1 - ar), 0],
    "churn-curl": [0, -12 * (1 - Math.max(ar, sg)), 0],
      };
  const shown: Record<string, boolean> = { "curl-r": ar > 0 || hd > 0, head: hd > 0, "grip-back": gp > 0, "grip-front": gp > 0, "coil-back": sl > 0, sailor: sl > 0, "coil-front": sl > 0, "churn-head": hd > 0 || P > 0, "churn-grip": ar > 0, "churn-curl": ar > 0 || sg > 0, wake: true, bow: true };
  const ship: Pose = [2 * gp, -1 * gp, 2.2 * gp + wob(t * w, 6, 0, 0.3 * seg(gp, 0.9, 1))];
  // the lids rise as he wakes (at the head's middle) and stay up
  return { parts, shown, ship, lids: seg(P, 0.42, 0.56), churn: s("churn") };
}

// ---- the sea's cams, the ship's roll, the clouds ----

export function rowPose(r: Row, t: number, still: boolean): Pose {
  if (still) return [0, 0, 0];
  const [a, k, ph, b] = r.cam;
  return [a * Math.sin(t * k + ph), b * Math.cos(t * k * 1.3 + ph), 0];
}
/** The ship's slow roll; `m` is more of it while the beast has hold of her. */
export function shipRoll(t: number, m: number, still: boolean): Pose {
  if (still) return [0, 0, 0];
  const k = 1 + 0.7 * m;
  return [0.4 * Math.sin(t * 0.5 + 2), 0.3 * Math.sin(t * 1.4 + 1), k * 1.2 * Math.sin(t * 0.9)];
}
/** A cloud drawn along its wire: ping-pong between two ends, slow. */
export function cloudX(i: number, t: number, still: boolean): number {
  if (still) return 0;
  const period = 150 + (i % 3) * 40 + Math.floor(i / 3) * 17;
  const c = ((t / period + i * 0.37) % 1 + 1) % 1;
  return (c < 0.5 ? c * 2 : 2 - c * 2) * 16 - 8;
}
/** A gull on a wire, once in a while: x across the stage in u (null: not out). */
export function gullAt(t: number, W = 100): { x: number; flap: number } | null {
  const c = t % 97;
  if (c < 60) return null;
  const f = (c - 60) / 37;
  return { x: -15 + f * (W + 30), flap: Math.sin(t * 3) };
}
/** Lightning: two flashes of a sheet behind the sky, now and then while an incident is open; 0..1. */
export function flash(t: number, open: boolean): number {
  if (!open) return 0;
  const c = t % 31;
  return c < 0.12 ? 1 : c > 0.35 && c < 0.45 ? 0.6 : 0;
}

/** The pin of the sun and of the moon: the point on its rim the ring is fixed to (fractions of the picture). */
export const HANG = { sun: [0.5, 0], moon: [0.5, 0.02] } as const;
/** Where each disc's centre is in its picture, as fractions of the picture's WIDTH (x, y down): the ring and the brass cap are above it. */
export const DISC = { sun: [0.5, 0.522], moon: [0.5, 0.5275] } as const;
/** The painted moon's disc in hundredths of the picture's width: its centre, and the radius its dark part is drawn to, just inside the pale sawn rim
 *  (measured on moon-l.webp: centre 49.85, 52.27, outer radius 49.7). The picture is taller than it is wide: the ring's plate stands above the disc. */
export const MOON_DISC = { x: 49.85, y: 52.27, r: 48.6 } as const;
/** The tab curtains (the `tab` board, mirrored for the right): u. The cloth hangs from behind the valance and its foot rests on the boards. */
/** u; `left`: where its wall side stands from the set's edge (negative: past it). */
export const TAB = { w: 18.7, h: 106, top: 2, left: -0.5 }; // painted at 269 x 1525 and drawn at that ratio: 106 u high is 18.7 u wide, never squeezed
