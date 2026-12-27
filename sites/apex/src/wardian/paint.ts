// @ts-nocheck -- hot loops over typed arrays: the strictest config would want a guard on every index, which costs the frame rate it exists to protect (tests/unit/wardian-crystals.test.ts holds the behaviour)
// Painting a Crystal: shared by the page and by the tool that makes the stills, so the picture a browser without scripts shows is
// the one the engine makes. Pure arithmetic on arrays; nothing here touches the page. Colours are packed 0xAABBGGRR (a canvas's
// own byte order on every browser that matters).
import type { Crystal } from "./engine.ts";

export type Material = "bismuth" | "copper" | "quartz" | "snow";

export interface View { W: number; H: number; map: Int32Array; bg: Uint32Array }

/** Which cell each output pixel shows. Hex columns are `cs` wide and a cell `rs` tall; odd columns hang half a cell lower. */
export function makeMap(kind: "square" | "hex", w: number, h: number, scale: number, stretch = 1): { W: number; H: number; map: Int32Array } {
  if (kind === "square") {
    const W = w * scale, H = h * scale, map = new Int32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) map[y * W + x] = ((y / scale) | 0) * w + ((x / scale) | 0);
    return { W, H, map };
  }
  const cs = scale * 0.8660254, rs = scale * stretch;
  const W = Math.ceil(w * cs), H = Math.ceil((h + 0.5) * rs), map = new Int32Array(W * H).fill(-1);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c0 = Math.round((x - cs / 2) / cs); let best = 1e9, bi = -1;
    for (let c = c0 - 1; c <= c0 + 1; c++) {
      if (c < 0 || c >= w) continue;
      const r = Math.round(y / rs - 0.5 - (c & 1) * 0.5);
      for (let rr = r - 1; rr <= r + 1; rr++) {
        if (rr < 0 || rr >= h) continue;
        const dx = x - (c + 0.5) * cs, dy = (y - (rr + 0.5 + (c & 1) * 0.5) * rs) / stretch;
        const d = dx * dx + dy * dy; if (d < best) { best = d; bi = rr * w + c; }
      }
    }
    map[y * W + x] = bi;
  }
  return { W, H, map };
}

const pack = (r: number, g: number, b: number, a = 255) => ((a << 24) | (clamp(b) << 16) | (clamp(g) << 8) | clamp(r)) >>> 0;
const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Thin-film interference: the colour of bare metal under a film of oxide `d` nm thick (Airy's sum of the two reflections, at normal
 *  incidence; the film n 2.45 as bismuth oxide's, the metal n 2.2 + 5.5i roughly bismuth's in the visible; six wavelengths summed
 *  with rough eye weights). Returns r, g, b 0..255. */
export function filmColour(d: number): [number, number, number] {
  const n1 = 2.45, nsr = 2.2, nsi = 5.5;
  // r1 = (1 - n1)/(1 + n1), real; r2 = (n1 - ns)/(n1 + ns), complex
  const r1 = (1 - n1) / (1 + n1);
  const dr = n1 - nsr, di = -nsi, sr = n1 + nsr, si = nsi, den = sr * sr + si * si;
  const r2r = (dr * sr + di * si) / den, r2i = (di * sr - dr * si) / den;
  const L = [[440, 0.02, 0.05, 0.55], [480, 0.0, 0.2, 0.45], [520, 0.05, 0.55, 0.12], [560, 0.35, 0.5, 0.0], [600, 0.55, 0.15, 0.0], [650, 0.45, 0.0, 0.0]];
  let R = 0, G = 0, B = 0, wr = 0, wg = 0, wb = 0;
  for (const [lam, a, b, c] of L) {
    const ph = (4 * Math.PI * n1 * d) / lam, cr = Math.cos(ph), ci = Math.sin(ph);
    // (r1 + r2 e^{i ph}) / (1 + r1 r2 e^{i ph})
    const nr = r1 + r2r * cr - r2i * ci, ni = r2r * ci + r2i * cr;
    const er = 1 + r1 * (r2r * cr - r2i * ci), ei = r1 * (r2r * ci + r2i * cr);
    const refl = (nr * nr + ni * ni) / (er * er + ei * ei);
    R += refl * a; G += refl * b; B += refl * c; wr += a; wg += b; wb += c;
  }
  return [(R / wr) * 255, (G / wg) * 255, (B / wb) * 255];
}
let FILM: Uint32Array | null = null;
function film(): Uint32Array {
  if (FILM) return FILM;
  FILM = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    const [r, g, b] = filmColour((i / 255) * 260);
    // the metal's own reflectivity is about 0.65: scale and warm it, so the film's colour sits on silver
    FILM[i] = pack(r * 1.25 + 8, g * 1.2 + 6, b * 1.25 + 14);
  }
  return FILM;
}

const unpack = (c: number): [number, number, number] => [c & 255, (c >> 8) & 255, (c >> 16) & 255];
const mix = (a: number, b: number, t: number) => { const [r, g, bl] = unpack(a), [r2, g2, b2] = unpack(b); return pack(lerp(r, r2, t), lerp(g, g2, t), lerp(bl, b2, t)); };

