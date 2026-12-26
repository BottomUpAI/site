// "Put Out by His Own Hand", Act I, on the shared theatre: a loft over a light, an easel, three peepholes with shutters, a very long candle, and one flat with a slit
// down which a figure is dropped on a counterweight line paid out by hand (J. Moynet, L'envers du theatre, 1888, fig. 44, p. 205, "trappe anglaise").
// Rigid boards on pins, rods, strings and light; nobody swaps a pose. The whole play is one pure function of its clock: `frame(t)` says where every board is at second t,
// so Back, Hold and the reduced-motion stills cost nothing. Positions are plate pixels (1024 x 1536, see theatre.js).
import { clamp, lerp, smooth, amb } from '../../engine/theatre.js';
import { FEET, CLIP, EASEL, CANDLE, APP, CHEST, PEEP, PY, WARD_FIST, COLLAR, SHOULDER, POLE, CH, PVY, DROPT, FALL, G, WT0, CUTS, fallK, cutFor, cutOf, xOf, seg, DIM, DARK, holes, DIMB, lerp2, END1, T2, SWITCH, curtainAt } from './stage.js';
import { CARDS2, CARDS3, STILLS2, CUES2, END2, boards2, frame2, IDS2, glows2, sweeperZ } from './act2.js';
import { CALL, CARDS_END, STILLS_END, CUES_END, OVER, LAST, endCurtain, houseLights, frameCall } from './call.js';
export { FEET, CLIP, EASEL, CANDLE, APP, CHEST, PEEP, PY, CUTS, cutFor, seg, holes, T2, curtainAt };
export const DROP = 45.0, HAUL = 230, END = OVER, ACT2 = T2;

/** Calm reading: a card stays up at least this long (about 12 characters a second, never under 2.4 s). */
export const readFor = (s) => Math.max(2.4, 1.2 + s.length / 12);
/** The lines, verbatim from research/repertoire/PIECE-B-snuffer.md; `in`/`out`: seconds on the clock. The collar card is a prop shown close, not a line. */
export const CARDS1 = [
  { id: 'c1', in: 3.6, out: 8.6 },
  { id: 'c2', in: 9.1, out: 13.5 },
  { id: 'c3', in: 13.95, out: 17.35 },
  { id: 'c4', in: 20.3, out: 23.1 },
  { id: 'c5', in: 23.55, out: 27.15 },
  { id: 'c6', in: 27.6, out: 30.8 },
  { id: 'n', in: 34.5, out: 40.0 },
  { id: 'c7', in: 40.45, out: 42.85 },
  { id: 'c8', in: 43.3, out: 45.8 },
  { id: 'c9', in: 51.0, out: 57.5 },
];
/** Reduced motion: each beat as a still. */
export const STILLS1 = [1.8, 6.9, 12.0, 16.5, 19.4, 22.2, 26.6, 29.0, 31.3, 32.6, 34.4, 38.0, 41.5, 44.0, 46.5, 50.8, 53.0, 55.0, 59.4, 63.0];
/** Stage noises, by second; the page plays them only when sound has been asked for. */
export const CUES1 = [{ t: 30.85, k: 'clack' }, { t: 32.55, k: 'clack' }, { t: 34.25, k: 'clack' }, { t: DROP - 0.05, k: 'run' }, { t: DROP + 0.85, k: 'thud' }, { t: DROP + 2.3, k: 'cock' }, { t: DROP + 4.0, k: 'cock' }, { t: 57.9, k: 'clack' }];
/** The third shutter is the last PEEP he shuts; `SHUT[i]` is when shutter i (the near one first) is drawn closed: [start, end]. */
export const CARDS = [...CARDS1, ...CARDS2, ...CARDS3, ...CARDS_END], STILLS = [...STILLS1, ...STILLS2, ...STILLS_END], CUES = [...CUES1, ...CUES2, ...CUES_END];
const SHUT = [[30.0, 30.85], [31.7, 32.55], [33.4, 34.25]];

