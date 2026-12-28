// The sky over home's ship (LOOK=chart): what the clock in New York says, drawn. Pure functions of a moment, so the
// build and the browser agree and a test can sweep a year of them.
//
// Nothing here is a measurement of where Nathan is. The sun is the sun over New York (the house's time zone, HOME_ZONE),
// by the usual low-precision solar formulas; the moon's phase is the synodic month from a known new moon (the tide
// clock's method); the watch and its bells are the ship's day, counted from midnight. A reading is only as true as
// those three, and the page says so in its one caption.

const RAD = Math.PI / 180;
/** New York's latitude and longitude, degrees (west is negative): the sun over the house's zone, not over anyone's person. */
const LAT = 40.7;
const LON = -74;
const SYNODIC = 29.530588853;
/** A new moon: 2000-01-06 18:14 UTC (Meeus). */
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);

export type Sky = {
  /** Sun altitude above the horizon, degrees (negative: below). */
  alt: number;
  /** Hour angle, degrees: 0 at solar noon, negative in the morning. */
  hourAngle: number;
  /** 0 (full day) to 1 (full night). */
  night: number;
  /** Stars' opacity, 0 to 1. */
  stars: number;
  sun: { x: number; alt: number; visible: boolean };
  moon: { x: number; alt: number; visible: boolean; lit: number; waxing: boolean };
  vars: Record<string, string>;
  /** "light" ink on a dark sky, "dark" ink on a light one. */
  ink: "light" | "dark";
};

/** The sun's altitude and hour angle over New York at `t` (low-precision NOAA formulas, good to about a degree). */
export function sunAt(t: Date): { alt: number; hourAngle: number } {
  const jd = t.getTime() / 86400000 + 2440587.5;
  const n = jd - 2451545.0;
  const L = (280.46 + 0.9856474 * n) % 360;
  const g = (357.528 + 0.9856003 * n) * RAD;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const eps = (23.439 - 0.0000004 * n) * RAD;
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda));
  const gmst = (280.46061837 + 360.98564736629 * n) % 360;
  let H = (((gmst + LON) * RAD - ra) / RAD) % 360;
  if (H > 180) H -= 360;
  if (H < -180) H += 360;
  const alt = Math.asin(Math.sin(LAT * RAD) * Math.sin(dec) + Math.cos(LAT * RAD) * Math.cos(dec) * Math.cos(H * RAD)) / RAD;
  return { alt, hourAngle: H };
}

/** The moon's age in days (0 new, about 14.8 full) and the lit fraction (0 to 1). */
export function moonAt(t: Date): { age: number; lit: number; waxing: boolean } {
  const age = ((((t.getTime() - NEW_MOON) / 86400000) % SYNODIC) + SYNODIC) % SYNODIC;
  return { age, lit: (1 - Math.cos((2 * Math.PI * age) / SYNODIC)) / 2, waxing: age < SYNODIC / 2 };
}

// ---- the palette: keyframes by the sun's altitude, blended ----

type Key = { alt: number; top: string; mid: string; low: string; sea: string; deep: string; ink: "light" | "dark" };
// Checked in tests/unit/sky.test.ts: the title's ink reaches 4.5:1 on the top and the middle of the sky at every minute of a year.
const KEYS: Key[] = [
  { alt: -16, top: "#050e17", mid: "#0b1d2c", low: "#16303f", sea: "#0a2230", deep: "#04101a", ink: "light" },
  { alt: -8, top: "#101f35", mid: "#2b3a5c", low: "#8a5a6a", sea: "#1a3447", deep: "#071622", ink: "light" },
  { alt: -2, top: "#20365a", mid: "#6d5f83", low: "#e0925f", sea: "#4b5a68", deep: "#0a1c2a", ink: "light" },
  { alt: 4, top: "#2e5379", mid: "#9d8b9a", low: "#f6c27c", sea: "#5f8590", deep: "#0f2c3d", ink: "light" },
  { alt: 12, top: "#8db2c8", mid: "#c7d8d8", low: "#f5e2bc", sea: "#4f8a90", deep: "#14465a", ink: "dark" },
  { alt: 40, top: "#a5c8dc", mid: "#d4e4e6", low: "#eef0e2", sea: "#3f8590", deep: "#16505f", ink: "dark" },
];

