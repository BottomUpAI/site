// "Put Out by His Own Hand", Act II and the Tag. The same loft, the second try: a ladder against a tall easel, a door ajar to the next loft, and the one new machine, flats that unfold into
// cabins (J. Moynet, L'envers du theatre, 1888, figs. 54-60, pp. 249-256, "chassis a developpement"): each cabin is a back board with a side leaf on a vertical hinge pin at each edge; a leaf is
// one board with two painted faces, drawn at the width of the cosine of its fold (the outer face folded over the back, the inner one when it stands out), so no face is swapped in sight.
// Everything is a pure function of the play's clock, as in Act I: `frame2(u)` says where every board is `u` seconds into Act II (the curtain has opened by u = 0).
import { clamp, lerp, smooth, amb } from '../../engine/theatre.js';
import { FEET, CANDLE, APP, DROPT, FALL, G, WT0, PVY, CH, WARD_FIST, COLLAR, SHOULDER, POLE, CUTS, fallK, cutOf, xOf, seg, DIM, DARK, lerp2, T2 } from './stage.js';

export const DROP2 = 19.0, TRIG2 = DROP2 + 0.7, SNUFF2 = TRIG2 + 0.3, TAG = 79.0, END2 = 118.5 + T2;
/** Act II's and the Tag's lines, verbatim from research/repertoire/PIECE-B-snuffer.md; `in`/`out`: seconds on the play's clock (u + T2). */
const C = (id, i, o) => ({ id, in: T2 + i, out: T2 + o });
export const CARDS2 = [
  C('d1', 5.0, 9.2),
  C('d2', 9.7, 13.1),
  C('d3', 15.0, 17.4),
  C('d4', 24.45, 30.5),
  C('d5', 30.95, 35.4),
  C('d6', 41.0, 45.6),
  C('d7', 47.0, 51.7),
  C('d8', 52.15, 56.85),
  C('d9', 57.3, 62.0),
  C('d10', 62.45, 66.5),
  C('d11', 66.95, 69.35),
  C('d12', 69.8, 74.3),
];
export const CARDS3 = [
  C('t1', 96.0, 102.4),
  C('t2', 102.85, 106.0),
  C('t3', 106.45, 109.8),
  C('t4', 110.25, 115.4),
];
/** Reduced motion: each beat as a still (play seconds). */
export const STILLS2 = [0.5, 4.0, 7.2, 11.3, 14.5, 16.2, 18.4, 21.0, 26.7, 33.0, 39.0, 43.0, 49.0, 55.0, 60.0, 64.5, 68.0, 72.0, 76.3, 82.0, 90.0, 97.0, 104.0, 108.0, 113.0, 118.0].map((u) => T2 + u);
/** Stage noises by second (the play's clock). */
export const CUES2 = [{ t: T2 - 7.0, k: 'bump' }, { t: T2 - 5.9, k: 'bump' }, { t: T2 - 4.6, k: 'bump' }, { t: T2 + DROP2 - 0.05, k: 'run' }, { t: T2 + DROP2 + 1.05, k: 'thud' },
  ...[28.8, 30.3, 31.8, 33.3].map((u) => ({ t: T2 + u, k: 'bump' })), ...[37.4, 37.95, 38.5, 39.05].map((u) => ({ t: T2 + u, k: 'creak' })), ...[79.2, 79.6, 80.0, 80.4].map((u) => ({ t: T2 + u, k: 'creak' })), { t: T2 + 90.2, k: 'bump' }, { t: T2 + 91.5, k: 'creak' }];

