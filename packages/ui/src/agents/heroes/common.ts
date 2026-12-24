// The shared base of the nine first-days heroes (lintel, tickwright, detent, isobath, collator, hindcast,
// halfrung, concordator, evenhand). Every hero is a pure function: a reading (or nothing) in, one escaped
// HTML string out. A reading that is absent, stale, malformed, negative, fractional or huge is drawn as
// "not reported": the same full picture, with every counted unit neutral and unlit, and never a digit or a zero.
// Colours come only from CSS variables (the agent's palette block) through the hf-, hk- and hs- classes
// (fill, stroke, stop-colour) of agents-hero-common.css and the hero's own css. No style attributes, no
// script, nothing animated.
import { esc, num } from "../text";

export { esc, num };

export type State = "ok" | "missing";
/** a reading after the guard: value and of are whole counts, or both null and missing is true */
export interface Reading {
  missing: boolean;
  value: number | null;
  of: number | null;
}
/** the same, once known to be real */
export interface Real {
  missing: false;
  value: number;
  of: number;
}
/** what a hero draws: its object in the middle square (drawn in full material when the reading is missing too, its counted units unlit), and its plain word */
export type Drawn = { body: string; word: string };
export interface HeroSpec {
  handle: string;
  name: string;
  office: string;
  /** what the count counts, said plainly: "Backups fresh" */
  caption: string;
  /** the plate label in the picture */
  label: string;
  /** one plain sentence on how to read the picture (third person, ours) */
  means: string;
  /** how many marks this hero can draw before it must scale (the drawn units), and a fallback `of` for a picture with no reading */
  cap: number;
  dflt: number;
  draw: (K: Kit, r: Reading) => Drawn;
  /** what a real reading says to a screen reader and in the figure, when it is not "N of M" (the feed sends no M) */
  said?: (value: number) => string;
  /** a hero whose picture cannot hold a count past `over`: a valid count above it is drawn as a full picture and said as "more than N" (never "not reported": the reading is real) */
  over?: number;
  saidOver?: (over: number) => string;
}

const isCount = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 100000;
const isOf = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 100;
const goodAt = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.length <= 40 && Number.isFinite(Date.parse(v)));

/** the one place that decides a hero's reading is missing, from the payload and never from the state flag alone.
    Every hero draws units, so a reading without a whole `of` (1 to 100), or with more than `of`, is missing.
    Only a reading whose state is exactly "ok" is drawn: stale, missing, absent or any other state ("bad", 7, "<script>")
    is not reported. A malformed `at` makes the whole reading malformed. */
export function guard(reading: unknown): Reading {
  const q: Record<string, unknown> = reading && typeof reading === "object" && !Array.isArray(reading) ? (reading as Record<string, unknown>) : {};
  const bad = q.state !== "ok" || !isCount(q.value) || !isOf(q.of) || q.value > q.of || !goodAt(q.at);
  return bad ? { missing: true, value: null, of: null } : { missing: false, value: q.value as number, of: q.of as number };
}

let uid = 0;
const nid = (p: string) => `h${++uid}${p}`;
export const resetIds = () => {
  uid = 0;
};
export const pol = (cx: number, cy: number, rad: number, deg: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad];
};
export const P = (x: number, y: number) => `${num(x)} ${num(y)}`;

type Stop = [number, string, number?];
const stops = (list: Stop[]) => list.map(([o, k, op]) => `<stop offset="${o}" class="hs-${k}"${op != null ? ` stop-opacity="${op}"` : ""}/>`).join("");

/** private gradients, clips, filters and patterns for one svg; the ids are unique on a page through the counter */
export interface Kit {
  lin(list: Stop[], attrs?: string): string;
  rad(list: Stop[], attrs?: string): string;
  clip(inner: string): string;
  blur(sd: number): string;
  hatch(): string;
  defs(): string;
}
export function kit(): Kit {
  const d: string[] = [];
  const blurs = new Map<number, string>();
  return {
    lin(list, attrs = 'x1="0" y1="0" x2="0" y2="1"') {
      const id = nid("g");
      d.push(`<linearGradient id="${id}" ${attrs}>${stops(list)}</linearGradient>`);
      return `url(#${id})`;
    },
    rad(list, attrs = 'cx="0.5" cy="0.5" r="0.5"') {
      const id = nid("r");
      d.push(`<radialGradient id="${id}" ${attrs}>${stops(list)}</radialGradient>`);
      return `url(#${id})`;
    },
    clip(inner) {
      const id = nid("c");
      d.push(`<clipPath id="${id}">${inner}</clipPath>`);
      return `url(#${id})`;
    },
    blur(sd) {
      const have = blurs.get(sd);
      if (have) return have;
      const id = nid("b");
      d.push(`<filter id="${id}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${sd}"/></filter>`);
      const ref = `url(#${id})`;
      blurs.set(sd, ref);
      return ref;
    },
    hatch() {
      const id = nid("h");
      d.push(`<pattern id="${id}" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="9" class="h-hatch"/></pattern>`);
      return `url(#${id})`;
    },
    defs: () => d.join(""),
  };
}

