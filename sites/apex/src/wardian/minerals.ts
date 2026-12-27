// The drawers. A mineral here is a place among the kinds of growth: a lattice, the rates for each pattern of neighbours, a range of
// how rich the solution may be, and what it is painted as. The lever (0 to 1) moves along that range, on a log scale.
import { Crystal } from "./engine.ts";
import type { Material } from "./paint.ts";

export interface Mineral {
  id: "quartz" | "bismuth" | "copper" | "snow";
  name: string;
  mat: Material;
  kind: "square" | "hex";
  w: number; h: number;
  /** pixels a cell is drawn as, and the vertical stretch of a hex cell (quartz's c axis) */
  scale: number; stretch: number;
  bonds: number[]; temper: number; k0: number; noise: number;
  sigma: [number, number];
  /** cells frozen per second of watching: the pace of the time-lapse, about a minute for the whole specimen */
  cps: number;
  /** relief steps are this many ticks wide */
  stairs: number;
  wall: boolean;
  seed: (c: Crystal) => void;
}

const block = (c: Crystal, cx: number, cy: number, hw: number, hh: number) => { for (let y = cy - hh; y <= cy + hh; y++) for (let x = cx - hw; x <= cx + hw; x++) c.put(y * c.p.w + x); };

export const MINERALS: Mineral[] = [
  {
    cps: 230, id: "quartz", name: "Quartz", mat: "quartz", kind: "hex", w: 170, h: 150, scale: 3, stretch: 1.7,
    bonds: [1.3, 1.3, 1, 1, 1, 1], temper: 3, k0: 0.3, noise: 0.15, sigma: [0.04, 0.25], stairs: 20, wall: true,
    seed(c) {
      const { w, h } = c.p, cx = w >> 1;
      for (let x = 0; x < w; x++) for (let y = h - 3; y < h; y++) c.put(y * w + x, true);
      for (let x = 0; x < w; x++) if (Math.abs(x - cx) > 6) c.put((h - 4) * w + x, true);
      for (let dy = 0; dy < 4; dy++) for (let dx = -6; dx <= 6; dx++) c.put((h - 4 - dy) * w + cx + dx);
    },
  },
  {
    cps: 145, id: "bismuth", name: "Bismuth", mat: "bismuth", kind: "square", w: 140, h: 140, scale: 4, stretch: 1,
    bonds: [1, 1, 1, 1, 0.4, 0.4, 0.4, 0.4], temper: 4, k0: 3, noise: 0.15, sigma: [0.04, 0.7], stairs: 120, wall: false,
    seed: (c) => block(c, c.p.w >> 1, c.p.h >> 1, 3, 3),
  },
  {
    cps: 95, id: "copper", name: "Copper", mat: "copper", kind: "square", w: 140, h: 140, scale: 4, stretch: 1,
    bonds: [1, 1, 1, 1, 1, 1, 1, 1], temper: 1.5, k0: 30, noise: 0.15, sigma: [0.5, 3], stairs: 25, wall: false,
    seed: (c) => block(c, c.p.w >> 1, c.p.h >> 1, 2, 2),
  },
  {
    cps: 100, id: "snow", name: "Snow", mat: "snow", kind: "hex", w: 130, h: 150, scale: 4, stretch: 1,
    bonds: [1, 1, 1, 1, 1, 1], temper: 3, k0: 8, noise: 0.15, sigma: [0.15, 1], stairs: 25, wall: false,
    seed: (c) => block(c, c.p.w >> 1, c.p.h >> 1, 2, 2),
  },
];

export const sigmaAt = (m: Mineral, lever: number) => m.sigma[0] * (m.sigma[1] / m.sigma[0]) ** Math.max(0, Math.min(1, lever));

export function specimen(m: Mineral, lever: number, seed = 7): Crystal {
  const c = new Crystal({ kind: m.kind, w: m.w, h: m.h, sigma: sigmaAt(m, lever), bonds: m.bonds, temper: m.temper, k0: m.k0, diff: 1, noise: m.noise, seed });
  m.seed(c);
  return c;
}

/** How far the crystal has come, 0 to 1: its reach against the room it has. */
export function progress(m: Mineral, c: Crystal): number {
  const { w, h } = c.p, cx = w / 2, cy = h / 2;
  if (m.wall) return Math.min(1, (h - 4 - c.y0) / (h - 4 - 12));
  return Math.min(1, Math.max(cx - c.x0, c.x1 - cx, cy - c.y0, c.y1 - cy) / (Math.min(w, h) / 2 - 10));
}