const NECK = [-4, -211]; // where the Apprentice's head board turns on his body (the collar lifted a little)
const RUNG = 190, XF = 20, TILT = -9, LADDER = 400; // the ladder: the rung he stands on, where its foot is (from the platform's middle), its lean, its length
const FOLD = 62; // a cabin's leaves stand open at this angle (180 is folded flat over the back)
/** Where things stand in each cut: the cabins (centre, floor, scale), where the Warden and the Doubter stand by them. */
const LAY = {
  wide: { cab: [-13, 337, 687, 1037].map((x) => [x, FEET, 1.1]), tag: [512, 1.55], ws: -200, ds: 1220 },
  mid: { cab: [[394, 901 - 0, 0.8], [654, 901, 0.8], [394, FEET, 0.8], [654, FEET, 0.8]], tag: [524, 1.0], ws: 262, ds: 788 },
  narrow: { cab: [[410, 938, 0.7], [634, 938, 0.7], [410, FEET, 0.7], [634, FEET, 0.7]], tag: [522, 1.0], ws: 372, ds: 690 },
};
const lay = (L) => { const l = LAY[L.name], X = (x) => xOf(L, x), fs = L.fl, A = X(APP), CX = Math.max(X(CANDLE), L.view[0] + 44), DX = Math.min(X(790), L.view[1] - 88 * fs + 8); return { ...l, A, CX, DX, fs, EX: Math.max(A - 64 - 70 * fs, CX + 50 * fs), HX: A + 125 * fs }; };

/** The door opens toward the house, so the Sweeper comes out past its edge in front of it; once he is back inside (INSIDE, seconds into the act) it shuts over him. */
const INSIDE = 14.3;
export const sweeperZ = (t) => (t > T2 + INSIDE && t < T2 + 60 ? '12' : '16');

/** The tables of the walkers, x in this cut. */
const walkers = {};
const tabs2 = (L) => (walkers[L.name] ??= (() => {
  const l = lay(L), off = L.view[1] + 60 * L.fs, offL = L.view[0] - 66, SA = l.A + 150 * L.fl, W = (x) => x,
    out = Math.max(0, Math.min(90 * L.fl, l.DX - 42 * L.fl - (l.A + 115))); // the Sweeper's step out of the door: as far as the wall's edge allows, so he is never behind it when he speaks
  return {
    // the Warden: on with the borrowed candle after the drop, to the right of the platform; across to the left of the cabins; later the tag
    W: [[0, off, 0, 0, 1], [23.0, off, 0, 0, 1], [26.0, SA, 0, 0, 1, 'l'], [26.3, SA, 0, 0, 1], [38.5, SA, 0, 0, 1], [40.8, l.ws, 0, 0, 1, 'l'], [41.2, l.ws, 0, 0, 1], [79.0, l.ws, 0, 0, 1], [80.0, l.ws, 0, 0, -1], [84.0, off, 0, 0, -1, 'l'],
      [92.5, off, 0, 0, 1], [96.0, l.tag[0] + 70 * l.tag[1], 0, 0, 1, 'l'], [200, l.tag[0] + 70 * l.tag[1], 0, 0, 1]],
    // the House-hand: on from the right to stand by the platform, off again in the dark
    H: [[0, off, 0, 0, 1], [8.5, off, 0, 0, 1], [11.6, l.HX, 0, 0, 1, 'l'], [11.9, l.HX, 0, 0, 1], [21.0, l.HX, 0, 0, 1], [21.3, l.HX, 0, 0, -1], [24.0, off, 0, 0, -1, 'l'], [200, off, 0, 0, -1]],
    // the Sweeper: in the doorway sweeping, steps out to speak, goes back in
    S: [[0, l.DX + 14 * L.fl, 0, 0, 1], [4.6, l.DX + 14 * L.fl, 0, 0, 1], [5.6, l.DX - out, 0, 0, 1, 'l'], [13.0, l.DX - out, 0, 0, 1], [13.1, l.DX - out, 0, 0, -1], [INSIDE, l.DX + 14 * L.fl, 0, 0, -1, 'l'], [200, l.DX + 14 * L.fl, 0, 0, -1]],
    // the Doubter: on from the right to the edge of the cabins; away again after his nod
    D: [[0, off, 0, 0, 1], [43.5, off, 0, 0, 1], [46.5, l.ds, 0, 0, 1, 'l'], [76.0, l.ds, 0, 0, 1], [76.2, l.ds, 0, 0, -1], [79.5, off, 0, 0, -1, 'l'], [200, off, 0, 0, -1]],
  };
})());