/** the one plate every hero sits on (600 by 680): wall, grid, vignette and grain, brackets at the corners,
    the object in the middle square (40 to 560), one label plate. A missing reading draws the same object in full: its counted units are all unlit, and nothing says a number. */
export function plate(K: Kit, o: { body: string; missing: boolean; label: string; aria: string }): string {
  const wall = K.lin([[0, "w-hi"], [1, "w-lo"]], 'x1="0" y1="0" x2="0.4" y2="1"');
  const shade = K.rad([[0.55, "black", 0], [1, "black", 0.55]]);
  const riv = K.rad([[0, "m-hi"], [1, "m-lo"]], 'cx="0.35" cy="0.3" r="0.75"');
  const gid = nid("p");
  const grid = `<pattern id="${gid}" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M50 0H0V50" class="h-gridline"/></pattern>`;
  const edge = K.clip('<rect width="600" height="680" rx="26"/>');
  const gr = nid("n");
  const grain = `<filter id="${gr}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n"/><feColorMatrix type="matrix" values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0.9 0.9 0.9 0 -0.9"/></filter>`;
  const brackets = ([[18, 18, 1, 1], [582, 18, -1, 1], [18, 662, 1, -1], [582, 662, -1, -1]] as const)
    .map(([x, y, dx, dy]) => `<path d="M${x} ${y + dy * 54}V${y}H${x + dx * 54}" fill="none" class="h-bracket"/><circle cx="${x + dx * 9}" cy="${y + dy * 9}" r="5" fill="${riv}" class="h-rivet"/>`)
    .join("");
  return `<svg class="hero-svg" viewBox="0 0 600 680" role="img" aria-label="${o.aria}"><defs>${K.defs()}${grid}${grain}</defs>
<g clip-path="${edge}"><rect width="600" height="680" fill="${wall}"/><rect width="600" height="680" fill="url(#${gid})" opacity=".9"/><rect width="600" height="680" fill="${shade}"/><rect class="h-grain" width="600" height="680" filter="url(#${gr})"/>${brackets}${o.body}</g>
<rect x="1.5" y="1.5" width="597" height="677" rx="25" class="h-slab" fill="none"/>
<rect x="190" y="588" width="220" height="50" rx="5" class="h-plate"/><text x="300" y="621" text-anchor="middle" class="h-platetext">${esc(o.label)}</text></svg>`;
}

/** how many of n drawn marks are lit: proportional, but a real zero is none, a full count is all, and anything between never rounds to either end */
export function litOf(r: Reading, n: number): number {
  if (r.missing || !r.of || !r.value) return 0;
  if (r.value >= r.of) return n;
  return Math.min(n - 1, Math.max(1, Math.round((r.value / r.of) * n)));
}
/** how many marks to draw (one for each unit up to the cap) and how many of them are lit */
export function units(r: Reading, dflt: number, cap: number): { n: number; lit: number } {
  const n = Math.max(1, Math.min(r.of ?? dflt, cap));
  return { n, lit: litOf(r, n) };
}
export const diamond = (x: number, y: number, s: number) => `M${P(x, y - s)}L${P(x + s, y)}L${P(x, y + s)}L${P(x - s, y)}Z`;

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
export { plural };

/** render one hero: the picture, the figure and the plain word. With no real reading: the full picture with every unit unlit, and "not reported" said once (no figure, no dash). */
export function renderHero(spec: HeroSpec, reading: unknown): string {
  // a real count past what the picture can hold (a whole count to 100000, fresh, with a good time): the picture is full and says "more than N"
  const q: Record<string, unknown> = reading && typeof reading === "object" && !Array.isArray(reading) ? (reading as Record<string, unknown>) : {};
  const more = spec.over !== undefined && spec.said !== undefined && q.state === "ok" && isCount(q.value) && q.value > spec.over && isCount(q.of) && q.of >= q.value && goodAt(q.at);
  const r = more ? guard({ ...q, value: spec.over, of: spec.over }) : guard(reading);
  const said = !r.missing && r.value !== null && spec.said ? (more && spec.saidOver ? spec.saidOver(spec.over!) : spec.said(r.value)) : undefined;
  const aria = r.missing ? `${spec.caption}: not reported.` : said ? `${said}.` : `${spec.caption}: ${r.value} of ${r.of}.`;
  const K = kit();
  const o = spec.draw(K, r);
  const svg = plate(K, { body: o.body, missing: r.missing, label: spec.label, aria: esc(aria) });
  const fig = r.missing ? "" : said ? `<p class="hero-fig" aria-hidden="true">${r.value}${more ? "+" : ""}</p>` : `<p class="hero-fig" aria-hidden="true">${r.value}<span class="hero-of">of ${r.of}</span></p>`;
  const word = r.missing ? "not reported" : o.word;
  return `<div class="hero hero-${spec.handle}" data-agent="${spec.handle}" data-state="${r.missing ? "missing" : "ok"}"><div class="hero-art">${svg}</div><div class="hero-read">${fig}<p class="hero-word">${esc(word)}</p></div></div>`;
}