export interface Look { stairs: number; light: [number, number]; glow: number }

/** One colour for every cell, by material, from its age and its neighbours (the lit relief). `stairs` is the layer in ticks. */
export function paintCells(e: Crystal, mat: Material, out: Uint32Array, look: Look) {
  const { n, solid, age, nb, K1 } = e, K = e.K, t = e.t, bond = e.bond;
  const sig = e.p.sigma;
  const lx = look.light[0], ly = look.light[1];
  const w = e.p.w;
  const hex = e.p.kind === "hex";
  const f = film();
  const layer = (i: number) => Math.floor((t - age[i]) / look.stairs);
  for (let i = 0; i < n; i++) {
    if (!solid[i]) {
      const hx = i % w, hy = (i / w) | 0;
      if (hx < e.x0 - 19 || hx > e.x1 + 19 || hy < e.y0 - 19 || hy > e.y1 + 19) { out[i] = 0; continue; } // beyond the room the engine settles
      // the solution: a faint haze where it is rich, none where the crystal has drunk it
      const edge = Math.min(hx - (e.x0 - 19), e.x1 + 19 - hx, hy - (e.y0 - 19), e.y1 + 19 - hy) / 8; // fades out before the edge of the room
      const a = (1 - Math.max(0, Math.min(1, e.c[i] / (sig || 1)))) ** 3 * look.glow * Math.min(1, edge);
      out[i] = a < 0.02 ? 0 : pack(246, 200, 130, a * 70);
      continue;
    }
    if (!bond[i]) { out[i] = pack(40, 34, 30); continue; } // bare rock
    // relief: the layer number is the height; a step towards the lamp is bright, away from it dark
    const Li = layer(i);
    let gx = 0, gy = 0, edge = 0;
    const x = i % w, y = (i / w) | 0;
    for (let k = 0; k < K1; k++) {
      const j = nb[i * K + k]; if (j < 0) continue;
      const Lj = bond[j] ? layer(j) : Li + 1.5; // beyond the rim the surface falls away
      if (!bond[j]) edge++;
      const dh = Math.max(-1, Math.min(1, Li - Lj)); // positive: this cell stands above that neighbour
      // direction of that neighbour on screen
      let dx: number, dy: number;
      if (hex) { dx = k < 2 ? 0 : k === 2 || k === 3 ? 1 : -1; dy = k === 0 ? -1 : k === 1 ? 1 : (k === 2 || k === 4) ? -0.5 : 0.5; } else { dx = [1, -1, 0, 0][k]; dy = [0, 0, 1, -1][k]; }
      gx += dh * dx; gy += dh * dy;
    }
    // the surface is lit from the upper left: it faces the lamp when it falls away on that side (neighbour above-left is lower)
    let shade = 1 + 0.22 * Math.max(-2, Math.min(2, gx * lx + gy * ly));
    const edgeLight = edge ? 0.12 : 0;
    const old = Math.min(1, (t - age[i]) / 3600);
    let col: number;
    if (mat === "bismuth") {
      const d = Math.min(255, Math.floor(30 + 225 * Math.sqrt((t - age[i]) / t)));
      col = f[d];
    } else if (mat === "copper") {
      col = mix(pack(232, 140, 78), pack(122, 60, 40), Math.min(1, old * 1.2)); // bright new metal, browning as it ages
      if (old > 0.8) col = mix(col, pack(70, 130, 110), (old - 0.8) * 2.5);
    } else if (mat === "quartz") {
      col = mix(pack(176, 186, 196), pack(122, 108, 98), 0.5 * Math.sin(Li * 0.9) ** 2 + 0.35 * old);
    } else {
      col = mix(pack(200, 222, 244), pack(112, 156, 204), Math.min(1, old * 1.4) * 0.8);
    }
    const [r, g, b] = unpack(col);
    out[i] = pack(r * shade * (1 + edgeLight), g * shade * (1 + edgeLight), b * shade * (1 + edgeLight));
  }
}

/** Cells to pixels: a cell's colour where there is crystal, the cloth with the haze over it elsewhere. */
export function blit(map: Int32Array, bg: Uint32Array | null, cells: Uint32Array, out: Uint32Array) {
  for (let p = 0; p < map.length; p++) {
    const i = map[p], c = i < 0 ? 0 : cells[i];
    const a = c >>> 24;
    if (a === 255) { out[p] = c; continue; }
    if (!bg) { out[p] = c; continue; } // over nothing: the page's own cloth shows through
    if (a === 0) { out[p] = bg[p]; continue; }
    out[p] = mix(bg[p], c, a / 255) | 0xff000000;
  }
}

/** The cloth the specimen lies on: dark, with the lamp's pool of light on it. */
export function makeBackground(W: number, H: number, glow: [number, number, number], cx = 0.5, cy = 0.5): Uint32Array {
  const bg = new Uint32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (x / W - cx) * 1.1, dy = (y / H - cy), r = Math.sqrt(dx * dx + dy * dy);
    const k = Math.max(0, 1 - r * 1.5) ** 1.6;
    bg[y * W + x] = pack(22 + glow[0] * k, 24 + glow[1] * k, 34 + glow[2] * k);
  }
  return bg;
}