/** The tables, in the plate's own x (a 1060 is "off, behind the right wing"); `tab` maps them to the cut. */
const WARDEN = [[0, 1060, 0, 0, 1], [0.4, 1060, 0, 0, 1], [4.0, 345, 0, 0, 1, 'l'], [4.2, 345, 0, 0, 1], [4.6, 345, 12, -9, 1], [5.6, 345, 12, -9, 1], [6.2, 345, 0, 0, 1], [12.2, 345, 0, 0, 1], [12.6, 345, 0, 0, -1], [17.9, 1060, 0, 0, -1, 'l'],
  [49.0, 1060, 0, 0, -1], [49.1, 1060, 0, 0, 1], [52.4, 590, 0, 0, 1, 'l'], [53.2, 590, 0, 0, 1], [54.0, 590, 40, -11, 1], [55.0, 590, 40, -11, 1], [55.6, 590, 0, 0, 1], [55.8, 590, 0, 0, -1], [56.3, 625, 0, 0, -1], [60, 625, 0, 0, -1]];
const HOUSE = [[0, 1060, 0, 0, 1], [24.0, 1060, 0, 0, 1], [26.2, 'S0', 0, 0, 1, 'l'], [31.0, 'S0', 0, 0, 1], [31.7, 'S1', 0, 0, 1, 'l'], [32.7, 'S1', 0, 0, 1], [33.4, 'S2', 0, 0, 1, 'l'], [34.8, 'S2', 0, 0, 1], [35.0, 420, 0, 0, 1, 'l'], [35.4, 420, 0, 0, -1], [60, 420, 0, 0, -1]];
const APPR = [[0, 0, 0], [18.0, 0, 0], [18.9, -14, 22], [19.5, -14, 22], [20.1, 0, 0]]; // [t, deg, dy]: he bends to the peephole and straightens
/** A cut's x for a plate x, and the tables with their x in that cut. */
const tabs = {}, tab = (L) => (tabs[L.name] ??= { W: WARDEN.map((k) => [k[0], k[1] === 420 ? Math.min(xOf(L, 420), xOf(L, APP) - 100 * L.fs) : xOf(L, k[1]), ...k.slice(2)]), H: HOUSE.map((k) => [k[0], typeof k[1] === 'string' ? xOf(L, PEEP[2 - +k[1][1]]) + L.st : k[1] === 420 ? Math.min(xOf(L, 420), xOf(L, APP) - 100 * L.fs) : xOf(L, k[1]), ...k.slice(2)]) });

/** How far the platform has gone down, in plate pixels: nothing, then the drop, then (in the dark) hauled up part way on the same line. */
export const fall = (t) => (t < DROP ? 0 : t < DROP + DROPT ? 0.5 * G * (t - DROP) ** 2 : FALL - HAUL * smooth((t - DROP - 1.4) / 1.6));
const TRIG = DROP + 0.7, SNUFF = TRIG + 0.3; // the cord comes taut and trips the cone, which falls on the flame by its own weight // the instant the cone comes down on the flame

/** The card on show at t (a card is let down on its cords, held, drawn up): { c, p } with p 0 (up in the flies) to 1 (down); null when none. */
export function cardAt(t) {
  for (const c of CARDS) { const p = t < c.in ? 0 : t < c.out ? smooth((t - c.in) / 0.55) : 1 - smooth((t - c.out) / 0.45); if (p > 0) return { c, p }; }
  return null;
}
/** The time to go back to for "back one line": the card on show, or the one before it if this one has only just come down. Running, it lands just before the card comes down; held, with the card already down so the line can be read. */
export function backTo(t, held = false) {
  const i = CARDS.findLastIndex((c) => c.in <= t - 0.2); if (i < 0) return 0;
  const j = t - CARDS[i].in > 2.2 || t >= CARDS[i].out ? i : Math.max(0, i - 1);
  return held ? CARDS[j].in + 1.0 : Math.max(0, CARDS[j].in - 0.7);
}

