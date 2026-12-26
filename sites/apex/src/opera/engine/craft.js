// What a scene is made of besides boards: a keyed track read at a second, the dark board and its holes where a flame lights it. Shared by every piece.
import { clamp, lerp, smooth } from './theatre.js';

/** Where a keyed track stands at t: keys are [t, ...values, 'l'?]; eased between keys, evenly (a walk) when the key ends in 'l'. */
export function seg(k, t) {
  if (t <= k[0][0]) return { v: k[0].slice(1).filter((x) => x !== 'l'), walk: false };
  for (let i = 1; i < k.length; i++) if (t <= k[i][0]) {
    const a = k[i - 1], b = k[i], l = b.at(-1) === 'l', f = clamp((t - a[0]) / (b[0] - a[0])), e = l ? f : smooth(f);
    return { v: a.slice(1).filter((x) => x !== 'l').map((x, j) => lerp(x, b[j + 1], e)), walk: l && f > 0 && f < 1 };
  }
  return { v: k.at(-1).slice(1).filter((x) => x !== 'l'), walk: false };
}
/** A mask that is clear where a flame lights the dark (at [x, y] on the plate, out to r) and opaque elsewhere: one soft hole for each lamp; none when its light is out. `B`: the board it is cut in, { x0, y0, w, h } in plate units. */
export const holes = (ls, B) => ls.filter(([, r]) => r > 1).map(([a, r]) => `radial-gradient(ellipse ${((r / B.w) * 100).toFixed(2)}% ${((r / B.h) * 100).toFixed(2)}% at ${(((a[0] - B.x0) / B.w) * 100).toFixed(2)}% ${(((a[1] - B.y0) / B.h) * 100).toFixed(2)}%,transparent 0,rgba(0,0,0,.25) 35%,rgba(0,0,0,.7) 70%,#000 100%)`).join(',') || 'linear-gradient(#000,#000)';
export const lerp2 = (a, b, f) => [lerp(a[0], b[0], f), lerp(a[1], b[1], f)];

/** The dark board covers what the frame shows of the plate (and a margin), no more: it costs memory by its area. */
export const DIMB = (L) => ({ x0: L.view[0] - 260, y0: L.view[2] - 420, w: L.view[1] - L.view[0] + 520, h: L.view[3] - L.view[2] + 520 });

/** Which cut of a set a window gets: the nearest in shape (width over height of what is left for the stage). The poster's rules in player/page.css follow these thresholds. */
export const cutFor = (aspect) => (aspect < 0.74 ? 'narrow' : aspect < 1.25 ? 'mid' : 'wide');