// ---- the gels: warm light as the sun comes down, laid over the sky, the sea, the town and the ship (not over the title board or the plaques) ----

type Gel = { alt: number; rgb: [number, number, number]; a: number };
// By the sun's altitude: gold, then rose, then violet, and out by the time the night's own blue has taken over. Continuous: blended, never swapped.
const GELS: Gel[] = [
  { alt: -15, rgb: [70, 70, 170], a: 0 },
  { alt: -10, rgb: [74, 79, 176], a: 0.24 },
  { alt: -6, rgb: [122, 76, 200], a: 0.44 },
  { alt: -2.5, rgb: [226, 80, 140], a: 0.5 },
  { alt: 0, rgb: [255, 96, 90], a: 0.5 },
  { alt: 3, rgb: [255, 140, 40], a: 0.42 },
  { alt: 8, rgb: [255, 176, 60], a: 0.26 },
  { alt: 16, rgb: [255, 196, 100], a: 0.08 },
  { alt: 26, rgb: [255, 210, 130], a: 0 },
];
const COOL: [number, number, number] = [140, 170, 235];
/** The gel's colour and strength for a sun at `alt`; the dawn (`morning`) is cooler and a little weaker than the same altitude at dusk. */
export function gelAt(alt: number, morning: boolean): { rgb: [number, number, number]; a: number } {
  const lo = GELS[0]!, hi = GELS[GELS.length - 1]!;
  let rgb: [number, number, number], a: number;
  if (alt <= lo.alt || alt >= hi.alt) ({ rgb, a } = alt <= lo.alt ? lo : hi);
  else {
    const i = GELS.findIndex((g) => g.alt > alt);
    const p = GELS[i - 1]!, q = GELS[i]!;
    const t = (alt - p.alt) / (q.alt - p.alt);
    rgb = [0, 1, 2].map((k) => p.rgb[k]! + (q.rgb[k]! - p.rgb[k]!) * t) as [number, number, number];
    a = p.a + (q.a - p.a) * t;
  }
  if (morning) {
    // scaled by the gel's own strength, so noon and midnight (where it is nothing) do not jump when the hour angle changes sign
    const k = Math.min(1, a / 0.08);
    rgb = [0, 1, 2].map((c) => rgb[c]! + (COOL[c]! - rgb[c]!) * 0.4 * k) as [number, number, number];
    a *= 1 - 0.25 * k;
  }
  return { rgb: rgb.map(Math.round) as [number, number, number], a: +a.toFixed(3) };
}

export const INK = { light: "#f6ecd2", dark: "#0f1d29" } as const;
const hex = (c: string): [number, number, number] => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const mix = (a: string, b: string, t: number): string => {
  const [x, y] = [hex(a), hex(b)];
  return `#${[0, 1, 2].map((i) => Math.round(x[i]! + (y[i]! - x[i]!) * t).toString(16).padStart(2, "0")).join("")}`;
};