export const FALL2 = FALL + 200; // he stands on a rung, so the trap takes him a rung further: wholly below the floor line
export const fall2 = (u) => (u < DROP2 ? 0 : Math.min(0.5 * G * (u - DROP2) ** 2, FALL2));
const cardAt2 = null; // (the page asks snuffer.js, which holds all the lines)

/** A cabin (or the tag's one): the id prefix, and how its pieces sit. */
const cabinIds = ['k0', 'k1', 'k2', 'k3', 'kT'];
export const IDS2 = [];
function cabinBoards(id, cx, yf, z, q, tagc) {
  const J = (n, art, at, w, zz, o = {}) => ({ id: id + n, art, at, w, z: zz, ...o });
  const benchW = 190 * q, benchTop = yf - 56 * q, bx = cx + 28 * z, candX = bx - 50 * q;
  return [
    J('b', 'cabin-back', [cx, yf], 210 * z, 5, { pin: [0.5, 1] }), J('h', 'cabin-hatch', [cx, yf - 186.5 * z], 62 * z, 6, { pin: [0.5, 0] }),
    J('e', 'easel', [cx - 52 * z, yf], 150 * q, 7, { pin: [0.5, 1] }),
    ...(tagc ? [] : [J('a', 'apprentice', [cx + 40 * z, yf], 90 * q, 8, { pin: [0.5, 1] }), J('ah', 'apprentice-head', [cx + 40 * z, yf], 60 * q, 9, { pin: [0.5, 0.94] })]),
    J('n', 'bench', [bx, yf], benchW, tagc ? 28 : 10, { pin: [0.5, 1] }), J('c', 'candle-short', [candX, benchTop], 44 * q, tagc ? 29 : 11, { pin: [0.5, 1] }), J('f', 'flame', [candX, benchTop - 71 * q], 34 * q * 1.1, tagc ? 30 : 12, { pin: [0.5, 1] }),
    J('li', 'cabin-in', [cx - 105 * z, yf - 165 * z], 110 * z, 13, { pin: [0, 0.5] }), J('lo', 'cabin-out', [cx - 105 * z, yf - 165 * z], 110 * z, 14, { pin: [0, 0.5] }),
    J('ri', 'cabin-in', [cx + 105 * z, yf - 165 * z], 110 * z, 13, { pin: [0, 0.5] }), J('ro', 'cabin-out', [cx + 105 * z, yf - 165 * z], 110 * z, 14, { pin: [0, 0.5] }),
    J('ra', null, [0, 0], 10, 4, { cord: 1, pin: [0, 0.5], h: 6, layers: ['rope 0 0/auto 100% repeat-x'] }), J('rb', null, [0, 0], 10, 4, { cord: 1, pin: [0, 0.5], h: 6, layers: ['rope 0 0/auto 100% repeat-x'] }),
  ];
}
/** Act II's boards for a cut (the ones Act I stands too are in `boards` of snuffer.js). */
export function boards2(cut) {
  const L = { ...CUTS[cut], name: cut }, l = lay(L), { fl: fs } = L, J = (id, art, at, w, z, o = {}) => ({ id, art, at, w, z, ...o });
  const door = [l.DX, FEET], dw = 150 * fs, hinge = [l.DX - dw / 2 + 0.1533 * dw, FEET - 350 * fs + 0.5286 * 350 * fs];
  const ps = [
    J('easelT', 'easel-tall', [l.EX, FEET], 170 * fs, 20, { pin: [0.5, 1] }), J('ladder', 'ladder', [l.A + XF, FEET], 70 * fs, 2, { clip: true, pin: [0.5, 1] }),
    
    J('doorframe', 'doorframe', door, dw, 11, { pin: [0.5, 1] }), J('doorleaf', 'doorleaf', hinge, 100 * fs, 13, { pin: [0, 0.5] }), J('bucket', 'bucket', [l.DX + 70 * fs, FEET - 40 * fs], 64 * fs, 17, { pin: [0.5, 0] }),
    J('sweeper', 'sweeper', [l.DX, FEET], 100, 16, { pin: [0.5, 1] }), J('broom', 'broom', [l.DX, FEET], 36, 16, { pin: [0.5, 0.3] }),
    J('doubter', 'doubter', [L.view[1] + 60 * L.fs, FEET], 105, 26, { pin: [0.5, 1] }), J('doubterH', 'doubter-head', [L.view[1] + 60 * L.fs, FEET], 64, 27, { pin: [0.5, 0.94] }),
    J('barrel', 'barrel', [0, 0], 90, 30, { pin: [0.5, 1] }), J('thread', null, [0, 0], 10, 31, { cord: 1, pin: [0, 0.5], h: 2, css: 'background:#b9b2a0' }), J('tin', 'tin', [l.tag[0], 0], 70 * l.tag[1], 31, { pin: [0.5, 0] }),
    J('glowT', null, [0, 0], 420, 47, { pin: [0.5, 0.5], h: 420, css: 'mix-blend-mode:screen;opacity:0;pointer-events:none;background:radial-gradient(closest-side,rgba(255,176,84,.85),rgba(255,176,84,.34) 45%,rgba(255,176,84,0))' }),
  ];
  l.cab.forEach(([cx, yf, z], i) => { ps.push(...cabinBoards('k' + i, cx, yf, z, z * 0.72), J(`glowK${i}`, null, [0, 0], 380 * z, 47, { pin: [0.5, 0.5], h: 380 * z, css: 'mix-blend-mode:screen;opacity:0;pointer-events:none;background:radial-gradient(closest-side,rgba(255,176,84,.8),rgba(255,176,84,.32) 45%,rgba(255,176,84,0))' })); });
  const [tx, tz] = l.tag; ps.push(...cabinBoards('kT', tx, FEET, tz, tz * 0.95, true));
  return ps;
}
export const glows2 = ['glowK0', 'glowK1', 'glowK2', 'glowK3', 'glowT'];
for (const n of ['easelT', 'ladder', 'apprenticeH', 'doorframe', 'doorleaf', 'bucket', 'sweeper', 'broom', 'doubter', 'doubterH', 'barrel', 'thread', 'tin', 'hand2', ...glows2]) IDS2.push(n);
for (const k of cabinIds) for (const n of ['b', 'h', 'e', ...(k === 'kT' ? [] : ['a', 'ah']), 'n', 'c', 'f', 'li', 'lo', 'ri', 'ro', 'ra', 'rb']) IDS2.push(k + n);

