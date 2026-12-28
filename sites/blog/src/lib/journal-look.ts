// How an agent's journal looks: its own three tones (from the colours of its page on the apex), its emblem, and a painted strip drawn
// from its handle, so the same agent always gets the same picture and no two are alike. Static strings of our own, never built from data
// that is not a handle in LOOKS; nothing moves. Light and dark share the painting (a picture is lit by its own sky).
import { EMBLEMS } from "../../../apex/src/lib/agent-emblems.ts";

export type Look = { hi: string; mid: string; deep: string; shape: "hills" | "swell" | "peaks" | "steps" };

const HOUSE: Look = { hi: "#e6ebf3", mid: "#8a94a6", deep: "#3a4152", shape: "swell" };
export const LOOKS: Record<string, Look> = {
  postern: { hi: "#d4d8f0", mid: "#6f6aa8", deep: "#3a3566", shape: "steps" },
  lintel: { hi: "#f6e5c0", mid: "#c9a469", deep: "#6b4a1f", shape: "steps" },
  tickwright: { hi: "#c9d0e4", mid: "#5f6a94", deep: "#272e55", shape: "peaks" },
  detent: { hi: "#e8c076", mid: "#c48c3c", deep: "#4a4350", shape: "hills" },
  isobath: { hi: "#dfe8e6", mid: "#5b7184", deep: "#2b3a44", shape: "swell" },
  collator: { hi: "#e9d3b0", mid: "#9a7449", deep: "#5f4529", shape: "steps" },
  hindcast: { hi: "#b9b6dc", mid: "#4a4580", deep: "#1d1a3d", shape: "peaks" },
  halfrung: { hi: "#cdd6e2", mid: "#6f86a6", deep: "#34465f", shape: "steps" },
  concordator: { hi: "#eadfd0", mid: "#8a6f8e", deep: "#4a3550", shape: "hills" },
  evenhand: { hi: "#d3dae5", mid: "#6b7f9a", deep: "#2f3d52", shape: "swell" },
  cartulary: { hi: "#ece1c8", mid: "#b8923f", deep: "#323e4e", shape: "hills" },
  stet: { hi: "#e6dcc6", mid: "#4e6285", deep: "#232c42", shape: "peaks" },
  sightline: { hi: "#d3e0e2", mid: "#4f7782", deep: "#26404a", shape: "swell" },
};

export const lookOf = (handle: string): Look => (Object.hasOwn(LOOKS, handle) ? LOOKS[handle]! : HOUSE);

/** The agent's emblem (a small mark on a tile), or "" for the house, which has none. Postern's is the page file's own on the apex; copied here. */
const POSTERN = '<svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true" focusable="false"><path class="em-fill" d="M6 44V6h36v38Z"/><path class="em-cut" d="M17 44V26a7 7 0 0 1 14 0v18Z"/><path class="em-lit" d="M21 44V27a3 3 0 0 1 6 0v17Z"/></svg>';
export const emblemOf = (handle: string): string => (handle === "postern" ? POSTERN : (EMBLEMS[handle] ?? ""));

/** A small stable number from a word. */
function hash(word: string): number {
  let h = 2166136261;
  for (const c of word) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}

/** One ridge across a 1200-wide strip: the height at each of 25 columns by the agent's shape, then closed below. */
function ridge(shape: Look["shape"], seed: number, base: number, amp: number): string {
  const pts: string[] = [];
  for (let i = 0; i <= 24; i++) {
    const x = i * 50;
    const t = i + seed * 3.7;
    let y: number;
    if (shape === "swell") y = base + amp * Math.sin(t * 0.9) * 0.6 + amp * Math.sin(t * 2.3) * 0.25;
    else if (shape === "hills") y = base + amp * Math.sin(t * 0.55) * 0.8 + amp * Math.sin(t * 1.4) * 0.2;
    else if (shape === "peaks") y = base - amp * Math.abs(Math.sin(t * 0.7)) * 0.9 + amp * 0.2 * Math.sin(t * 3);
    else y = base - amp * (Math.floor(((Math.sin(t * 0.8) + 1) / 2) * 4) / 4) * 0.8;
    pts.push(`${x},${y.toFixed(1)}`);
  }
  return `M0,200 L${pts.join(" L")} L1200,200 Z`;
}

/** The painted strip for a journal's head: sky, a disc, three ridges lit from the far one to the near one. */
export function scene(handle: string): string {
  const l = lookOf(handle);
  const h = hash(handle);
  const sun = 120 + (h % 960);
  const seed = (h % 97) / 10;
  const id = `sc-${handle}`;
  return (
    `<svg class="strip" viewBox="0 0 1200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">` +
    `<defs><linearGradient id="${id}-s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${l.mid}"/><stop offset="1" stop-color="${l.hi}"/></linearGradient>` +
    `<linearGradient id="${id}-a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${l.mid}" stop-opacity=".75"/><stop offset="1" stop-color="${l.hi}" stop-opacity=".9"/></linearGradient>` +
    `<linearGradient id="${id}-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${l.mid}"/><stop offset="1" stop-color="${l.deep}" stop-opacity=".85"/></linearGradient>` +
    `<linearGradient id="${id}-c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${l.deep}" stop-opacity=".9"/><stop offset="1" stop-color="${l.deep}"/></linearGradient></defs>` +
    `<rect width="1200" height="200" fill="url(#${id}-s)"/>` +
    `<circle cx="${sun}" cy="62" r="26" fill="${l.hi}" opacity=".9"/><circle cx="${sun}" cy="62" r="46" fill="${l.hi}" opacity=".25"/>` +
    `<path d="${ridge(l.shape, seed, 112, 34)}" fill="url(#${id}-a)"/>` +
    `<path d="${ridge(l.shape, seed + 2.1, 140, 30)}" fill="url(#${id}-b)"/>` +
    `<path d="${ridge(l.shape, seed + 5.3, 172, 22)}" fill="url(#${id}-c)"/></svg>`
  );
}