/** Every board at second t: { id: [x, y, deg, scale?, turn?, squash?] } (the pin's place on the plate), null for hidden; and the light and the dark. */
function frame1(t, o = {}) {
  const L = cutOf(o), { fs, ps, cs } = L, X = (x) => xOf(L, x), TB = tab(L);
  const still = !!o.still, P = {}, E = {}, bob = (w) => (still || !w ? [0, 0] : [Math.abs(Math.sin(t * 10)) * -6, 2.2 * Math.sin(t * 10)]);
  const a = amb({ still, life: o.life ?? 1 }), A = X(APP), CX = X(CANDLE), CHX = X(CHEST), WIN = L.win;
  // the Warden and the candle he carries
  const w = seg(TB.W, t), wb = bob(w.walk), [wx, wy, wd, ws] = w.v, wp = [wx, FEET + wy + wb[0], wd + wb[1], ws];
  P.warden = [wp[0], wp[1], wp[2], fs, wp[3]];
  const fist = (x, y, d, s) => { const r = (d * Math.PI) / 180, fx = WARD_FIST[0] * s * fs, fy = WARD_FIST[1] * fs; return [x + fx * Math.cos(r) - fy * Math.sin(r), y + fx * Math.sin(r) + fy * Math.cos(r)]; };
  const wf = fist(...wp.slice(0, 3), ws), setdown = smooth((t - 4.6) / 1.0), socket = [CX, FEET - 90];
  const carried = t < 49 ? [wf[0], wf[1] + 36 * fs] : null, cp = t < 4.6 ? carried : lerp2(carried0(), socket, setdown);
  function carried0() { const c = seg(TB.W, 4.6).v, f = fist(c[0], FEET + c[1], c[2], c[3]); return [f[0], f[1] + 36 * fs]; }
  const lit = t < SNUFF;
  P.candle = [cp[0], cp[1], t < 4.6 ? wp[2] * 0.5 : 0]; P.stick = [CX, FEET, 0];
  const top = [cp[0], cp[1] - CH]; // the wick
  const lean = t > SNUFF - 0.25 && t < SNUFF ? 40 * smooth((t - (SNUFF - 0.25)) / 0.25) : 0, flick = a * (3 * Math.sin(t * 11) * Math.sin(t * 7.3) + 2 * Math.sin(t * 3.1));
  P.flame = lit ? [top[0], top[1] + 4, lean + flick, 0.92 + 0.08 * Math.sin(t * 9) * a - (lean ? lean / 120 : 0)] : null;
  E.glowC = lit ? (0.82 + 0.1 * a * Math.sin(t * 9) * Math.sin(t * 5.3)) * smooth((t - 0.2) / 3) * (1 - clamp((t - (SNUFF - 0.1)) / 0.1)) : 0; E.glowC_at = top;
  E.dim = t < SNUFF ? DIM : DIM + (DARK - DIM) * smooth((t - SNUFF) / 1.0);
  P.smoke = t > SNUFF ? [CX, FEET - 95 - CH - 10, 0] : null; E.smoke = t > SNUFF ? clamp(1 - (t - SNUFF - 0.2) / 3.4) * smooth((t - SNUFF) / 0.4) : 0;
  // the Warden's own borrowed candle, in the dark
  const borrowed = t >= 49.0, bf = fist(...wp.slice(0, 3), ws);
  P.candleS = borrowed ? [bf[0] - 6 * ws * fs, bf[1] + 24 * fs, 0, fs] : null; P.flameS = borrowed ? [bf[0] - 6 * ws * fs, bf[1] - 47 * fs, 1.8 * a * Math.sin(t * 8), fs] : null;
  E.glowW = borrowed ? smooth((t - 49.1) / 1.2) * (0.82 + 0.1 * a * Math.sin(t * 8.5)) : 0; E.glowW_at = borrowed ? [bf[0], bf[1] - 60 * fs] : [0, 0];
  // the apprentice, on his platform, in the slit's line
  const d0 = fall(t), dy = d0 * fallK(fs), ap = seg(APPR, t).v, dab = t < DROP - 1 ? a * 1.4 * Math.sin(t * 5.2) : 0;
  const tug = t < DROP ? -7 * smooth((t - DROP + 0.7) / 0.4) : 0; // the pole has him by the collar
  P.apprentice = [A, FEET + dy + (ap[1] ?? 0) * (t < 20.2 ? 1 : 0), (t < 20.2 ? ap[0] : 0) + dab + tug, fs, 1];
  P.easel = [X(EASEL), FEET, 0]; P.flat = [A, FEET, 0];
  P.platform = [A, FEET + dy, 0]; P.slot = [A, FEET + 10, 0]; P.slotlip = P.slot;
  { const ab = P.apprentice, r = (ab[2] * Math.PI) / 180, nx = NECK1[0] * fs, ny = NECK1[1] * fs; P.apprenticeH = [ab[0] + nx * Math.cos(r) - ny * Math.sin(r), ab[1] + nx * Math.sin(r) + ny * Math.cos(r), ab[2], fs, 1]; }
  const col = [P.apprentice[0] + COLLAR[0] * fs, P.apprentice[1] + COLLAR[1] * fs];
  // the collar card: pinned, then drawn off by the Warden and put in the drawer
  const grab = smooth((t - 54.2) / 0.7), toDrawer = smooth((t - 56.7) / 0.6), inside = [CHX, FEET - 171 * cs];
  let cardAtP = col; if (t >= 54.2) cardAtP = t < 56.7 ? [lerp(col[0], bf[0], grab), lerp(col[1], bf[1], grab)] : [lerp(bf[0], inside[0], toDrawer), lerp(bf[1], inside[1], toDrawer)];
  P.card = col[1] > FEET + 4 && t < 54.2 ? null : [cardAtP[0], cardAtP[1], t >= 54.2 ? 12 * grab : 0, fs];
  // the drawer
  const op = smooth((t - 56.0) / 0.5) - smooth((t - 57.5) / 0.5);
  P.chest = [CHX, FEET, 0, cs]; P.drawer = [CHX, FEET - 171 * cs + 30 * cs * op, 0, cs * (1 + 0.18 * op)];
  // the rig: pulley, weight on its line, the hand that holds the check line and lets it run
  const rise = Math.min(d0, FALL), pul = [A, 380], wheel = [A, 465], wty = WT0 - rise, release = smooth((t - DROP + 0.3) / 0.3);
  P.pulley = [pul[0], pul[1], 0]; P.weight = [A + 27, wty, 0];
  const hand = [A + 110 + (Math.max(A + 390, L.view[1] + 130) - A - 110) * release, WT0 + 130 + 12 * release, 0]; P.hand = release >= 1 ? null : hand;
  E.L1 = [[A - 27, wheel[1]], [A - 25, FEET + dy - 20]]; E.L2 = [[A + 27, wheel[1]], [A + 27, wty - 4]];
  const wb2 = [A + 27, wty + 92], free = [A + 27, wb2[1] + 150];
  E.L3 = [wb2, release >= 1 ? free : [hand[0], hand[1]]];
  // the snuffer: a cord comes up through a ring in the floor from the cellar (where the line is made fast), slack at first; it comes taut and trips the lever, whose cone then falls on the flame by its own weight
  const PV = [CX + 175, PVY], EYE = [-31, -17], RING = [A - 60, FEET + 4], tau = t - TRIG, phi = tau <= 0 ? 0 : 28 * (smooth(tau / 0.3) + 0.07 * Math.sin(tau * 30) * Math.exp(-tau * 8) * (tau > 0.3 ? 1 : 0));
  P.snuffer = [PV[0], PV[1], -phi, 0, 1];
  const r = (phi * Math.PI) / 180, eye = [PV[0] + EYE[0] * Math.cos(r) + EYE[1] * Math.sin(r), PV[1] - EYE[0] * Math.sin(r) + EYE[1] * Math.cos(r)];
  const c0 = Math.hypot(RING[0] - (PV[0] + EYE[0]), RING[1] - (PV[1] + EYE[1])), chord = Math.hypot(RING[0] - eye[0], RING[1] - eye[1]);
  const sag = Math.sqrt(Math.max(0, (c0 / 2) ** 2 - (chord / 2) ** 2)) + 26 * (1 - smooth((t - DROP + 0.4) / (TRIG - DROP + 0.4))) * (t < TRIG ? 1 : 0), nx = -(RING[1] - eye[1]) / chord, ny = (RING[0] - eye[0]) / chord;
  const mid = [(RING[0] + eye[0]) / 2 + nx * sag, (RING[1] + eye[1]) / 2 + ny * sag]; // it bows toward the easel, never stretches
  E.S1 = [eye, mid]; E.S2 = [mid, RING];
  // the House-hand: three shutters, a pole, a card read at the collar
  const h = seg(TB.H, t), hb = bob(h.walk), hx = h.v[0], hy = FEET + hb[0], hs = h.v[3];
  const near = t >= 24.0 && t < END; P.househand = near ? [hx, hy, hb[1], fs, hs] : null;
  const shut = SHUT.map(([a0, a1]) => smooth((t - a0) / (a1 - a0)));
  PEEP.forEach((px, i) => { const x = X(px); P['peep' + i] = [x, PY, 0, ps]; const k = 2 - i, s = shut[k]; P['shutter' + i] = [x, PY + (80 - 80 * s) * ps, 0, ps]; }); // the near one (right) is shut first
  const sh = [hx + SHOULDER[0] * hs * fs, hy + SHOULDER[1] * fs];
  let target = null, idx = SHUT.findIndex(([a0, a1]) => t >= a0 - 0.5 && t <= a1 + 0.35);
  if (idx >= 0) { const i = 2 - idx, s = shut[idx]; target = [X(PEEP[i]) + 68 * ps, PY + (80 - 80 * s) * ps]; }
  const hooked = t >= DROP - 1.7 && t < DROP + 0.3; // after "Marked." he takes the pole to the one marked PEEP, as to a shutter
  if (hooked) target = [A + COLLAR[0] * fs, FEET + (COLLAR[1] + 4) * fs];
  const aim = target ? Math.atan2(-(target[0] - sh[0]), target[1] - sh[1]) * (180 / Math.PI) : 0, reach = hooked ? smooth((t - DROP + 1.7) / 0.5) * (1 - smooth((t - DROP - 0.05) / 0.25)) : target ? smooth((t - (SHUT[idx][0] - 0.5)) / 0.5) * (1 - smooth((t - SHUT[idx][1] - 0.05) / 0.3)) : 0;
  const th = near ? aim * reach : 0;
  P.housear = near ? [sh[0], sh[1], th, fs] : null;
  const dir = [-Math.sin((th * Math.PI) / 180), Math.cos((th * Math.PI) / 180)], PL = POLE * fs;
  const rest = [hx - 30 * hs * fs, FEET - 375 * fs], aimed = target ? [target[0] - dir[0] * PL * 0.93, target[1] - dir[1] * PL * 0.93] : rest;
  P.hookpole = near ? [lerp(rest[0], aimed[0], reach), lerp(rest[1], aimed[1], reach), th, fs] : null;
  // the moonlit window, and the cock in it that crows in the dark
  const crow = [DROP + 2.3, DROP + 4.0].map((c) => smooth((t - c) / 0.25) - smooth((t - c - 0.6) / 0.35)), up = smooth((t - DROP - 2.0) / 0.5);
  P.cock = [WIN, 680 + 42 * (1 - up), -14 * Math.max(...crow) + (crow[0] + crow[1] > 0.02 ? 1.2 * Math.sin(t * 40) : 0)];
  E.glowM = 0.45 + 0.1 * smooth((t - SNUFF) / 1.5); E.glowM_at = [WIN, 620];
  E.glows = [['glowC', ...E.glowC_at, E.glowC], ['glowW', ...E.glowW_at, E.glowW], ['glowM', ...E.glowM_at, E.glowM]];
  E.lights = [[...E.glowC_at, 760 * E.glowC], [...E.glowW_at, 460 * E.glowW], [WIN, 640, 190]];
  return { P, E };
}
const NECK1 = [-4, -211];
const IDS1 = Object.keys(frame1(0).P);
/** The whole play: Act I to 60 s, the curtain and the changeover, Act II from T2, the tag, the curtain call, one pure function of the clock. */
export function frame(t, o = {}) {
  const f = t < SWITCH ? frame1(t, o) : t < CALL ? frame2(t - T2, o) : frameCall(t, o), other = t < SWITCH ? IDS2 : t < CALL ? IDS1 : [...IDS1, ...IDS2];
  for (const id of other) if (!(id in f.P)) f.P[id] = null;
  for (const k of ['glowC', 'glowW', 'glowM', 'smoke']) f.E[k] ??= 0;
  f.E.curtain = t < LAST ? curtainAt(t) : endCurtain(t); f.E.house = houseLights(t); return f;
}
/** The boards of the set, placed for a cut (`recut` re-places them for another). */
export function boards(cut) {
  const L = { ...CUTS[cut], name: cut }, { fs, ps, cs, view } = L, X = (x) => xOf(L, x), A = X(APP), CX = X(CANDLE), CHX = X(CHEST);
  const J = (id, art, at, w, z, o = {}) => ({ id, art, at, w, z, ...o });
  return [
    J('wingL', 'wing', [view[0] - 142, 0], 300, 30, { pin: [0.5, 0] }), J('wingR', 'wing', [view[1] + 142, 0], 300, 30, { pin: [0.5, 0], flip: true }),
    J('windowframe', 'windowframe', [L.win, 620], 170, 2), J('cock', 'cock', [L.win, 680], 110, 1, // the window is in the back wall: behind everything flown or walked past it
      { pin: [0.5, 1] }),
    J('flat', 'flat', [A, FEET], 230, 16, { pin: [0.5, 1] }),
    J('pulley', 'pulley', [A, 380], 56, 17, { pin: [0.5, 0.06] }), J('weight', 'weight', [A + 27, WT0], 46, 18, { pin: [0.5, 0] }),
    J('L1', null, [0, 0], 10, 0, { cord: 1, clip: true, pin: [0, 0.5], h: 7, layers: ['rope 0 0/auto 100% repeat-x'] }), J('L2', null, [0, 0], 10, 17, { cord: 1, pin: [0, 0.5], h: 7, layers: ['rope 0 0/auto 100% repeat-x'] }), J('L3', null, [0, 0], 10, 17, { cord: 1, pin: [0, 0.5], h: 6, layers: ['rope 0 0/auto 100% repeat-x'] }),
    J('S1', null, [0, 0], 10, 15, { cord: 1, pin: [0, 0.5], h: 6, layers: ['rope 0 0/auto 100% repeat-x'] }), J('S2', null, [0, 0], 10, 15, { cord: 1, pin: [0, 0.5], h: 6, layers: ['rope 0 0/auto 100% repeat-x'] }),
    J('hand', 'arm', [A + 110, WT0 + 130], 300, 26, { pin: [0.072, 0.385], flip: true }),
    J('hand2', 'arm', [A + 110, WT0 + 130], 300, 14, { pin: [0.072, 0.385], flip: true }), // Act II's hand: the same board, in front of the door it reaches past and behind the Sweeper
    J('easel', 'easel', [X(EASEL), FEET], 150 * fs, 20, { pin: [0.5, 1] }), J('stick', 'stick', [CX, FEET], 80, 20, { pin: [0.5, 1] }),
    J('candle', 'candle-long', [CX, FEET - 95], 30, 21, { pin: [0.5, 1] }), J('flame', 'flame', [CX, FEET - 95 - CH], 34, 22, { pin: [0.5, 1] }),
    J('snuffer', 'snuffer', [CX + 175, PVY], 210, 22, { pin: [0.93, 0.5] }),
    J('smoke', 'smoke', [CX, FEET - 95 - CH - 10], 44, 23, { pin: [0.5, 1] }),
    J('platform', 'platform', [A, FEET], 150, 1, { clip: true, pin: [0.5, 0] }), J('apprentice', 'apprentice', [A, FEET], 90, 3, { clip: true, pin: [0.5, 1] }), J('apprenticeH', 'apprentice-head', [A, FEET], 60, 4, { clip: true, pin: [0.5, 0.94] }),
    J('slot', 'slot', [A, FEET + 10], 190, 15, { pin: [0.5, 0.5] }), J('slotlip', 'slot', [A, FEET + 10], 190, 28, { pin: [0.5, 0.5], css: 'clip-path:inset(52% 0 0 0)' }),
    ...PEEP.map((x, i) => J('peep' + i, 'peep', [X(x), PY], 170, 22, { pin: [0.5, 0.5] })), ...PEEP.map((x, i) => J('shutter' + i, 'shutter', [X(x), PY + 80], 170, 23, { pin: [0.5, 0.5] })),
    J('chest', 'chest', [CHX, FEET], 190, 19, { pin: [0.5, 1] }), J('card', 'card', [A, FEET - 260], 34, 25, { pin: [0.5, 0.5] }), J('drawer', 'drawer', [CHX, FEET - 171 * cs], 150, 21, { pin: [0.5, 0.5] }),
    J('warden', 'warden', [view[1] + 60 * fs, FEET], 110, 27, { pin: [0.5, 1] }), J('candleS', 'candle-short', [0, 0], 44, 28, { pin: [0.5, 1] }), J('flameS', 'flame', [0, 0], 30, 29, { pin: [0.5, 1] }),
    J('househand', 'househand', [view[1] + 60 * fs, FEET], 100, 26, { pin: [0.5, 1] }), J('housear', 'housear', [0, 0], 40, 27, { pin: [0.5, 0.06] }), J('hookpole', 'hookpole', [0, 0], 20, 29, { pin: [0.5, 0.03] }),
    // the dark is one board over the whole set, with a hole cut where each flame (and the moon) lights it; light is added over it
    J('dim', null, [DIMB(L).x0 + DIMB(L).w / 2, DIMB(L).y0 + DIMB(L).h / 2], DIMB(L).w, 45, { pin: [0.5, 0.5], h: DIMB(L).h, css: 'background:#04060b' }),
    ...boards2(cut).filter((p) => p.id !== 'apprenticeH'),
    ...[['glowC', 900, '255,176,84', 0.85], ['glowW', 520, '255,190,110', 0.85], ['glowM', 360, '150,180,235', 0.55]].map(([id, d, rgb, a]) => J(id, null, [0, 0], d, 47, { pin: [0.5, 0.5], h: d, css: `mix-blend-mode:screen;opacity:0;pointer-events:none;background:radial-gradient(closest-side,rgba(${rgb},${a}),rgba(${rgb},${a * 0.4}) 45%,rgba(${rgb},0))` })),
  ];
}

