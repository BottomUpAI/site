// Where oat flakes may lie, and what they are called. Pure arithmetic on the lattice's own units (cells), so the tests can run it.
import { SIDE, type Flake } from "./mould.ts";

export const MAX = 8;
export const REACH = 150;                    // a flake lies within this many cells of the dish's centre: a finger on the glass's edge then scrolls the page
const C = SIDE / 2;

export function clampToDish(x: number, y: number): Flake {
  const d = Math.hypot(x - C, y - C);
  return d <= REACH ? { x, y } : { x: C + ((x - C) * REACH) / d, y: C + ((y - C) * REACH) / d };
}

/** The place in the dish that is furthest from every flake (and from the lamp's pool), for "Put down a flake" with no pointer. */
export function freeSpot(flakes: Flake[], pool?: { x: number; y: number; r: number }): Flake {
  let best = { x: C, y: C }, bd = -1;
  for (let y = C - REACH; y <= C + REACH; y += 12) for (let x = C - REACH; x <= C + REACH; x += 12) {
    if (Math.hypot(x - C, y - C) > REACH - 10) continue;
    let d = Math.min(...flakes.map((f) => Math.hypot(f.x - x, f.y - y)), 1e9);
    if (pool) d = Math.min(d, Math.hypot(pool.x - x, pool.y - y) - pool.r + 20);
    if (d > bd) { bd = d; best = { x, y }; }
  }
  return best;
}

/** A plain name for where a flake lies, for the screen reader and for its label. */
export function placeName(f: Flake): string {
  const dx = f.x - C, dy = f.y - C, d = Math.hypot(dx, dy);
  if (d < 40) return "the middle of the dish";
  const v = Math.abs(dy) > 0.38 * d ? (dy < 0 ? "upper" : "lower") : "", h = Math.abs(dx) > 0.38 * d ? (dx < 0 ? "left" : "right") : "";
  return `the ${h ? [v, h].filter(Boolean).join(" ") : v === "upper" ? "top" : "bottom"} of the dish`;
}

export const nudge = (f: Flake, dx: number, dy: number): Flake => clampToDish(f.x + dx, f.y + dy);