const lum = (c: string): number => {
  const [r, g, b] = hex(c).map((v) => ((v / 255) <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string): number => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};
/** Twilight blends can land where neither ink reads: keep the ink that reads best and, where it still falls short, move the top and middle of the sky toward its opposite until it reads (4.6:1 against both, for the title). */
function fit(p: Omit<Key, "alt">): Omit<Key, "alt"> {
  const worst = (ink: string, q: Omit<Key, "alt">) => Math.min(ratio(ink, q.top), ratio(ink, q.mid));
  const ink = worst(INK.light, p) >= worst(INK.dark, p) ? "light" : "dark";
  const toward = ink === "light" ? "#000000" : "#ffffff";
  let q = { ...p, ink: ink as "light" | "dark" };
  for (let i = 1; i <= 20 && worst(INK[ink], q) < 4.6; i++) q = { ...q, top: mix(p.top, toward, i * 0.05), mid: mix(p.mid, toward, i * 0.05) };
  return q;
}

function palette(alt: number): Omit<Key, "alt"> {
  return fit(blend(alt));
}

function blend(alt: number): Omit<Key, "alt"> {
  if (alt <= KEYS[0]!.alt) return KEYS[0]!;
  const last = KEYS[KEYS.length - 1]!;
  if (alt >= last.alt) return last;
  const i = KEYS.findIndex((k) => k.alt > alt);
  const a = KEYS[i - 1]!;
  const b = KEYS[i]!;
  const t = (alt - a.alt) / (b.alt - a.alt);
  return { top: mix(a.top, b.top, t), mid: mix(a.mid, b.mid, t), low: mix(a.low, b.low, t), sea: mix(a.sea, b.sea, t), deep: mix(a.deep, b.deep, t), ink: t < 0.5 ? a.ink : b.ink };
}


/** The sky at `t`: the colours (as custom properties for the scene), the sun and the moon's places, the stars. */
export function skyAt(t: Date): Sky {
  const { alt, hourAngle } = sunAt(t);
  const p = palette(alt);
  const night = Math.min(1, Math.max(0, (4 - alt) / 16));
  const stars = Math.min(1, Math.max(0, (-4 - alt) / 10));
  const sx = 195 + (hourAngle / 100) * 190;
  const m = moonAt(t);
  // The moon trails the sun by its age: at the full it is opposite, so it climbs as the sun sets.
  let mh = hourAngle - (360 * m.age) / SYNODIC;
  mh = ((((mh + 180) % 360) + 360) % 360) - 180;
  const malt = Math.asin(Math.cos(LAT * RAD) * Math.cos(mh * RAD)) / RAD;
  // it is up while it is really up (above 3 degrees), by day as by night: it leaves by setting, not when the sun comes up
  const moonVisible = malt > 3 && m.lit > 0.04;
  const gel = gelAt(alt, hourAngle < 0);
  const vars = {
    "--sky-top": p.top,
    "--sky-mid": p.mid,
    "--sky-low": p.low,
    "--sea-top": p.sea,
    "--sea-deep": p.deep,
    "--scene-ink": INK[p.ink],
    "--stars": stars.toFixed(2),
    "--night": night.toFixed(2),
    "--glow": Math.max(0, Math.min(1, (alt + 6) / 3)).toFixed(2),
    "--warm-rgb": gel.rgb.join(" "),
    "--warm-a": gel.a.toFixed(3),
  };
  return {
    alt,
    hourAngle,
    night,
    stars,
    sun: { x: sx, alt, visible: alt > -5 },
    moon: { x: 195 + (mh / 100) * 190, alt: malt, visible: moonVisible, lit: m.lit, waxing: m.waxing },
    vars,
    ink: p.ink,
  };
}

// ---- the ship's day ----

const WATCHES: { from: number; name: string }[] = [
  { from: 0, name: "Middle watch" },
  { from: 4, name: "Morning watch" },
  { from: 8, name: "Forenoon watch" },
  { from: 12, name: "Afternoon watch" },
  { from: 16, name: "First dog watch" },
  { from: 18, name: "Last dog watch" },
  { from: 20, name: "First watch" },
];
const NUMBER = ["", "one", "two", "three", "four", "five", "six", "seven", "eight"];

/** The ship's watch and the bells last struck, for minutes since midnight (New York). A bell is struck each half hour:
 *  one bell at the half hour after a watch begins, up to eight at its end; the dog watches are two hours, so the first
 *  ends on four bells and the last starts again at one. */
export function watchAt(minutes: number): { name: string; bells: number; words: string } {
  const m = ((minutes % 1440) + 1440) % 1440;
  const h = m / 60;
  let w = WATCHES[0]!;
  for (const x of WATCHES) if (h >= x.from) w = x;
  const k = Math.floor((m - w.from * 60) / 30);
  // Before the first half hour of a watch the last bell struck is the one that ended the watch before: eight, or four at six o'clock (the first dog watch ends on four).
  const bells = k === 0 ? (w.name === "Last dog watch" ? 4 : 8) : k;
  const words = bells === 1 ? "one bell" : `${NUMBER[bells]} bells`;
  return { name: w.name, bells, words };
}

/** The moment's hour in New York as minutes since midnight. */
export function minutesInZone(t: Date, zone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(t);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return get("hour") * 60 + get("minute");
}