/** The scene the theatre mounts. `S` is the player: { t, playing, cut } owned by the page. */
export default function snuffer(S) {
  const pieces = boards(S.cut ?? 'mid');
  let last = -1, lastMask = '', lastCut = '', house = -1;
  const cords = pieces.filter((p) => p.cord).map((p) => p.id), glowIds = ['glowC', 'glowW', 'glowM', ...glows2];
  const cord = (T, id, a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); T.rect(id, a[0], a[1] - (T.pc[id].p.h ?? 5) / 2, L, T.pc[id].p.h ?? 5); T.put(id, [0, 0, (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI]); };
  return {
    id: 'snuffer', fit: 2.1, hf: 1, sh: 0.5, starsClear: [0.2, 0], starsTo: 0, pieces, clip: { y: CLIP, z: 24 },
    rates: {}, drive: () => ({}), // (the theatre asks every scene for these)
    busy: () => S.playing, // while the clock runs the stage keeps asking for frames; held or finished, it rests
    start(T) {
      T.stars.remove(); // (no sky indoors: its canvas would be as big as the window, for nothing)
      for (const id of glowIds) T.pc[id].el.querySelector('i').style.cssText = 'display:block;width:100%;height:100%';
      this.render(T, true);
    },
    /** The window changed shape: cut the set for it (the page calls this, then asks for a frame). */
    recut(T, cut) { S.cut = cut; T.recut(boards(cut)); T.plate(CUTS[cut].plate); lastCut = ''; last = -1; },
    tick(T, dt) { if (S.playing && !T.still) S.t = Math.min(END, S.t + dt); if (S.playing && S.t >= END) S.playing = false; this.render(T, false); },
    render(T, force) {
      if (!force && S.t === last) return; last = S.t;
      const t_ = S.t, cut = S.cut ?? 'mid', { P, E } = frame(S.t, { still: T.still, life: T.life, cut });
      for (const [id, v] of Object.entries(P)) { if (!T.pc[id]) continue; if (!v) T.put(id, null); else T.putAt(id, v[0], v[1], v[2], v[3] || 0, v[4], v[5]); }
      for (const id of cords) { const v = E[id]; if (v) cord(T, id, v[0], v[1]); else T.put(id, null); }
      const g = Object.fromEntries(E.glows.map(([id, x, y, a]) => [id, [x, y, a]]));
      for (const id of glowIds) { const c = T.pc[id]; if (!c) continue; const v = g[id]; if (v) { T.putAt(id, v[0], v[1], 0); c.el.style.opacity = v[2].toFixed(3); } else if (c.el.style.opacity !== '0') c.el.style.opacity = '0'; }
      const zc = t_ >= 56.9 && t_ < 60 ? '20' : '25'; if (T.pc.card.el.style.zIndex !== zc) T.pc.card.el.style.zIndex = zc; // in the drawer, the card is behind its front
      const zs = sweeperZ(t_); for (const id of ['sweeper', 'broom']) { const st = T.pc[id].el.style; if (st.zIndex !== zs) st.zIndex = zs; }
      const B = DIMB({ view: CUTS[cut].view }), dm = T.pc.dim.el.style; dm.opacity = E.dim.toFixed(3); const m = holes(E.lights, B) + '|' + cut; if (m !== lastMask) { lastMask = m; const mk = m.slice(0, m.lastIndexOf('|')); dm.cssText += `;-webkit-mask-image:${mk};mask-image:${mk};-webkit-mask-composite:source-in;mask-composite:intersect`; } T.pc.smoke.el.style.opacity = E.smoke.toFixed(3);
      T.curtain(E.curtain); if (E.house !== house) { house = E.house; T.box.style.setProperty('--house', house.toFixed(3)); }
      S.card?.(cardAt(S.t), T);
    },
  };
}
