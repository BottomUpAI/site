// What both acts share: the stage's measures, the cuts of the set for a window, the clock's keyed tracks, the dark and where it is lit.
import { clamp, lerp, smooth } from '../../engine/theatre.js';

export const FEET = 1195, CLIP = 1205, EASEL = 400, CANDLE = 240, APP = 530, CHEST = 745, PEEP = [330, 512, 694], PY = 1235, WARD_FIST = [-38.5, -153], COLLAR = [-4, -207], SHOULDER = [0, -226], POLE = 300, CH = 330, PVY = 665;
export const DROPT = 0.8, FALL = 380, G = (2 * FALL) / (DROPT * DROPT), WT0 = 900;
/** The set is cut for the window it is shown in, as a stage hand trims one for a small house: `b` how far apart the things stand (1 = as first drawn), `fs` the players (`fl` the same in Act II's loft, where the ladder reaches the roof), `ps` the floor hatches, `cs` the chest; `view` the part of the plate that fills the frame: [x0, x1, y0, y1]; `win` where the moonlit window is. Plates beyond the lit box are dark timber. */
export const CUTS = {
  narrow: { b: 0.62, fs: 1.18, fl: 1.18, ps: 0.7, cs: 0.8, st: 75, view: [284, 760, 640, 1345], win: 650, plate: 'plate-narrow' },
  mid: { b: 1, fs: 1.1, fl: 1.1, ps: 1, cs: 1, st: 130, view: [176, 872, 640, 1345], win: 770, plate: 'plate' },
  wide: { b: 1.45, fs: 1.55, fl: 1.25, ps: 1.15, cs: 1.1, st: 150, view: [-384, 1408, 640, 1345], win: 960, plate: 'plate-wide' },
};
/** The trap takes a bigger player further down (the wide cut's Warden is 1.55 times as drawn): 1 up to fs 1.2. */
export const fallK = (fs) => Math.max(1, fs / 1.2);
/** Which cut a window gets: the nearest in shape (width over height of what is left for the stage). */
export const cutFor = (aspect) => (aspect < 0.74 ? 'narrow' : aspect < 1.25 ? 'mid' : 'wide');
/** A cut's x for a plate x (1060 and beyond: off, behind the right wing). */
export const xOf = (L, x) => (x >= 1060 ? L.view[1] + 60 * L.fs : 512 + (x - 512) * L.b);
export const cutOf = (o) => ({ ...CUTS[o.cut ?? 'mid'], name: o.cut ?? 'mid' });
/** Where a keyed track stands at t: keys are [t, ...values, 'l'?]; eased between keys, evenly (a walk) when the key ends in 'l'. */
export function seg(k, t) {
  if (t <= k[0][0]) return { v: k[0].slice(1).filter((x) => x !== 'l'), walk: false };
  for (let i = 1; i < k.length; i++) if (t <= k[i][0]) {
    const a = k[i - 1], b = k[i], l = b.at(-1) === 'l', f = clamp((t - a[0]) / (b[0] - a[0])), e = l ? f : smooth(f);
    return { v: a.slice(1).filter((x) => x !== 'l').map((x, j) => lerp(x, b[j + 1], e)), walk: l && f > 0 && f < 1 };
  }
  return { v: k.at(-1).slice(1).filter((x) => x !== 'l'), walk: false };
}
/** The tables, in the plate's own x (a 1060 is "off, behind the right wing"); `tab` maps them to the cut. */
/** How dark the house is: with the candle, and after it. Holes are cut where a flame (or the moon) lights it. */
export const DIM = 0.4, DARK = 0.66;
/** A mask that is clear where a flame lights the dark (at [x, y] on the plate, out to r) and opaque elsewhere: one soft hole for each lamp; none when its light is out. `B`: the board it is cut in, { x0, y0, w, h } in plate units. */
export const holes = (ls, B) => ls.filter(([, r]) => r > 1).map(([a, r]) => `radial-gradient(ellipse ${((r / B.w) * 100).toFixed(2)}% ${((r / B.h) * 100).toFixed(2)}% at ${(((a[0] - B.x0) / B.w) * 100).toFixed(2)}% ${(((a[1] - B.y0) / B.h) * 100).toFixed(2)}%,transparent 0,rgba(0,0,0,.25) 35%,rgba(0,0,0,.7) 70%,#000 100%)`).join(',') || 'linear-gradient(#000,#000)';
export const lerp2 = (a, b, f) => [lerp(a[0], b[0], f), lerp(a[1], b[1], f)];

/** The dark board covers what the frame shows of the plate (and a margin), no more: it costs memory by its area. */
export const DIMB = (L) => ({ x0: L.view[0] - 260, y0: L.view[2] - 420, w: L.view[1] - L.view[0] + 520, h: L.view[3] - L.view[2] + 520 });

/** The play's clock: Act I to 60 s, the curtain (closing, shut for the interval, opening), Act II from T2, the tag after it. */
export const END1 = 60, T2 = 70.0, SWITCH = 64.0;
/** How far the tab curtains are drawn across (0 open, 1 shut), at second t of the play. */
export const curtainAt = (t) => (t < 58.8 ? 0 : t < 61.2 ? smooth((t - 58.8) / 2.4) : t < 67.8 ? 1 : t < 70.4 ? 1 - smooth((t - 67.8) / 2.6) : 0);