/** Every board u seconds into Act II (u may be negative before the curtain has opened: the set stands as it will be). */
export function frame2(u, o = {}) {
  const L = cutOf(o), l = lay(L), { fl: fs, fs: pf } = L, TB = tabs2(L), A = l.A, still = !!o.still, P = {}, E = { lights: [], glows: [] };
  const a = amb({ still, life: o.life ?? 1 }), bob = (w) => (still || !w ? [0, 0] : [Math.abs(Math.sin(u * 10)) * -6, 2.2 * Math.sin(u * 10)]);
  const lit = u < SNUFF2, d0 = fall2(u), dy = d0 * fallK(fs), uu = Math.max(u, 0);
  const fist = (x, y, d, s) => { const r = (d * Math.PI) / 180, fx = WARD_FIST[0] * s * pf, fy = WARD_FIST[1] * pf; return [x + fx * Math.cos(r) - fy * Math.sin(r), y + fx * Math.sin(r) + fy * Math.cos(r)]; };
  const strike = -1100 * smooth((u - 31.0) / 3.0); // the loft's things are flown out in the dark
  const out = (id, v) => (P[id] = u > 34.6 ? null : v), up = (v, d = strike) => [v[0], v[1] + d, ...v.slice(2)];
  // --- the loft: the candle, the tall easel with the ladder against it, the machine, the door
  P.stick = u > 34.6 ? null : [l.CX, FEET + strike, 0]; P.candle = u > 34.6 ? null : [l.CX, FEET - 90 + strike, 0];
  const top = [l.CX, FEET - 90 - CH + strike], flick = a * (3 * Math.sin(u * 11) * Math.sin(u * 7.3) + 2 * Math.sin(u * 3.1));
  P.flame = lit ? [top[0], top[1] + 4, flick, 0.92 + 0.08 * Math.sin(u * 9) * a] : null;
  P.smoke = u > SNUFF2 && u <= 34.6 ? [l.CX, FEET - 95 - CH - 10 + strike, 0] : null; E.smoke = u > SNUFF2 ? clamp(1 - (u - SNUFF2 - 0.2) / 3.4) * smooth((u - SNUFF2) / 0.4) : 0;
  const gC = lit ? (0.82 + 0.1 * a * Math.sin(u * 9) * Math.sin(u * 5.3)) * smooth((u + 3) / 3) * (1 - clamp((u - (SNUFF2 - 0.1)) / 0.1)) : 0;
  if (gC > 0) { E.glows.push(['glowC', top[0], top[1], gC]); E.lights.push([top[0], top[1], 760 * gC]); }
  out('easelT', [l.EX, FEET + strike, 0]);
  const lf = [l.A + XF, FEET + dy, TILT]; out('ladder', lf);
  out('platform', [A, FEET + dy, 0]); out('slot', [A, FEET + 10, 0]); out('slotlip', [A, FEET + 10, 0]); out('flat', [A, FEET + strike, 0]);
  // the Apprentice on his rung, painting the mast; he looks at the ladder, then at his feet; he goes with the platform
  const th = (TILT * Math.PI) / 180;
  const hx = (h) => l.A + XF + h * Math.sin(th), nodA = -24 * (smooth((u - 13.4) / 0.45) - smooth((u - 14.5) / 0.45)) - 36 * smooth((u - 14.9) / 0.5);
  const dab = u < DROP2 - 1 ? a * 1.4 * Math.sin(u * 5.2) : 0, tug = u < DROP2 ? -7 * smooth((u - DROP2 + 0.7) / 0.4) : 0, bx = hx(RUNG * fs * 0.78), by = FEET + dy - RUNG * fs * 0.78;
  out('apprentice', [bx, by, dab + tug, fs, 1]);
  const nk = (x, y, d, s, k = 1) => { const r = (d * Math.PI) / 180, fx = NECK[0] * s, fy = NECK[1] * s; return [x + fx * Math.cos(r) - fy * Math.sin(r), y + fx * Math.sin(r) + fy * Math.cos(r)]; };
  const n0 = nk(bx, by, dab + tug, fs); out('apprenticeH', [n0[0], n0[1], dab + tug + nodA, fs, 1]);
  // the machine: pulley, weight, line, the check line and the hand; the cone on its lever with its cord
  const wheel = [A, 465], rise = Math.min(d0, FALL), wty = WT0 - rise, release = smooth((u - DROP2 + 0.3) / 0.3);
  out('pulley', [A, 380 + strike, 0]); out('weight', [A + 27, wty + strike, 0]);
  const hand = [A + 110 + (Math.max(A + 390, L.view[1] + 130) - A - 110) * release, WT0 + 130 + 12 * release, 0]; P.hand2 = release >= 1 || u > 31 ? null : hand;
  const wb2 = [A + 27, wty + 92], c2 = u > 29;
  E.L1 = c2 ? null : [[A - 27, wheel[1]], [A - 25, FEET + dy - 20]]; E.L2 = c2 ? null : [[A + 27, wheel[1]], [A + 27, wty - 4]]; E.L3 = c2 ? null : [wb2, release >= 1 ? [A + 27, wb2[1] + 150] : [hand[0], hand[1]]];
  const PV = [l.CX + 175, PVY], EYE = [-31, -17], RING = [A - 60, FEET + 4], tau = u - TRIG2, phi = tau <= 0 ? 0 : 28 * (smooth(tau / 0.3) + 0.07 * Math.sin(tau * 30) * Math.exp(-tau * 8) * (tau > 0.3 ? 1 : 0));
  P.snuffer = u > 34.6 ? null : [PV[0], PV[1] + strike, -phi, 0, 1];
  const r = (phi * Math.PI) / 180, eye = [PV[0] + EYE[0] * Math.cos(r) + EYE[1] * Math.sin(r), PV[1] - EYE[0] * Math.sin(r) + EYE[1] * Math.cos(r)];
  const c0 = Math.hypot(RING[0] - (PV[0] + EYE[0]), RING[1] - (PV[1] + EYE[1])), chord = Math.hypot(RING[0] - eye[0], RING[1] - eye[1]);
  const sag = Math.sqrt(Math.max(0, (c0 / 2) ** 2 - (chord / 2) ** 2)) + 26 * (1 - smooth((u - DROP2 + 0.4) / (TRIG2 - DROP2 + 0.4))) * (u < TRIG2 ? 1 : 0), nx = -(RING[1] - eye[1]) / chord, ny = (RING[0] - eye[0]) / chord;
  const mid = [(RING[0] + eye[0]) / 2 + nx * sag, (RING[1] + eye[1]) / 2 + ny * sag]; E.S1 = c2 ? null : [eye, mid]; E.S2 = c2 ? null : [mid, RING];
  // the door to the next loft, ajar; the Sweeper in it with his broom, the bucket on the floor
  const dw = 150 * fs, open = 78 - 78 * smooth((u - INSIDE) / 1.2), leafX = Math.cos((open * Math.PI) / 180);
  out('doorframe', [l.DX, FEET + strike, 0]); out('doorleaf', [l.DX - dw / 2 + 0.1533 * dw, FEET - 350 * fs + 0.5286 * 350 * fs + strike, 0, 0, Math.max(0.03, leafX)]); out('bucket', [l.DX + 70 * fs, FEET - 40 * fs + strike, 0]);
  const sw = seg(TB.S, uu), sb = bob(sw.walk), seen = u <= 34.6 && sw.v[0] > l.DX - 130 * fs; // (he is on the stage until the dark)
  P.sweeper = u > 34.6 ? null : [sw.v[0], FEET + sb[0] + strike, sb[1], fs, sw.v[3]];
  const sweep = still ? 0 : 16 * Math.sin(u * 3.4) * (1 - smooth((u - 14.5) / 1.0)), // (he stops sweeping once he has gone back through the door)
    gripx = -30 * sw.v[3] * fs, gripy = -150 * fs;
  P.broom = u > 34.6 ? null : [sw.v[0] + gripx, FEET + sb[0] + gripy + strike, (sw.v[3] > 0 ? 1 : -1) * sweep, fs, sw.v[3]];
  // the House-hand and his pole: he hooks the ladder by its low rung, as he did the shutters and the collar
  const h = seg(TB.H, uu), hb = bob(h.walk), hxx = h.v[0], hy = FEET + hb[0], hs = h.v[3], near = u >= 8.4 && u < 24.1;
  P.househand = near ? [hxx, hy, hb[1], fs, hs] : null;
  const sh = [hxx + SHOULDER[0] * hs * fs, hy + SHOULDER[1] * fs], rung1 = 70 * fs, target = [l.A + XF + rung1 * Math.sin(th) + dy * 0, FEET + dy - rung1 * 0.99];
  const reach = smooth((u - 17.2) / 0.5) * (1 - smooth((u - DROP2 - 0.05) / 0.25)), aim = Math.atan2(-(target[0] - sh[0]), target[1] - sh[1]) * (180 / Math.PI), thx = near ? aim * reach : 0;
  P.housear = near ? [sh[0], sh[1], thx, fs] : null;
  const dir = [-Math.sin((thx * Math.PI) / 180), Math.cos((thx * Math.PI) / 180)], PL = POLE * fs, rest = [hxx - 30 * hs * fs, FEET - 375 * fs], aimed = [target[0] - dir[0] * PL * 0.93, target[1] - dir[1] * PL * 0.93];
  P.hookpole = near ? [lerp(rest[0], aimed[0], reach), lerp(rest[1], aimed[1], reach), thx, fs] : null;
  // --- the Warden, with the borrowed candle in his fist
  const w = seg(TB.W, uu), wb = bob(w.walk), wp = [w.v[0], FEET + w.v[1] + wb[0], w.v[2] + wb[1], w.v[3]], wf = fist(wp[0], wp[1], wp[2], wp[3]), onW = u >= 22.9 && u < 86 || u >= 91;
  P.warden = onW ? [wp[0], wp[1] + (u > 110.9 ? 130 * pf * smooth((u - 111.0) / 1.6) : 0) * 0, wp[2], pf, wp[3]] : null;
  const seat = 130 * pf * smooth((u - 111.0) / 1.6), tagW = u >= 90;
  if (onW) P.warden[1] += seat;
  const holdsC = onW && u < 86;
  P.candleS = holdsC ? [wf[0] - 6 * wp[3] * pf, wf[1] + 24 * pf, 0, pf] : null; P.flameS = holdsC ? [wf[0] - 6 * wp[3] * pf, wf[1] - 47 * pf, 1.8 * a * Math.sin(u * 8), pf] : null;
  const gW = holdsC ? smooth((u - 23.4) / 1.2) * (0.82 + 0.1 * a * Math.sin(u * 8.5)) * (1 - smooth((u - 83.5) / 1.5)) : 0;
  if (gW > 0) { E.glows.push(['glowW', wf[0], wf[1] - 60 * pf, gW]); E.lights.push([wf[0], wf[1] - 60 * pf, 460 * gW]); }
  // --- the Doubter, at the edge of the cabins; his one nod
  const d = seg(TB.D, uu), db = bob(d.walk), onD = u >= 43.4 && u < 79.6, dnod = -18 * (smooth((u - 74.6) / 0.5) - smooth((u - 75.6) / 0.6));
  P.doubter = onD ? [d.v[0], FEET + db[0], db[1], pf, d.v[3]] : null;
  const DN = [-2.5, -250], dn = (x, y, dd, s) => { const rr = (dd * Math.PI) / 180, fx = DN[0] * s, fy = DN[1] * pf; return [x + fx * Math.cos(rr) - fy * Math.sin(rr), y + fx * Math.sin(rr) + fy * Math.cos(rr)]; };
  P.doubterH = onD ? [...dn(d.v[0], FEET + db[0], db[1], d.v[3]), db[1] + dnod, pf, d.v[3]] : null;
  // --- the cabins: flown in in the dark, unfolded in a work light, a hatch on each, flown out again; the tag's one comes down and unfolds
  const stag = (i, a0, dur) => smooth((u - (a0 + i * dur[0])) / dur[1]);
  const cabs = l.cab.map(([cx, yf, z], i) => {
    const fly = -(yf + 500) * (1 - stag(i, 27.0, [1.5, 3.0])) + -1100 * stag(i, 81.8, [0.4, 2.6]), phi = lerp(180, FOLD, stag(i, 37.0, [0.55, 2.8])) + (180 - FOLD) * stag(i, 79.0, [0.4, 2.2]);
    const k = 'k' + i, lit = smooth((u - (37.8 + i * 0.55)) / 0.9) * (1 - smooth((u - (79.6 + i * 0.4)) / 0.6)), hat = 1 - 0.9 * (smooth((u - (42.6 + 1.1 * i)) / 0.5) - smooth((u - (44.6 + 1.1 * i)) / 0.5));
    return { k, cx, yf, z, fly, phi, lit, hat, ph: i * 1.7, apprentice: true };
  });
  const [tcx, tz] = l.tag, tfly = -1100 * (1 - stag(0, 85.5, [0, 3.2])), tphi = lerp(180, FOLD, stag(0, 89.0, [0, 2.6])), tlit = smooth((u - 90.4) / 1.0);
  cabs.push({ k: 'kT', cx: tcx, yf: FEET, z: tz, fly: tfly, phi: tphi, lit: tlit, hat: 1, ph: 0, apprentice: false, tag: true });
  P.barrel = u >= 85.4 ? [seg(TB.W, 200).v[0], FEET + 130 * pf + 4 + tfly, 0, pf] : null; // the cask he will sit on comes down with the cabin on its lines and stands where his walk ends
  for (const c of cabs) {
    const { k, cx, yf, z, fly, phi, lit, hat } = c, q = c.tag ? z * 0.95 : z * 0.72, here = c.tag ? u > 84.5 : u > 26 && u < 85;
    const mk = (n, v) => (P[k + n] = here ? v : null), pc = Math.cos((phi * Math.PI) / 180), face = phi < 90;
    mk('b', [cx, yf + fly, 0]); mk('h', [cx, yf - 186.5 * z + fly, 0, 0, 1, hat]);
    const hy = yf - 165 * z + fly;
    // a left leaf hinges at the back's left edge: mirrored, the face that stands out is the inner one (cos > 0); folded over (cos < 0) the outer one, drawn inward
    const leaf = (side, sx) => { const x = cx + side * 105 * z, v = (m) => [x, hy, 0, 0, m * sx * pc]; const vis = Math.abs(pc) > 0.03; P[k + (side < 0 ? 'l' : 'r') + 'i'] = here && vis && face ? v(1) : null; P[k + (side < 0 ? 'l' : 'r') + 'o'] = here && vis && !face ? v(1) : null; };
    leaf(-1, -1); leaf(1, 1);
    // what is in the cabin stands behind its leaves
    mk('e', [cx - 52 * z, yf + fly, 0]); mk('n', [cx + 28 * z, yf + fly, 0]);
    const bx = cx + 28 * z, candX = bx - 50 * q, benchTop = yf - 56 * q + fly, flick = lit * a * (2.2 * Math.sin(u * 9 + c.ph) * Math.sin(u * 5.3 + c.ph));
    mk('c', [candX, benchTop, 0]); P[k + 'f'] = here && lit > 0.02 ? [candX, benchTop - 71 * q, flick, (0.9 + 0.1 * Math.sin(u * 9 + c.ph) * a) * clamp(lit / 0.3)] : null;
    if (!c.tag) {
      const dab = a * 1.6 * Math.sin(u * 5.2 + c.ph), ax = cx + 40 * z, ay = yf + fly, nn = nk(ax, ay, dab, q);
      mk('a', [ax, ay, dab, 0, 1]); P[k + 'ah'] = here ? [nn[0], nn[1], dab + 4 * Math.sin(u * 2.1 + c.ph) * a, 0, 1] : null;
    }
    // the lines it hangs from, up into the flies
    const ry = yf - 330 * z + fly; E[k + 'ra'] = here ? [[cx - 95 * z, ry], [cx - 95 * z, 300 + fly * 0]] : null; E[k + 'rb'] = here ? [[cx + 95 * z, ry], [cx + 95 * z, 300]] : null;
    if (here && lit > 0.02) { const gx = candX, gy = benchTop - 71 * q; const id = c.tag ? 'glowT' : 'glow' + k.toUpperCase().replace('K', 'K'); E.glows.push([c.tag ? 'glowT' : 'glowK' + k.slice(1), gx, gy, lit * (0.8 + 0.1 * a * Math.sin(u * 9 + c.ph))]); E.lights.push([gx, gy, (c.tag ? 700 : 430 * z) * lit]); }
  }
  // --- the tag: the tin cylinder comes down on its thread and is stopped short of the flame
  const tinY = lerp(-120, FEET - 56 * tz * 0.95 - 71 * tz * 0.95 - 230 * tz, smooth((u - 91.6) / 3.0)), onT = u > 90.8;
  P.tin = onT ? [tcx - 50 * tz * 0.95, tinY, 0] : null; E.thread = onT ? [[tcx - 50 * tz * 0.95, -200], [tcx - 50 * tz * 0.95, tinY + 2]] : null;
  // --- the dark, the work light, and where the moon comes in
  const L2 = u < SNUFF2 ? DIM : u < 36 ? DIM + (DARK - DIM) * smooth((u - SNUFF2) / 1.0) : u < 80 ? lerp(DARK, 0.36, smooth((u - 36) / 1.8)) : lerp(0.36, 0.62, smooth((u - 82) / 3));
  E.dim = L2; E.lights.push([L.win, 640, 190]); E.glows.push(['glowM', L.win, 620, 0.45 + 0.1 * smooth((u - SNUFF2) / 1.5)]);
  P.cock = null;
  E.curtain = u < -2.6 ? 1 : u < 0 ? 1 - smooth((u + 2.6) / 2.6) : 0; // (the page overrides this from the play's clock)
  return { P, E };
}
