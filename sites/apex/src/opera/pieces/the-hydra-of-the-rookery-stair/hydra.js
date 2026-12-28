// "The Hydra of the Rookery Stair", in three tableaux, on the shared theatre: a quay at low water, the machine room under it (the Dessous), the quay cleared at dawn.
// The monster is a stage machine of the period: one engine, four necks, each worked its own way (after Sabbattini 1638 bk 2 ch. 34; the Encyclopedie's Recueil vol. X, Machines de theatre;
// Furttenbach's whale and a hinged sea-monster, both via Steadman 2021; the Spectator no. 14 for the rosin and the hidden candle). Scene changes are flats sliding on grooves.
// As in the first piece, the whole play is one pure function of its clock: `hFrame(t)` says where every board is at second t. Positions are plate pixels (1024 x 1536, see theatre.js).
import { clamp, lerp, smooth, amb } from '../../engine/theatre.js';
import { seg, holes, DIMB } from '../../engine/craft.js';
import { callOf } from '../../engine/call.js';
import engineArt from '../../engine/art/manifest.json';
import manifest from './art/manifest.json';
import { FEET, CLIP, CUTS } from './stage.js';

/** Calm reading: a card stays up at least this long (about 12 characters a second, never under 2.4 s). */
export const hReadFor = (s) => Math.max(2.4, 1.2 + s.length / 12);
/** One steady beat, the same above and below: the lamp dips as the hand nods. */
export const HBEAT = 4.0;
/** How long a flat takes along its groove (eased). */
export const HSL = 5.2;
/** How far down the lamp is drawn (0..1) at t: a dip and a rise early in each beat, then still (the beat is set so that one falls just after the last line, for the last picture). */
export const hDip = (t) => { const u = t - HT.hold - 0.2, p = (((u % HBEAT) + HBEAT) % HBEAT) / HBEAT; return p < 0.34 ? Math.sin((Math.PI * p) / 0.34) ** 2 : 0; };

// ---------------------------------------------------------------- the boards' own measures (plate units; the pictures' anchors as fractions). The build's pictures override pin/anchors/aspect.
/** role: art name. The painted ones are the painter's, the drawn ones the drawing agent's; the rest are the house's own. */
export const HNAME = {
  quay: 'quay', quayDawn: 'quay-noon', engine: 'engine', segL: 'seg-a', segS: 'seg-b', headA: 'head-a', headB: 'head-b', headC: 'head-c', jawC: 'jaw-c', headD: 'head-d', jawD: 'jaw-d',
  hullOld: 'hull-old', hullNew: 'hull-new', hand: 'hand', rook: 'rook',
  keeper: 'keeper', keeperHead: 'keeper-head', keeperArm: 'keeper-arm', book: 'book', bookOpen: 'book-open', hatchet: 'hatchet', pen: 'pen',
  floor: 'floor', nosing: 'nosing', stairBack: 'stair-back', stairRail: 'stair-rail', sign: 'sign', post: 'post', tagOld: 'tag', tagNew: 'tag2', cordhole: 'cordhole',
  joists: 'joists', trap: 'trap', timber: 'post-dessous', windlass: 'windlass', cwt: 'cwbox', brass: 'plate-brass', lever: 'lever',
  lampD: 'lantern-dark', lampL: 'lantern-lit', pulley: 'pulley', weight: 'weight', doubter: 'doubter', doubterH: 'doubter-head', barrel: 'barrel', broom: 'broom', cloth: 'plate-wide', tile: 'tile',
};
/** The engine's four mouths, on its picture (fractions): the middle, half the opening's width, and the opening's middle and half its height. A neck rises out of a mouth: the whole engine stands behind
 *  the necks, and its front (all but the mouths, down to the near lip) stands before them. */
export const MOUTHS = [[0.2415, 0.0592], [0.4305, 0.0598], [0.612, 0.0589], [0.7957, 0.0592]].map(([x, rx]) => ({ x, rx, y: 0.0495, ry: 0.032 }));
/** How far below the lip a neck is pinned (of the engine's height): its cut foot is never seen in the mouth. */
export const SINK = 0.075;
/** The front of the engine, as a clip: its whole outline with the four mouths let out of the top edge. */
export const frontOf = (ms) => `polygon(0% 0%,${ms.flatMap(({ x, rx, y, ry }) => [[x - rx, 0], ...Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (1 - i / 12); return [x + rx * Math.cos(a), y + ry * Math.sin(a)]; }), [x + rx, 0]]).map(([a, b]) => `${(a * 100).toFixed(2)}% ${(b * 100).toFixed(2)}%`).join(',')},100% 0%,100% 100%,0% 100%)`;
/** Defaults (and the placeholders' measures): w, h in plate units at scale 1 (the drawn boards are 2 px a unit; the painted ones are taken at the same); pin and anchors as fractions of the board. */
export const HDEF = {
  quay: { w: 1024, h: 1536, pin: [0.5, 0.5] }, quayDawn: { w: 1024, h: 1536, pin: [0.5, 0.5] },
  engine: { w: 420, h: 169, pin: [0.5, 1], sockets: [[0.2374, 0.0737], [0.4253, 0.0737], [0.6083, 0.0737], [0.7962, 0.0737]], door: [0.8803, 0.7199], lever: [0.5964, 0.516] },
  segL: { w: 45, h: 90, pin: [0.3921, 0.9259], hinge: [[0.37, 0.061], [0.3921, 0.9259]] },
  segS: { w: 31, h: 65, pin: [0.3333, 0.9307], hinge: [[0.3333, 0.0723], [0.3333, 0.9307]] },
  headA: { w: 126, h: 37, neck: [0.9457, 0.5704], eye: [0.3716, 0.4296], mouth: [0.0418, 0.7042] },
  headB: { w: 134, h: 91, neck: [0.8858, 0.6744], eye: [0.3622, 0.5706], mouth: [0.0453, 0.7666], top: [0.62, 0.3] },
  headC: { w: 131, h: 76, neck: [0.9214, 0.7118], jaw: [0.8669, 0.9132], eye: [0.4234, 0.5312], mouth: [0.0544, 0.7465] },
  jawC: { w: 118, h: 39, pin: [0.9375, 0.1544] },
  headD: { w: 110, h: 69, neck: [0.9591, 0.5939], jaw: [0.9111, 0.8889], eye: [0.5144, 0.5556], mouth: [0.0457, 0.7663] },
  jawD: { w: 107, h: 42, pin: [0.9263, 0.1688] },
  hullOld: { w: 420, h: 125, pin: [0.5377, 0.9778] }, hullNew: { w: 420, h: 127, pin: [0.5386, 0.9643] },
  hand: { w: 70, h: 144, pin: [0.4947, 0.9922], cord: [0.5266, 0.0258] },
  rook: { w: 40, h: 44, pin: [0.3945, 0.9505] },
  keeper: { w: 110, h: 350, pin: [0.5, 1], neck: [0.3455, 0.2771], shoulder: [0.5636, 0.2971], fist: [0.1545, 0.5629] },
  keeperHead: { w: 64, h: 78, pin: [0.5, 0.94] },
  keeperArm: { w: 40, h: 170, pin: [0.5, 0.06], glove: [0.5, 0.8] },
  book: { w: 32, h: 40, pin: [0.5, 0.5] }, bookOpen: { w: 55, h: 40, pin: [0.5, 0.5] }, hatchet: { w: 40, h: 90, pin: [0.5325, 0.975] }, pen: { w: 8, h: 70, pin: [0.5, 0.8] },
  floor: { w: 256, h: 180, pin: [0.5, 0.3] }, nosing: { w: 256, h: 40, pin: [0.5, 0] }, stairBack: { w: 170, h: 230, pin: [0.5, 0] }, stairRail: { w: 170, h: 190, pin: [0.5, 1], opening: [0.1059, 0.8941] },
  sign: { w: 190, h: 190, pin: [0.5, 1], perch: [0.5, 0.0237] }, post: { w: 60, h: 330, pin: [0.5, 1], hook: [0.1333, 0.1291], tagpin: [0.4767, 0.2897] },
  tagOld: { w: 56, h: 74, pin: [0.5, 0.1486] }, tagNew: { w: 56, h: 74, pin: [0.5, 0.1486] }, cordhole: { w: 20, h: 14, pin: [0.5, 0.5] },
  joists: { w: 700, h: 120, pin: [0.5, 0], trap: [0.3929, 0.6071, 0.5167] }, trap: { w: 150, h: 120, pin: [0.5, 0] }, timber: { w: 36, h: 560, pin: [0.5, 1] }, windlass: { w: 170, h: 130, pin: [0.5, 1] },
  cwt: { w: 60, h: 70, pin: [0.5, 0.02] }, brass: { w: 150, h: 60, pin: [0.5, 0.5] }, lever: { w: 28, h: 160, pin: [0.5, 0.95], grip: [0.5, 0.0344] },
  lampD: { w: 44, h: 87, pin: [0.511, 0] }, lampL: { w: 44, h: 87, pin: [0.511, 0] }, pulley: { w: 40, h: 89, pin: [0.5, 0.06] }, weight: { w: 30, h: 60, pin: [0.5, 0] },
  doubter: { w: 105, h: 330, pin: [0.5, 1], neck: [0.4762, 0.2424] }, doubterH: { w: 64, h: 76, pin: [0.5, 0.94] }, barrel: { w: 92, h: 120, pin: [0.5, 1] }, broom: { w: 36, h: 210, pin: [0.5, 0.3] },
};
/** The measures in use: the defaults, with each picture's own aspect, pin and anchors over them. */
export let HM = HDEF;
export function hUseArt(art) {
  const m = {};
  for (const [role, d] of Object.entries(HDEF)) {
    const a = art?.[HNAME[role]]; if (!a || !a.w) { m[role] = d; continue; }
    const extra = Object.fromEntries(Object.entries(a).filter(([k, v]) => Array.isArray(v) && k !== 'pivot' && !(role.startsWith('jaw') && k === 'hinge')));
    if (a.pivot && !a.pin) extra.pin = a.pivot;
    if (a.foot && !a.pin) extra.pin = a.foot; // (the painter's boards stand on a foot)
    if (role.startsWith('jaw') && a.hinge) extra.pin = a.hinge;
    if (a.shoulderL) extra.shoulder = a.shoulderL; if (role === 'keeperArm' && a.grip) extra.glove = a.grip; if (a.firedoor) extra.door = a.firedoor;
    m[role] = { ...d, ...extra, h: (d.w * a.h) / a.w };
  }
  HM = m; hCache.clear(); return m;
}
const hCache = new Map();

// ---------------------------------------------------------------- the words and the clock
/** The clock: the lines (their words are in script.json, which holds them to this clock), laid one after another at the reading pace, with the stage's business between them; `HT` names the moments. */
export const { HCARDS, HT } = (() => {
  const cards = [], T = {}; let cur = 0; const r = (x) => Math.round(x * 100) / 100;
  const card = (id, secs, o = {}) => { const i = r(cur); const out = r(i + Math.max(secs, o.hold ?? 0)); cards.push({ id, in: i, out }); cur = out + 0.45; T[id] = i; return i; };
  const wait = (s) => { cur = r(cur + s); }, mark = (n) => { T[n] = r(cur); };
  // I. The Quay at Low Water
  wait(5.4); // the lamp dips; the Keeper comes on (1.4 .. 6.2) with his lantern and his book (the first line comes down as he arrives)
  card('q1', 4.29);
  card('q2', 4.12);
  card('q3', 3.87);
  card('q4', 2.7);
  mark('toStair'); wait(2.2);
  card('q5', 2.87);
  card('q6', 2.45);
  mark('down'); wait(2.2); // he goes down; the quay begins to slide while his hat is still above the boards
  mark('sl1'); wait(HSL);
  // II. The Dessous
  mark('II'); wait(0.3); mark('ladder'); wait(3.5); mark('land'); // down the ladder from the trap
  wait(0.4); mark('shelf'); wait(1.1); // the book on a rung
  mark('walk2'); wait(0.6); // the line comes down as he walks to the stop-line
  card('d1', 3.04);
  mark('watch'); wait(4.0); // the heads work; he looks at each
  mark('reach'); wait(0.7);
  const s = card('d2', 2.4);
  T.haul = r(s + 1.2); T.STOP = r(T.haul + 4.1); // the reach and the haul: about six seconds; then the lever falls
  T.dieB = r(T.STOP + 0.5); T.dieA = r(T.STOP + 4.0); T.dieC = r(T.STOP + 8.6); T.dieD = r(T.STOP + 10.6); T.dead = r(T.dieD + 7.0); // B, A, C, D
  cur = r(T.dead + 5.7); // silence: only the hand nods
  card('d3', 2.4);
  mark('lift'); wait(2.2); // the lantern to the brow of the engine
  card('n1', 4.45, { hold: 5.0 });
  card('d4', 3.29);
  card('d5', 5.45);
  mark('sink'); wait(1.8); // the lantern sinks; at his feet the hand is still nodding
  card('d6', 3.12);
  card('d7', 2.62);
  mark('moment'); wait(3.0); // a long moment; the hand nods
  card('d8', 4.87);
  card('d9', 2.4);
  card('d10', 3.87);
  T.takeH = r(T.d10 + 1.2);
  card('d11', 2.4);
  mark('chop'); wait(2.7); // the hatchet up, the stroke; the cord parts; the hand falls and lies
  T.cut = r(T.chop + 1.3);
  card('d12', 2.4);
  mark('sweep'); wait(2.7);
  card('d13', 3.29);
  card('d14', 4.04);
  mark('climb'); wait(1.6); // up the ladder with the lantern; the under-stage begins to slide while his boots are still on the rungs
  mark('sl2'); wait(HSL);
  // III. The Cleared Quay
  mark('III'); wait(0.2); mark('up'); wait(2.7); // up through the floor trap
  mark('walk3'); wait(0.6); // to the lamp-post (the first line comes down as he walks); he looks at the lamp
  card('e1', 2.4);
  card('e2', 6.04);
  card('e3', 2.4);
  T.douse = r(T.e3 + 0.8); cur = Math.max(cur, T.douse + 3.4); // he lifts the lamp off its hook, the flame goes out, he sets it down; the cut cord swings once
  mark('book'); wait(0.8);
  card('e4', 5.12); // read aloud as he writes
  mark('raise'); wait(3.1); // the new hull up out of the boards on a line; a new post and a new lamp
  card('e5', 4.45);
  mark('step'); wait(0.4); // the Doubter steps forward
  card('e6', 2.4);
  card('e7', 2.4);
  card('e8', 2.4);
  card('e9', 3.79);
  card('e10', 4.29);
  mark('look'); wait(0.3); // he looks at the new lamp
  card('e11', 2.4, { hold: 2.4 });
  card('e12', 3.2);
  card('e13', 2.95);
  card('e14', 2.54);
  card('e15', 4.54);
  card('e16', 5.7);
  mark('writes'); wait(1.0); // the Doubter writes in a book of his own
  card('e17', 6.2);
  card('e18', 6.2);
  mark('last'); cur = r(cur - 0.45 + 0.3);
  // the last picture holds on the lamp's dip and rise: through the next whole dip, then the end (on a still lamp)
  const p = 0; mark('hold'); void p; T.END = r(cur + 0.2 + 0.34 * HBEAT + 1.0);
  return { HCARDS: cards, HT: T };
})();
/** The curtain call, after the last picture (the lamp's last dip, at HT.END): the last curtain shuts, the stage is changed behind it, it opens on the company, they bow twice, it shuts for good on a card. */
export const HL = { LAST: HT.END, LAST_BY: HT.END + 2.6, CALL: HT.END + 3.6, OPEN: HT.END + 4.4, OPEN_BY: HT.END + 6.6, BOWS: [HT.END + 7.6, HT.END + 10.4], DOWN: HT.END + 14.4, DOWN_BY: HT.END + 17.0 };
export const HEND = HT.END + 20.4, hCall = callOf(HL);
HCARDS.push({ id: 'fin', in: HL.DOWN_BY + 0.2, out: HEND });
/** The card on show at t: { c, p } with p 0 (up in the flies) .. 1 (down); null when none. */
export function hCardAt(t) {
  for (const c of HCARDS) { const p = t < c.in ? 0 : t < c.out ? smooth((t - c.in) / 0.55) : 1 - smooth((t - c.out) / 0.45); if (p > 0) return { c, p }; }
  return null;
}
/** Back one line: running, to just before the line on show (or the one before if this has only just come down); held, to the line already down. */
export function hBackTo(t, held = false) {
  const i = HCARDS.findLastIndex((c) => c.in <= t - 0.2); if (i < 0) return 0;
  const j = t - HCARDS[i].in > 2.2 || t >= HCARDS[i].out ? i : Math.max(0, i - 1);
  return held ? HCARDS[j].in + 1.0 : Math.max(0, HCARDS[j].in - 0.7);
}
/** Reduced motion: a still for every line and for each beat of the business between (the stop, each head's death, the silence, the stroke, the new hull). */
export const HSTILLS = (() => {
  const s = [1.0, HT.toStair + 1.6, HT.down + 1.2, HT.sl1 + HSL + 0.5, HT.land + 0.3, HT.walk2 + 1.8, HT.watch + 2.4, HT.haul + 2.0, HT.STOP + 0.4, HT.dieB + 3.0, HT.dieA + 1.6, HT.dieA + 4.2, HT.dieC + 1.8, HT.dieD + 3.0, HT.dead + 0.4, HT.dead + 4.0,
    HT.lift + 2.2, HT.sink + 2.0, HT.moment + 2.0, HT.takeH + 0.9, HT.chop + 0.9, HT.cut + 1.3, HT.sweep + 1.6, HT.climb + 1.4, HT.sl2 + HSL + 0.5, HT.up + 3.2, HT.walk3 + 2.2, HT.douse + 0.9, HT.douse + 1.6, HT.douse + 3.2, HT.raise + 1.6, HT.raise + 3.2, HT.step + 0.9, HT.look + 0.9, HT.writes + 1.2, HT.END];
  for (const c of HCARDS) s.push(c.in + Math.min(1.4, (c.out - c.in) / 2 + 0.3));
  const settle = (x) => { for (let i = 0; i < 6; i++) { const c = hCardAt(x); if (!c || c.p >= 1) return x; x = x < c.c.out ? c.c.in + 0.6 : c.c.out + 0.46; } return x; }; // never a card half let down or half hoisted
  // in the silence after the heads, and while the cards say the engine has stopped and its hand has not, the picture is taken with the hand (and the lamp) at the bottom of a nod
  const nodOn = HCARDS.filter((c) => c.id === 'd6' || c.id === 'd7'), onNod = (x) => {
    if (!((x >= HT.dead && x < HT.dead + 5.7) || nodOn.some((c) => x >= c.in && x < c.out))) return x;
    const y = HT.hold + 0.88 + Math.round((x - HT.hold - 0.88) / HBEAT) * HBEAT, c = hCardAt(y); return !c || c.p >= 1 ? y : x; };
  s.push(HL.OPEN_BY + 0.4, HL.BOWS[1] + 1.3, HL.DOWN_BY + 1.4); // the company before the house; the bow; the last card
  return [...new Set(s.map((x) => Math.round(onNod(settle(Math.min(x, HEND))) * 100) / 100))].filter((x) => x <= HEND).sort((a, b) => a - b);
})();
/** Stage noises by second (the page plays them only once sound has been asked for). */
export const HCUES = (() => {
  const c = [];
  for (let i = 0; i < 4; i++) c.push({ t: HT.down + 0.25 + i * 0.75, k: 'plank' }); // the stair
  c.push({ t: HT.sl1 + 0.1, k: 'rope' }, { t: HT.II + 0.5, k: 'hum' });
  for (let i = 0; i < 4; i++) c.push({ t: HT.ladder + 0.4 + i * 0.9, k: 'plank' });
  c.push({ t: HT.haul + 0.2, k: 'rope' }, { t: HT.haul + 2.2, k: 'rope' }, { t: HT.STOP, k: 'clack' }, { t: HT.STOP + 0.15, k: 'thunder' });
  c.push({ t: HT.dieA + 2.3, k: 'thud' }, { t: HT.dieC + 0.5, k: 'clatter' });
  c.push({ t: HT.cut, k: 'chop' }, { t: HT.cut + 0.62, k: 'clatter' });
  for (let i = 0; i < 3; i++) c.push({ t: HT.sweep + 0.4 + i * 0.95, k: 'creak' });
  for (let i = 0; i < 3; i++) c.push({ t: HT.climb + 0.3 + i * 0.9, k: 'plank' });
  c.push({ t: HT.sl2 + 0.1, k: 'rope' });
  for (let i = 0; i < 4; i++) c.push({ t: HT.up + 0.3 + i * 0.8, k: 'plank' });
  c.push({ t: HT.douse + 3.05, k: 'bump' }, { t: HT.raise - 1.6, k: 'rope' }, { t: HT.raise + 0.2, k: 'rope' }, { t: HT.raise + 1.6, k: 'rope' }, { t: HT.raise + 3.0, k: 'thud' }, { t: HT.raise + 3.2, k: 'hum' });
  c.push(...hCall.cues);
  return c.sort((a, b) => a.t - b.t);
})();

// ---------------------------------------------------------------- where things stand in each cut
/** Spacing for each cut (keyed as CUTS): `b` how far apart about x = 512, `ss` the scenery's scale; `vis` the curtains' share of the frame. Players take CUTS[cut].fs. `hd` shrinks the brass hand where the house is narrow, so its raised fingers stay under the rocker's head. */
const HLAY = { narrow: { hd: 0.7, hco: 0.44, hup: 60, ho: 0.92, b: 0.62, ss: 0.8, stair: 0.3, np: 0.06, dIn: 1, rail: 0.75, hull: 1.25, hc: 0.5 }, mid: { hd: 0.75, b: 1, ss: 1, stair: 0.36, np: 0.13, dIn: 1, rail: 1, hull: 1.25 }, wide: { b: 1.45, ss: 1.18, stair: 0.4, np: 0.08, dIn: 1, rail: 1, hull: 1.25, fanA: 55, fanC: 15 } }; // (fanA, fanC: how far the stick-head and the chain lean out, so that four heads in a low room do not cover each other)
/** How much of the frame each side curtain covers, as the engine's stage.css sets it (min(curtain width, N cqw)). */
export const HCURT = { narrow: 0.055, mid: 0.09, wide: 0.05 };
/** A cut's measures: the view, players' scale, spacing; and the places, in plate x for the cut (quay places on the quay's flats, under-stage ones on the Dessous'). */
export function hLay(cut) {
  if (hCache.has('L' + cut)) return hCache.get('L' + cut);
  const C = CUTS[cut] ?? CUTS.mid, H = HLAY[cut] ?? HLAY.mid, view = C.view, fs = C.fs, vw = view[1] - view[0], X = (x) => 512 + (x - 512) * H.b;
  const vh = view[3] - view[2], cm = Math.min(0.1765 * vh / vw, HCURT[cut] ?? 0.09) + 0.012, v0 = view[0] + cm * vw, v1 = view[1] - cm * vw, ss = H.ss; // what shows between the curtains (and their fringe)
  const fanA = H.fanA, fanC = H.fanC;
  const jb = clamp(FEET - HM.keeper.h * fs - 24, 670, 690); // the joists' bottom edge (the Keeper passes in front of them: his hat may cross a beam in the wide cut)
  const L = { cut, view, fs, ss, b: H.b, X, v0, v1, vw, SW: vw + 520, joistY: jb - 40, jb, headTop: Math.max(jb, view[2]) + 24, fanA, fanC }, U = (u) => v0 + u * (v1 - v0);
  // the quay, across what shows between the curtains: the hull on the left, the Keeper before it, the stair-head, its sign, the post at the water's edge, the Doubter upstage right
  // the Doubter whole inside the right curtain; the post (and its tag) clear of him by their half widths; the hull's bow end at hr, its stern into the left wing
  L.lS = ss * 1.2; L.pS = (315 * fs + 26 * L.lS) / ((1 - HDEF.post.hook[1]) * HDEF.post.h); L.tS = ss * 1.95; L.lS = ss * 1.2; L.hS = ss * H.hull; L.hSo = L.hS * (H.ho ?? 1); L.hullY = FEET + 2 - (H.hup ?? 0) * ss; /* on a phone the old hull stands upstage, on the quay's back edge, so it reads over the gaps between them */ L.dS = fs * 0.9; L.rS = ss * H.rail;
  L.dHalf = 38 * fs; L.doubter = v1 - L.dHalf * H.dIn - 6; L.cask = L.doubter + 22 * fs; // (on a phone he stands a little into the wing)
  L.post = L.doubter - L.dHalf - 12 - (18 * L.pS + HM.tagOld.w * L.tS - 6);
  L.stair = U(H.stair); L.kq = L.stair; L.signX = L.stair - 0.5 * HM.stairRail.w * L.rS - 0.2 * HM.sign.w * ss;
  L.hull = H.hc != null ? U(H.hc) : L.stair + 10 - (1 - HM.hullOld.pin[0]) * HM.hullOld.w * L.hS; L.hullO = H.hco != null ? U(H.hco) : L.hull; L.newPost = U(H.np); L.offL = view[0] - 80 * fs; // the hull on the stocks behind the stair-head, running off into the left wing (on a phone, across the back of the quay, the whole hull)
  // the Keeper's arm: one rigid board on the shoulder pin; things are put where the glove reaches
  const K = HM.keeper, armL = (HM.keeperArm.glove[1] - HM.keeperArm.pin[1]) * HM.keeperArm.h * fs; L.armL = armL;
  const shOf = (x, turn) => [x + (K.shoulder[0] - K.pin[0]) * K.w * fs * turn, FEET + (K.shoulder[1] - K.pin[1]) * K.h * fs];
  const reachTo = (sh, th) => [sh[0] - Math.sin(th * hR) * armL, sh[1] + Math.cos(th * hR) * armL];
  // III: he stands left of the old post, facing it; the lamp's ring is where his glove reaches up
  { const hook = HM.post.hook, hx = (hook[0] - HM.post.pin[0]) * HM.post.w * L.pS, hy = (hook[1] - HM.post.pin[1]) * HM.post.h * L.pS, ring = [L.post + hx, FEET + 2 + hy + 26 * L.lS], sh0 = shOf(0, -1), dy = ring[1] - 6 - sh0[1];
    L.kPost = ring[0] - Math.sqrt(Math.max(0, armL * armL - dy * dy)) - sh0[0]; L.kPost = Math.min(L.kPost, L.post - 46 * fs); L.ring = ring; L.kPost2 = Math.max(L.kPost, L.post - 26 * fs); } // (once the new hull stands he steps back toward the old post, clear of the new one)
  // the Dessous, laid out across what shows between the curtains: the ladder from the trap; he stands right of it, facing the engine; the hand at the engine's foot,
  // before its fire-door; the engine (turned so its fire-door faces him) runs on to the right, its tail behind the curtain if the house is narrow
  { L.handS = ss * 1.6 * (H.hd ?? 1); L.plateS = 1.7; const lad = 40 * ss, kd = 64 * fs, hd = 62 * fs + 48 * ss * 1.6, eL = 26, span = (es) => lad + kd + hd - eL + 420 * es;
    const es = clamp((v1 + 30 - v0 - (lad + kd + hd - eL)) / 420, 0.66, 1.3), extra = Math.max(0, v1 - 10 - (v0 + span(es)));
    L.es = es; L.hs = Math.min(es * 1.3, 1.75); L.ladder = v0 + lad + extra * 0.5; L.kd = L.ladder + kd; L.engine = L.kd + hd - eL + 210 * es; L.hand = L.kd + 62 * fs + 48 * L.handS; /* a smaller hand stands nearer him, clear of the rocker's head */ L.kl = L.hand + 30 * fs; }
  { const sh = shOf(L.kd, -1), th = Math.asin(clamp((sh[0] - L.ladder) / armL, -0.97, 0.97)) / hR;
    L.rest = { book: reachTo(sh, th), hatchet: reachTo(sh, th + 22), broom: reachTo(sh, th - 16), grip: reachTo(sh, -158), release: reachTo(sh, -18), thBook: th };
    // the brass plate stands on the engine's brow, between the middle necks; he steps up and holds the lantern at its near edge
    const em = HM.engine, top = FEET + 2 - em.h * L.es * 0.93, pw = HM.brass.w * L.es * L.plateS, ph = HM.brass.h * L.es * L.plateS;
    L.browX = Math.min(L.engine + 0.06 * em.w * L.es, v1 - pw / 2 - 8); L.browY = top + 4 + ph / 2; L.liftTo = [L.browX - pw / 2 - 8, L.browY - 64 * fs]; // (the lantern hangs below his glove)
    const shY = shOf(0, -1)[1], reach = Math.sqrt(Math.max(0, armL * armL - (L.liftTo[1] - shY) ** 2)) * 0.92;
    L.kl = Math.max(L.kd, L.liftTo[0] + (K.shoulder[0] - K.pin[0]) * K.w * fs - reach);
    L.chopAt = [L.hand + 2 * L.handS, FEET - HM.hand.h * L.handS - 10 * ss]; }
  hCache.set('L' + cut, L); hFitHeads(L); return L;
}
/** Each neck's scale in a cut: the largest (up to 1) at which its head, working, stays below the joists (and inside the frame's top). */
function hFitHeads(L) {
  L.hk = { A: 1, B: 1, C: 1, D: 1 }; const top = { A: 1e9, B: 1e9, C: 1e9, D: 1e9 }, base = {};
  for (let t = HT.II + 1; t < HT.STOP; t += 0.1) { const E = { cords: {}, eyes: {} }; hHeads(t, L, 0, 512, {}, {}, E); for (const k of 'ABCD') { top[k] = Math.min(top[k], E.heads[k].top); base[k] = E.heads[k].base[1]; } }
  for (const k of 'ABCD') L.hk[k] = clamp((base[k] - L.headTop) / Math.max(1, base[k] - top[k]), 0.4, 1);
}

// ---------------------------------------------------------------- small geometry
const hR = Math.PI / 180, hRot = (v, d) => { const c = Math.cos(d * hR), s = Math.sin(d * hR); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c]; };
const hAdd = (a, b) => [a[0] + b[0], a[1] + b[1]];
const hAt = (role, f) => { const m = HM[role], p = m.pin ?? [0.5, 0.5]; return [(f[0] - p[0]) * m.w, (f[1] - p[1]) * m.h]; }; // an anchor, in units from the pin, at scale 1
/** The world point of anchor f on a board posed at [x, y, deg, scale, turn]. */
const hPtOn = (role, pose, f) => { const v = hAt(role, f), s = pose[3] || 1, tn = pose[4] ?? 1; return hAdd([pose[0], pose[1]], hRot([v[0] * s * tn, v[1] * s], pose[2])); };
const hEase2 = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u);
/** A fall with rebounds: 0 -> 1 by gravity over the first `f` of u, then small bounces of the given heights (fractions of the fall). */
const hBounce = (u, f, hs) => { if (u <= 0) return 0; if (u < f) return hEase2(u / f); let a = f; const w = (1 - f) / hs.length; for (const h of hs) { if (u < a + w) return 1 - h * Math.sin((Math.PI * (u - a)) / w); a += w; } return 1; };

/** A chain of segments (board angles from the directions they point), from a base pin: returns each segment's pose and the tip. dirs: degrees clockwise from straight up. */
function hChain(roles, base, dirs, sc, sy = 1) {
  const poses = []; let p = base; const out = [];
  roles.forEach((role, i) => {
    const m = HM[role], [top, bot] = m.hinge, v = [(top[0] - bot[0]) * m.w, (top[1] - bot[1]) * m.h], phi0 = Math.atan2(v[1], v[0]) / hR, deg = -90 + dirs[i] - phi0;
    poses.push([p[0], p[1], deg, sc]); out.push(p); p = hAdd(p, hRot([v[0] * sc, v[1] * sc * sy], deg)); // sy: the board foreshortened along its own length (falling toward the house)
  });
  return { poses, tip: p, joints: out };
}
/** A head on the tip of its neck: its pose from where its neck pin lands and how it is tilted (0: as painted, snout left; + snout up). */
const hHead = (role, tip, tilt, sc) => [tip[0], tip[1], tilt, sc];

// ---------------------------------------------------------------- the clock's tracks, per cut (built once)
export function hTabs(cut) {
  if (hCache.has('T' + cut)) return hCache.get('T' + cut);
  const L = hLay(cut), fs = L.fs, DOWN = 400 * fs, UP = FEET - L.joistY + 6; const T = HT;
  // the Keeper: [t, x, dy, lean, turn]; x on whichever flats he stands on ('l': an even walk)
  const S2 = L.stair + 18 * L.ss;
  const K = [[0, L.offL, 0, 0, -1], [1.4, L.offL, 0, 0, -1], [6.2, L.kq, 0, 0, -1, 'l'], [T.q2 - 0.7, L.kq, 0, 0, -1], [T.q2 - 0.2, L.kq, 0, 0, 1], [T.toStair, L.kq, 0, 0, 1], [T.toStair + 0.5, L.kq, 0, 0, -1], [T.toStair + 2.4, L.stair, 0, 0, -1, 'l'],
    [T.down, L.stair, 0, 0, -1], [T.down + 3.6, S2, DOWN, 0, -1, 'l'],
    // the Dessous (x on its flats): down the ladder from the trap, to the stop-line facing the engine; to the brow and back; back up the ladder
    [T.II, L.ladder, -UP, 0, -1], [T.ladder, L.ladder, -UP, 0, -1], [T.land, L.ladder, 0, 0, -1, 'l'], [T.walk2, L.ladder, 0, 0, -1], [T.walk2 + 2.0, L.kd, 0, 0, -1, 'l'],
    [T.lift - 0.1, L.kd, 0, 0, -1], [T.lift + 1.2, L.kl, 0, 0, -1, 'l'], [T.sink + 0.6, L.kl, 0, 0, -1], [T.sink + 2.0, L.kd, 0, 0, -1, 'l'],
    [T.climb - 0.2, L.kd, 0, 0, -1], [T.climb + 0.6, L.ladder, 0, 0, -1, 'l'], [T.sl2 + 2.2, L.ladder, -UP, 0, -1, 'l'],
    // III (on the quay again): up through the trap, to the old post; he turns to the new hull, to the Doubter, to the new lamp
    [T.III, S2, DOWN, 0, -1], [T.up, S2, DOWN, 0, -1], [T.up + 2.7, L.stair, 0, 0, -1, 'l'], [T.walk3, L.stair, 0, 0, -1], [T.walk3 + 2.0, L.kPost, 0, 0, -1, 'l'],
    [T.raise + 0.2, L.kPost, 0, 0, -1], [T.raise + 0.7, L.kPost, 0, 0, 1], [T.raise + 3.2, L.kPost, 0, 0, 1], [T.raise + 4.6, L.kPost2, 0, 0, 1, 'l'],
    [T.e6 - 0.5, L.kPost2, 0, 0, 1], [T.e6, L.kPost2, 0, 0, -1], [T.look, L.kPost2, 0, 0, -1], [T.look + 0.5, L.kPost2, 0, 0, 1],
    [T.e14 + 0.2, L.kPost2, 0, 0, 1], [T.e14 + 0.7, L.kPost2, 0, 0, -1], [T.e17 + 4.0, L.kPost2, 0, 0, -1], [T.last + 0.2, L.kPost2, 0, 0, -1], [T.last + 0.7, L.kPost2, 0, 0, 1]];
  // his head: [t, tilt] (+ looks up, - down)
  const KH = [[0, 0], [T.q1, 4], [T.q2 - 0.3, -6], [T.q2 + 2.6, -6], [T.q3 + 0.4, -12], [T.q4 + 1.6, -12], [T.toStair, 0], [T.q6, -16], [T.down, -10],
    [T.walk2 + 1.0, 6], [T.walk2 + 2.6, 20], [T.watch + 1.2, 26], [T.watch + 2.6, 14], [T.watch + 3.8, 24], [T.reach + 0.4, 6], [T.STOP, 10], [T.dieB + 2, 20], [T.dieA + 2, 16], [T.dieC + 1, 8], [T.dieD + 3, 4], [T.dead, -4], [T.d3, 0],
    [T.lift + 1.0, 14], [T.d5 + 3, 14], [T.sink + 1.6, -24], [T.d7 + 2, -22], [T.d8 + 2, -14], [T.d10 + 1, -6], [T.chop + 0.8, -18], [T.cut + 1.0, -26], [T.sweep + 3, -22], [T.d13 + 1.5, -6], [T.d14 + 2, 0], [T.climb + 0.6, 22],
    [T.up + 3.4, 6], [T.walk3 + 1.6, 18], [T.e2 + 2, 14], [T.douse + 0.8, 22], [T.douse + 2.9, 8], [T.book + 0.4, -18], [T.e4 + 4.5, -18], [T.raise + 0.7, 2], [T.raise + 3.5, 0], [T.e5 + 2, 4], [T.e6 + 0.5, 2], [T.e9, -4], [T.look + 0.6, 14], [T.e12 + 2, 16], [T.e13 + 2, 6], [T.e14 + 1, 2], [T.e15 + 3, -12], [T.e16 + 2, -16], [T.writes + 1, -2], [T.e18 + 1, 6], [T.last + 1.0, 14]];
  // the Doubter: [t, x, dy, scale-factor, head tilt]; upstage by his cask (a little smaller, a little up) until he steps forward
  // the Doubter: [t, x, dy, scale-factor, head turned toward the Keeper (deg), body (deg, his weight)]; upstage by his cask (a little smaller, a little up) until he steps forward
  const dx = L.doubter, RT = 3.0;
  const D = [[0, dx, -24, 0.9, 0, 0], [T.q3 - 0.2, dx, -24, 0.9, 0, 0], [T.q3 + 0.8, dx, -24, 0.9, 12, 0], [T.q4 + 1.5, dx, -24, 0.9, 12, 0], [T.q4 + 2.6, dx, -24, 0.9, 0, 0],
    [T.q5, dx, -24, 0.9, 0, 0], [T.q5 + 2.2, dx, -24, 0.9, 0, -2.2], [T.down, dx, -24, 0.9, 0, -2.2], [T.down + 0.8, dx, -24, 0.9, 9, -2.2], [T.II, dx, -24, 0.9, 0, 0],
    [T.douse + 1.0, dx, -24, 0.9, 0, 0], [T.douse + 1.8, dx, -24, 0.9, 12, 0], [T.book + 1.0, dx, -24, 0.9, 12, 0], [T.book + 1.6, dx, -24, 0.9, 0, 0], [T.e4 + 1.4, dx, -24, 0.9, 0, 0], [T.e4 + 3.2, dx, -24, 0.9, 0, 2],
    [T.raise + RT - 0.6, dx, -24, 0.9, 0, 2], [T.raise + RT + 0.4, dx, -24, 0.9, 14, 2], [T.step - 0.7, dx, -24, 0.9, 10, 2], [T.step + 0.3, dx, 0, 1, 0, 0],
    [T.e6 + 1, dx, 0, 1, 6, 0], [T.e8 + 2, dx, 0, 1, 4, 0], [T.e14, dx, 0, 1, 8, 0],
    [T.writes, dx, 0, 1, 2, 0], [T.writes + 0.6, dx, 0, 1, -18, 0], [T.e17 - 0.2, dx, 0, 1, -16, 0], [T.e17 + 0.6, dx, 0, 1, 4, 0], [T.last + 1, dx, 0, 1, 10, 0]];
  const out = { K, KH, D, DOWN, UP };
  hCache.set('T' + cut, out); return out;
}
/** How far the quay's and the Dessous' flats are slid along their grooves (0 in place; the quay goes off left, the Dessous comes in from the right). */
export function hSlide(t, L) {
  const f1 = smooth((t - HT.sl1) / HSL), f2 = smooth((t - HT.sl2) / HSL);
  const q = t < HT.sl2 ? -L.SW * f1 : -L.SW * (1 - f2), d = t < HT.sl2 ? L.SW * (1 - f1) : L.SW * f2;
  return { q, d, quayOn: t < HT.sl1 + HSL || t > HT.sl2, dessOn: t > HT.sl1 && t < HT.sl2 + HSL };
}
/** The tableau the clock is in: 1, 2 or 3 (a slide belongs to the one that is coming). */
export const hAct = (t) => (t < HT.sl1 ? 1 : t < HT.sl2 ? 2 : 3);

// ---------------------------------------------------------------- the heads (each its own movement, each its own death)
/** How alive each head is (1 working, 0 dead) and where it is in its death (0 not begun .. 1 done). */
export function hLife(t) {
  const u = (t0, d) => clamp((t - t0) / d);
  return { B: { d: u(HT.dieB, 5.2), eye: 1 - smooth(u(HT.dieB + 3.2, 2.0)) }, A: { d: u(HT.dieA, 3.8), eye: 1 - smooth(u(HT.dieA + 2.4, 1.4)) }, C: { d: u(HT.dieC, 2.2), eye: 1 - smooth(u(HT.dieC + 1.3, 0.9)) }, D: { d: u(HT.dieD, 7.0), eye: 1 - smooth(u(HT.dieD + 6.0, 1.6)) } }; // each eye stays lit through its head's going, so the going is seen
}
function hHeads(t, L, ox, lanternX, P, R_, E) {
  const es = L.es, hs = L.hs, eng = [L.engine + ox, FEET + 2], m = HM.engine, life = hLife(t), bw = E.bow ?? { A: 0, B: 0, C: 0, D: 0 }; // bw: how far each head is bowed (0..1), in the call
  const sock = m.sockets.map((f) => hPtOn('engine', [eng[0], eng[1], 0, es, -1], [f[0], f[1] + SINK])).sort((p, q) => p[0] - q[0]); // the engine is turned about: its fire-door to the left
  const tw = (t0) => Math.min(t, t0); // each works until its own death begins (the engine's stop does not stop a man under the stage)
  const heads = {};
  const hk = L.hk ?? { A: 1, B: 1, C: 1, D: 1 }, sq = {}; // each neck's own scale, so that its head stays under the joists in this cut
  const deep = (m.sockets[0][1] + SINK - MOUTHS[0].y) * m.h * es; // from the opening's middle down to the pin
  const place = (k, roles, dirs, pin, headRole, tilt, sy = 1) => {
    const base = [pin[0] - Math.tan(clamp(dirs[0], -50, 50) * hR) * deep, pin[1]]; // the foot goes to and fro under the lip, so that the neck comes up through the opening however it leans
    const hsk = hs * hk[k.slice(1)]; sq[k] = { base, deg: 0, sy, hs: hsk };
    const ch = hChain(roles, base, dirs, hsk, sy); sq[k].deg = ch.poses[0][2];
    ch.poses.forEach((p, i) => { if (i === 0) P[`${k}0`] = sy === 1 ? p : [...p, 1, sy]; else R_[`${k}${i}`] = p[2] - ch.poses[i - 1][2]; });
    const hp = hHead(headRole, ch.tip, tilt, hsk); R_[`${k}h`] = hp[2] - ch.poses.at(-1)[2];
    heads[k] = { pose: hp, role: headRole, base, tip: ch.tip, joints: ch.joints };
    return hp;
  };
  const headPt = (k, f) => { // a point on a head; a neck hung on a horizontal pin (A's fall) squashes all that is on it, along its first segment
    const h = heads[k], m2 = HM[h.role], q = sq[k], v = [(f[0] - m2.neck[0]) * m2.w * q.hs, (f[1] - m2.neck[1]) * m2.h * q.hs], w = hAdd(h.pose, hRot(v, h.pose[2]));
    if (q.sy === 1) return w; const l = hRot([w[0] - q.base[0], w[1] - q.base[1]], -q.deg); return hAdd(q.base, hRot([l[0], l[1] * q.sy], q.deg)); };
  // D, the rocker (socket 0): a short thick neck that nods like a pendulum on its pin, a swinging weight below; it leans toward the lantern while it lives
  { const tt = tw(HT.dieD), dd = life.D.d, fade = 1 - smooth(dd), decay = Math.exp(-dd * 3.2) * fade, wK = smooth((t - HT.II - 0.6) / 1.6) * (1 - smooth((t - HT.climb) / 1.4)), lean0 = clamp((lanternX - sock[0][0]) / 320, -1, 1) * 13 * wK; // he leans toward the lantern only while it is down here
    const lean = lean0 * (t < HT.dieD ? 1 : fade), sw = 13 * Math.sin((2 * Math.PI * (t < HT.dieD ? t : HT.dieD + (t - HT.dieD) * 1.05)) / 2.8) * (t < HT.dieD ? 1 : decay);
    const dir = 18 + lean + sw + 34 * bw.D; void tt;
    place('nD', ['segL'], [dir], sock[0], 'headD', -dir * 0.45 + 4);
    R_.nDj = -(7 + 6 * Math.sin((2 * Math.PI * Math.min(t, HT.dieD + 3)) / 2.8 + 1.2)) * (t < HT.dieD ? 1 : Math.max(0, 1 - (t - HT.dieD) / 3)) - 2 * smooth((t - HT.dieD) / 1.2);
    const rodDeg = dir; P.nDrod = [sock[0][0], sock[0][1], rodDeg, hs]; const wb = hAdd(sock[0], hRot([0, 92 * hs], rodDeg)); P.nDw = [wb[0], wb[1], rodDeg, hs];
  }
  // B, the lift (socket 1): a neck of four segments that rises and falls on a line over a pulley in the flies, a counterweight box going the other way; dies when the line is slackened: it folds, lowest first
  let bTop;
  { const tt = tw(HT.dieB), f = 26 + 15 * Math.sin((2 * Math.PI * tt) / 5.2), sway = 3 * Math.sin((2 * Math.PI * tt) / 7.3), alive = [f + sway + 6, -f + sway + 6, f + sway + 6, -f + sway + 6], dead = [10, 130, -10, 140];
    const dirs = alive.map((a, i) => lerp(a, dead[i], smooth((life.B.d - i * 0.16) / 0.42)) + 26 * bw.B);
    const tilt = lerp(6 * Math.sin((2 * Math.PI * tt) / 5.2 + 0.8), -24, smooth(life.B.d)) + 22 * bw.B;
    place('nB', ['segS', 'segS', 'segS', 'segS'], dirs, sock[1], 'headB', tilt);
    bTop = headPt('nB', HM.headB.top ?? [0.55, 0.1]);
  }
  // C, the chain (socket 2): six small segments weaving with a phase running up the chain; the lower jaw chatters on a cord and a weight; dies all at once in one clatter
  let cJaw, cMouth;
  { const tt = tw(HT.dieC), w = (2 * Math.PI * tt) / 3.4, base = [14, 8, 0, -8, -14, -18].map((b) => b + (L.fanC ?? 0)), alive = base.map((b, i) => b + 13 * Math.sin(w - 0.9 * i)), dead = [-72, 100, -104, 96, -82, 76];
    const v = hBounce(life.C.d, 0.34, [0.14, 0.06, 0.025]), dirs = alive.map((a, i) => lerp(a, dead[i], v) + 11 * bw.C);
    place('nC', ['segS', 'segS', 'segS', 'segS', 'segS', 'segS'], dirs, sock[3], 'headC', lerp(5 * Math.sin(w - 5.5) - 4, -30, v) + 25 * bw.C);
    const ch = Math.max(0, Math.sin((2 * Math.PI * tt) / 0.62)); R_.nCj = -(4 + 13 * ch) * (1 - v) - 2 * v;
    cJaw = headPt('nC', [0.6, 0.98]); cMouth = headPt('nC', HM.headC.mouth);
    E.jawOpen = ch * (1 - v);
  }
  // A, the stick (socket 2): one long rigid neck rocking on a pin at its foot through a sine (head-up, tail-up), worked by a stick from under the stage; dies when the stick is let go:
  // it topples forward, toward the house (seen foreshortened along its length), in one long fall with a small bounce
  { const fa = L.fanA ?? 26, tt = tw(HT.dieA), a0 = fa + 8 * Math.sin((2 * Math.PI * tt) / 4.6), v = hBounce(life.A.d, 0.56, [0.08, 0.03]), dir = lerp(a0, fa, v) + 30 * bw.A, sy = 1 - 0.8 * v;
    place('nA', ['segL', 'segL'], [dir, dir - 3], sock[2], 'headA', lerp(-2 - 0.9 * (a0 - fa), -6, v), sy);
    P.nAstick = [...heads.nA.base, dir, hs];
  }
  // the eyes (lamps behind silk), the rosin flash at C's mouth, the jaw's cord and weight, B's line, pulley and box
  for (const k of ['A', 'B', 'C', 'D']) { const h = heads['n' + k], e = headPt('n' + k, HM['head' + k].eye ?? [0.4, 0.35]); E.eyes[k] = [e[0], e[1], life[k].eye]; }
  const flash = (t - HT.II) % 6.3, sp = t < HT.dieC && t > HT.II + 1 && flash < 0.4 ? Math.sin((Math.PI * flash) / 0.4) : 0; E.spark = [cMouth[0], cMouth[1], sp];
  const jt = hAdd(sock[3], [14 * es, 30 * es]); E.cords.nCcord = [cJaw, hAdd(sock[3], [8 * es, 4 * es])]; P.nCw = [jt[0], jt[1] + 26 * es + 10 * (E.jawOpen ?? 0) * es, 0, es * 0.62]; E.cords.nCwl = [hAdd(sock[3], [8 * es, 4 * es]), [jt[0], jt[1] + 26 * es + 10 * (E.jawOpen ?? 0) * es]];
  const pul = [sock[1][0] + 4 * es, L.joistY - 40], lineL = Math.hypot(bTop[0] - pul[0], bTop[1] - pul[1]), box = [pul[0] + 36 * hs, pul[1] + clamp(150 + (300 - lineL) * 0.9, 40, 420)];
  P.nBp = [pul[0], pul[1] - 40, 0, es]; E.cords.nBl = [bTop, [pul[0] - 15 * es, pul[1] - 18]]; E.cords.nBwl = [[pul[0] + 17 * es, pul[1] - 18], box]; P.nBw = [box[0], box[1], 0, es * 0.8];
  const boxOf = (k) => { const c = [[0, 0], [1, 0], [0, 1], [1, 1]].map((f) => headPt(k, f)); return [Math.min(...c.map((q) => q[0])), Math.min(...c.map((q) => q[1])), Math.max(...c.map((q) => q[0])), Math.max(...c.map((q) => q[1]))]; };
  const topOf = (k) => boxOf(k)[1];
  E.heads = Object.fromEntries(Object.entries(heads).map(([k, h]) => [k.slice(1), { x: h.pose[0], y: h.pose[1], tip: h.tip, pose: h.pose, joints: h.joints, top: topOf(k), box: boxOf(k), base: h.base }]));
  E.sock = sock;
  return heads;
}

// ---------------------------------------------------------------- every board at second t
/** { P: id -> [x, y, deg, scale?, turn?, squash?] world pose of the pin, or null (hidden); R: id -> degrees on its parent; E: light, dark, cords, and what the tests look at }. */
export function hFrame(t, o = {}) {
  const cut = o.cut ?? 'mid', L = hLay(cut), TB = hTabs(cut), fs = L.fs, ss = L.ss, still = !!o.still, a = amb({ still, life: o.life ?? 1 }), P = {}, R_ = {}, E = { cords: {}, eyes: {}, glows: {}, lights: [], bow: o.bow };
  const sl = hSlide(t, L), act = hAct(t), xq = sl.q, xd = sl.d, T = HT, qI = t < T.II; // the quay is in its evening state until it has slid away; it comes back cleared
  const dip = hDip(t), bob = (w) => (still || !w ? [0, 0] : [Math.abs(Math.sin(t * 9)) * -5, 1.8 * Math.sin(t * 9)]);
  const Q = (v) => (sl.quayOn ? v : null), D_ = (v) => (sl.dessOn ? v : null);
  const hand = (t0, t1) => smooth((t - t0) / Math.max(0.01, t1 - t0)); // 0 before t0 .. 1 after t1
  const blend = (a1, b1, f) => (f <= 0 ? a1 : f >= 1 ? b1 : a1.map((v, i) => lerp(v, b1[i], f)));
  const hBlendA = (a1, b1, f) => { const d = ((((b1[2] - a1[2]) % 360) + 540) % 360) - 180; return [lerp(a1[0], b1[0], f), lerp(a1[1], b1[1], f), a1[2] + d * clamp(f)]; }; // poses whose turn goes the short way round
  // ---- the quay (I and III): the painted plate, its dawn copy, the stair-head, the hull, the post and its lamp, the Doubter by his cask
  const n = t < T.sl2 ? 1 : lerp(1, 0.4, smooth((t - T.sl2 - 0.6) / 4.6)); E.n = n; E.dawn = clamp((1 - n) / 0.6);
  P.quay = Q([512 + xq, 768, 0]); P.quayDawn = Q(!qI ? [512 + xq, 768, 0] : null);
  P.stairBack = Q([L.stair + xq, FEET - 10, 0, L.rS]); P.stairRail = Q([L.stair + xq, FEET + 2, 0, L.rS]); const signP = [L.signX + xq, FEET + 2, 0, ss * 0.6]; P.sign = Q(signP);
  P.nosing = Q([512 + xq, FEET - HM.floor.h * HM.floor.pin[1] - 22, 0]);
  const perch = hPtOn('sign', signP, HM.sign.perch ?? [0.5, 0.07]); P.rook = Q(qI ? [perch[0], perch[1], (still ? 0 : 2 * Math.sin(t * 0.7) * a) + 7 * (smooth((t - 13.0) / 0.4) - smooth((t - 14.2) / 0.5)), ss] : null);
  P.hullOld = Q(qI ? [L.hullO + xq, L.hullY, 0, L.hSo] : null);
  { const hc = [L.hullO + xq + 0.12 * HM.hullOld.w * L.hSo, L.hullY - 2 - HM.hullOld.h * L.hSo * 0.55], v = qI && sl.quayOn ? 0.8 : 0; E.glows.gHullOld = [hc[0], hc[1], v]; if (v) E.lights.push([hc[0], hc[1], 190 * L.hSo]); } // the old hull in the last of the evening light
  // the old post: in I the lamp hangs on its hook, the cord from it runs down through the planks and dips on the beat; in III the cord is cut (it hangs from the hook) and he takes the lamp down
  const pS = L.pS, lS = L.lS, postP = [L.post + xq, FEET + 2, 0, pS], hook = hPtOn('post', postP, HM.post.hook); P.post = Q(postP);
  const lineLen = 26 * lS, lampRest = [hook[0], hook[1] + lineLen + (qI ? 13 * dip * lS : 0)], hole1 = [L.post - 30 * pS + xq, FEET + 9];
  const tagAt = (pp) => { const q = hPtOn('post', pp, HM.post.tagpin); return [pp[0] + 18 * pp[3] + (HM.tagOld.w * L.tS) / 2 - 6, q[1]]; }; // the tag hangs on a nail on the post's right face, clear of the lamp
  const tp1 = tagAt(postP); P.tag1 = Q([tp1[0], tp1[1], (qI ? 2.5 * dip : 0) + (still ? 0 : 1.2 * a * Math.sin(t * 1.3)), L.tS]);
  P.hole1 = Q([hole1[0], hole1[1], 0, pS]);
  const bookOnPost = [L.post - 20 * pS + xq, lampRest[1] + HM.lampD.h * lS + 40 * fs]; // on the post's near face below where the lamp hung: the tag's word stays to be read
  // III: the new hull comes up out of the boards on a line let down from the flies; a new post and lamp come up after it; a red glow at her foot
  const RT = 3.0, rise = qI ? 0 : smooth((t - T.raise) / RT), rise2 = qI ? 0 : smooth((t - T.raise - 0.9) / 2.4), hullY = FEET + 2 + (1 - rise) * (HM.hullNew.h + 40) * L.hS;
  const hullOn = !qI && t > T.raise - 0.05; P.hullNew = Q(hullOn ? [L.hull + xq, hullY, 0, L.hS] : null);
  { const top = L.view[2] - 40, hx = L.hull + xq + 0.04 * HM.hullNew.w * L.hS, sling = hullY - HM.hullNew.h * L.hS * 0.86, ground = FEET - 4; // the block is above the frame: only the line shows
    const down = hand(T.raise - 1.8, T.raise - 0.2), slack = hand(T.raise + RT + 0.1, T.raise + RT + 0.6), away = hand(T.raise + RT + 0.7, T.raise + RT + 2.2);
    const sling0 = FEET + 2 + 40 * L.hS + 0.14 * HM.hullNew.h * L.hS; void ground; let end = t < T.raise ? [hx, lerp(top - 30, sling0, down)] : [hx, sling]; // down through the boards to her, then up with her
    if (t > T.raise + RT + 0.1) { const u = t - T.raise - RT - 0.1; end = [hx + 14 * slack * Math.exp(-u * 1.2) * Math.sin(u * 5), lerp(sling + 10 * slack, top - 30, away)]; }
    const lineOn = !qI && sl.quayOn && t > T.raise - 1.8 && t < T.raise + RT + 2.2;
    P.hullPul = Q(lineOn ? [hx, top - 120, 0, ss] : null); E.cords.hullLine = lineOn ? [[hx, top - 60], end] : null; E.hullLine = { end, sling, on: lineOn }; }
  const hg = qI ? 0 : smooth((t - T.raise - 2.2) / 1.4) * (0.8 + 0.08 * a * Math.sin(t * 5.1)), hgAt = [L.hull + xq - 0.12 * HM.hullNew.w * L.hS, FEET - 30 * L.hS];
  E.glows.gHull = [hgAt[0], hgAt[1], sl.quayOn ? hg : 0]; if (sl.quayOn && hg > 0.02) E.lights.push([hgAt[0], hgAt[1], 300 * L.hS * hg]);
  const hgl = qI ? 0 : 0.55 * smooth((t - T.raise - 1.4) / 1.6), hlAt = [L.hull + xq, FEET - HM.hullNew.h * L.hS * 0.5]; E.glows.gHullLt = [hlAt[0], hlAt[1], sl.quayOn ? hgl : 0]; // the new hull lit
  const post2P = [L.newPost + xq, FEET + 2 + (1 - rise2) * (HM.post.h + 30) * pS, 0, pS], hook2 = hPtOn('post', post2P, HM.post.hook), on2 = !qI && t > T.raise + 0.85;
  P.post2 = Q(on2 ? post2P : null);
  const dip2 = rise2 >= 1 ? hDip(t) : 0, lamp2 = [hook2[0], hook2[1] + lineLen + 13 * dip2 * lS]; P.lamp2 = Q(on2 ? [lamp2[0], lamp2[1], -2.5 * dip2, lS] : null); R_.lamp2L = 0;
  E.cords.lamp2line = on2 && sl.quayOn ? [hook2, [lamp2[0], lamp2[1] + 2]] : null;
  const hole2 = [L.newPost - 30 * pS + xq, FEET + 9], lamp2Bot = [lamp2[0], lamp2[1] + HM.lampD.h * lS * 0.93];
  E.cords.cord2 = on2 && sl.quayOn && lamp2Bot[1] < hole2[1] - 4 ? [lamp2Bot, hole2] : null; P.hole2 = Q(!qI ? [hole2[0], hole2[1], 0, pS] : null); // (the hole is in the boards before the new post comes up through it)
  const tp2 = tagAt(post2P); P.tag2 = Q(on2 ? [tp2[0], tp2[1], 2.5 * dip2 + (still ? 0 : 1.2 * a * Math.sin(t * 1.3 + 1)), L.tS] : null);
  const g2 = on2 && sl.quayOn ? 0.8 * hand(T.raise + 1.2, T.raise + 2.4) : 0, lc2 = [lamp2[0], lamp2[1] + 52 * lS]; E.glows.gLamp2 = [lc2[0], lc2[1], g2]; if (g2 > 0.02 && lc2[1] < CLIP) E.lights.push([lc2[0], lc2[1], 300 * lS * g2]);
  // the Doubter, the cask, the little book under his folded arms: he looks round at the Keeper now and then, and shifts his weight once in each tableau
  { const d = seg(TB.D, t).v, dx = d[0] + xq, dy = FEET + d[1], sc = fs * d[2], dp = [dx, dy, d[4], sc];
    P.doubter = Q(dp); const nk = hPtOn('doubter', dp, HM.doubter.neck); P.doubterH = Q([nk[0], nk[1], -d[3] + d[4], sc]);
    P.barrel = Q([L.cask + xq, FEET - 18, 0, fs * 0.85]);
    const wr = qI ? 0 : hand(T.writes, T.writes + 0.6) - hand(T.e17 - 0.2, T.e17 + 0.4), bk = hAdd([dx, dy], hRot([-24 * sc, -170 * sc - 16 * wr * sc], d[4]));
    P.dbook = Q([bk[0], bk[1], -10 - 12 * wr + d[4] + (wr > 0.9 && !still ? 2 * Math.sin(t * 13) : 0), sc * 0.55]);
    E.doubter = { x: dx, half: L.dHalf * d[2] / 0.9 };
  }
  // ---- the Dessous (II): the loft wall as one flown cloth, the underside of the quay, a ladder, the engine and its heads, the hand, the stop-line
  const jTop = L.joistY - 80, trapBot = jTop + HM.joists.trap[2] * HM.joists.h;
  P.cloth = D_([512 + xd, 768, 0]); P.joists = D_([512 + xd, jTop, 0]); P.darkBand = D_([512 + xd, jTop + 2, 0]); P.trapLt = D_([L.ladder + xd, trapBot - 4, 0, ss]); P.jhole = D_([L.hand + 6 * ss + xd, L.joistY + 30, 0, ss]); E.jh = [L.hand + 6 * ss + xd, L.joistY + 30];
  P.ladder = D_([L.ladder + xd, FEET + 2, 0]); P.timberL = D_([L.ladder - 150 * ss + xd, FEET + 4, 0, ss]); P.timberR = D_([L.engine + 250 * L.es + xd, FEET + 4, 0, ss]); P.windlass = D_([L.engine + 196 * L.es + xd, FEET + 2, 0, ss]);
  const engP = [L.engine + xd, FEET + 2, 0, L.es, -1]; P.engine = D_(engP); P.engineF = P.engine; P.brass = D_([L.browX + xd, L.browY, 0, L.es * L.plateS]);
  // ---- the Keeper: in I and III on the quay's flats, in II on the Dessous'; hidden only while below the boards or above the joists
  const kv = seg(TB.K, t), kw = bob(kv.walk), ox = t < T.II ? xq : t < T.III ? xd : xq, kx = kv.v[0] + ox, kdy = kv.v[1], turn = kv.v[3] >= 0 ? Math.max(0.03, kv.v[3]) : Math.min(-0.03, kv.v[3]);
  const kOn = t < T.down + 3.7 || (t >= T.II && t < T.sl2 + 2.3) || t >= T.up;
  const kp = [kx, FEET + kdy + kw[0], kw[1], fs, turn];
  const fist = hPtOn('keeper', kp, HM.keeper.fist), sh = hPtOn('keeper', kp, HM.keeper.shoulder), neck = hPtOn('keeper', kp, HM.keeper.neck), armL = L.armL;
  // ---- the arm: hanging, reaching, hauling, lifting, chopping, sweeping, writing. Keys: [t, degrees forward] or [t, {at: a point on the flats he stands on}]
  const RS = L.rest, Dx = (p) => [p[0], p[1]];
  const lampSet = [L.post - 52 * pS + xq, Math.min(FEET - 150 * fs, sh[1] + armL * 0.97)]; // as low as his glove goes, by the post's foot: there he lets the dark lamp down
  const keys = [[0, 6], [T.q4 - 0.1, 6], [T.q4 + 0.5, 50], [T.q4 + 2.1, 50], [T.q4 + 2.8, 6],
    [T.walk2 + 2.0, 6], [T.walk2 + 2.3, { at: RS.book }], [T.walk2 + 2.6, { at: RS.book }], [T.walk2 + 3.3, 6],
    [T.reach, 6], [T.reach + 0.7, { at: RS.grip }], [T.haul, { at: RS.grip }], [T.haul + 1.0, 70], [T.haul + 1.5, 140], [T.haul + 2.6, 62], [T.haul + 3.1, 120], [T.STOP, 20], [T.STOP + 0.6, { at: RS.release }], [T.STOP + 1.2, 6],
    [T.lift - 0.3, 6], [T.lift + 0.5, { fist: 1 }], [T.lift + 0.8, { fist: 1 }], [T.lift + 2.3, { at: L.liftTo }], [T.sink, { at: L.liftTo }], [T.sink + 1.6, { fist: 1 }], [T.sink + 1.9, { fist: 1 }], [T.sink + 2.2, 6],
    [T.takeH - 0.6, 6], [T.takeH, { at: RS.hatchet }], [T.takeH + 0.5, { at: RS.hatchet }], [T.takeH + 1.4, 40], [T.chop - 0.2, 40], [T.chop + 0.8, 160], [T.cut, { at: L.chopAt }], [T.cut + 0.5, { at: L.chopAt }],
    [T.d12 + 0.2, { at: RS.hatchet }], [T.d12 + 0.9, { at: RS.hatchet }], [T.d12 + 1.3, { at: RS.broom }], [T.d12 + 2.0, { at: RS.broom }], [T.sweep + 0.3, 34], [T.sweep + 0.8, 10], [T.sweep + 1.3, 38], [T.sweep + 1.8, 12], [T.sweep + 2.3, 36], [T.sweep + 2.8, 18],
    [T.d13 + 0.4, { at: RS.broom }], [T.d13 + 1.1, { at: RS.broom }], [T.d13 + 1.7, 6], [T.climb - 1.4, 6], [T.climb - 1.0, { at: RS.book }], [T.climb - 0.7, { at: RS.book }], [T.climb - 0.2, 6],
    [T.up, 6], [T.walk3 + 2.4, 6], [T.douse, 8], [T.douse + 0.6, { lamp: 0 }], [T.douse + 1.0, { lamp: 1 }], [T.douse + 1.9, { lamp: 1 }], [T.douse + 2.4, { set: 1 }], [T.douse + 2.75, { set: 1 }], [T.douse + 3.2, 8], [T.book, 8], [T.book + 0.3, { post: 1 }], [T.book + 0.75, { post: 1 }],
    [T.e4 + 0.45, { write: 1 }], [T.e4 + 4.6, { write: 1 }], [T.raise - 0.1, { post: 1 }], [T.raise + 0.2, { post: 1 }], [T.raise + 1.1, 44], [T.last + 4, 44]];
  const evalKey = (v) => {
    const to = (p) => Math.atan2(-(p[0] - sh[0]), p[1] - sh[1]) / hR;
    if (typeof v === 'number') return v * turn;
    if (v.at) return to([v.at[0] + ox, v.at[1]]);
    if (v.fist) return to([fist[0], fist[1] + 6]);
    if (v.lamp != null) return to([lampRest[0], lampRest[1] - 6 - 34 * lS * v.lamp]); // at the lamp's ring on its hook; lifted off
    if (v.set) return to(lampSet);
    if (v.post) return to(bookOnPost);
    if (v.write) return to([bookOnPost[0] + 4 * ss, bookOnPost[1] - 6]) + (still ? 0 : 3.5 * Math.sin(t * 11) * Math.sin(t * 2.3));
    return 0;
  };
  let armDeg; { const i = keys.findIndex((k) => k[0] > t); if (i < 0) armDeg = evalKey(keys.at(-1)[1]); else if (i === 0) armDeg = evalKey(keys[0][1]); else { const [t0, v0] = keys[i - 1], [t1, v1] = keys[i]; armDeg = lerp(evalKey(v0), evalKey(v1), smooth((t - t0) / (t1 - t0))); } }
  const glove = [sh[0] - Math.sin(armDeg * hR) * armL, sh[1] + Math.cos(armDeg * hR) * armL];
  P.keeper = kOn ? kp : null; P.keeperArm = kOn ? [sh[0], sh[1], armDeg, fs, turn] : null;
  const kh = seg(TB.KH, t).v[0]; P.keeperHead = kOn ? [neck[0], neck[1], kh * turn + kw[1], fs, turn] : null;
  // the props: each rests somewhere or is in his glove, and changes hands only where the glove is
  const inGlove = (o2) => [glove[0], glove[1], armDeg + o2 * turn];
  { // the book: in his glove; on a rung of the ladder through the Dessous; open on the post in III, below the tag. The pen goes with it
    const g = inGlove(-80), r2 = [RS.book[0] + xd, RS.book[1], -6], r3 = [bookOnPost[0], bookOnPost[1], -2];
    let b = g, on = kOn;
    if (t >= T.II && t < T.III) { b = t < T.climb - 1.2 ? blend(g, r2, hand(T.walk2 + 2.35, T.walk2 + 2.6)) : blend(r2, g, hand(T.climb - 0.95, T.climb - 0.7)); on = sl.dessOn && (kOn || (t > T.walk2 + 2.4 && t < T.climb)); }
    if (t >= T.III) { b = blend(g, r3, hand(T.book + 0.3, T.book + 0.6)); on = kOn || (sl.quayOn && t > T.book); }
    const shut = t >= T.III ? 1 - hand(T.book + 0.6, T.book + 0.8) : 1, op = t >= T.III ? hand(T.book + 0.8, T.book + 1.05) : 0; // the closed book turns edge-on, then the open one turns out from edge-on
    const o3 = t < T.III ? r3 : blend(r3, [glove[0], glove[1] - 8 * fs, 4 * turn], hand(T.raise - 0.1, T.raise + 0.2)); // the word written, he takes the open book off the post and keeps it in his hand to the end
    P.book = on && op <= 0 ? [b[0], b[1], b[2], fs, Math.max(0.03, shut)] : null; P.bookOpen = on && op > 0 ? [o3[0], o3[1], o3[2], fs, Math.max(0.03, op)] : null;
    const withBook = [b[0] + 8 * fs, b[1] - 4, b[2] + 80], pr = [o3[0] + 8 * fs, o3[1] - 4, o3[2] + 80], pg = inGlove(160);
    const pen = t < T.book + 0.6 ? withBook : hBlendA(hBlendA(pr, pg, hand(T.e4 + 0.25, T.e4 + 0.55)), pr, hand(T.raise - 0.1, T.raise + 0.3));
    P.pen = t >= T.III && on && sl.quayOn ? [...pen, fs] : null;
  }
  { // the hatchet hangs on the ladder; up, the stroke, back on its rung. The broom leans by the ladder; he sweeps where the hand lay
    const hr = [RS.hatchet[0] + xd, RS.hatchet[1], 10], hg = inGlove(180), h1 = blend(hr, hg, hand(T.takeH + 0.05, T.takeH + 0.5)), h2 = blend(h1, hr, hand(T.d12 + 0.45, T.d12 + 0.9));
    P.hatchet = D_(t > T.sl1 && t < T.III ? [...h2, fs] : null);
    const br = [RS.broom[0] + xd, RS.broom[1], -8], bg = inGlove(0), b1 = blend(br, [bg[0], bg[1], -armDeg * 0.6 - 4 * turn], hand(T.d12 + 1.5, T.d12 + 2.0)), b2 = blend(b1, br, hand(T.d13 + 0.6, T.d13 + 1.1));
    P.broom = D_(t > T.sl1 && t < T.III ? [...b2, fs] : null);
  }
  // the lantern: in his right fist; lifted to the brow by his left hand in II, and let sink
  const lift = t >= T.II && t < T.III ? hand(T.lift + 0.55, T.lift + 0.8) - hand(T.sink + 1.65, T.sink + 1.9) : 0;
  const lanAt = [lerp(fist[0], glove[0], lift), lerp(fist[1], glove[1], lift)], lsw = still ? 0 : a * (t >= T.II && t < T.III ? 3.4 : 1.6) * Math.sin(t * 1.9) + (kv.walk ? 3 * Math.sin(t * 9) : 0);
  P.lantern = kOn ? [lanAt[0], lanAt[1] - 4, lsw - kp[2], fs] : null; R_.lanternL = 0;
  const lanC = hAdd(lanAt, hRot([0, 52 * fs], lsw)), below = clamp((CLIP - 30 - lanC[1]) / 90) * (t >= T.II && t < T.III ? clamp((lanC[1] - L.joistY - 20) / 160) : 1), lgK = kOn ? (0.8 + 0.08 * a * Math.sin(t * 8.3) * Math.sin(t * 5.1)) * below : 0;
  E.glows.gLantern = [lanC[0], lanC[1], lgK]; if (lgK > 0.02) E.lights.push([lanC[0], lanC[1], (t >= T.II && t < T.III ? 470 : 380) * lgK]);
  E.lantern = lanC; E.glove = glove; E.keeper = kp; E.kOn = kOn;
  // the old lamp: on its hook (I, and III until he takes it); lifted off in his glove, the flame goes out, let down by the post's foot, where it stays dark
  let lamp = lampRest, lit1 = 1, carried = 0;
  if (!qI) {
    const g = [glove[0], glove[1] + 4], ground = [lampSet[0], FEET + 2 - HM.lampD.h * lS];
    carried = hand(T.douse + 0.5, T.douse + 0.65) * (1 - hand(T.douse + 2.75, T.douse + 2.8));
    lamp = t < T.douse + 0.5 ? lampRest : t < T.douse + 2.75 ? blend(lampRest, g, carried) : blend(g, ground, hEase2(clamp((t - T.douse - 2.75) / 0.3)));
    if (t >= T.douse + 3.05) lamp = ground;
    lit1 = 1 - hand(T.douse + 1.15, T.douse + 1.85);
  }
  P.lamp1 = Q([lamp[0], lamp[1], qI ? -2.5 * dip : t > T.douse + 0.5 && t < T.douse + 3.05 ? (still ? 0 : 3 * Math.sin(t * 6)) : 0, lS]); R_.lamp1L = 0; E.lit1 = lit1;
  E.cords.lamp1line = sl.quayOn ? [qI || t < T.douse + 0.5 ? hook : [lamp[0], lamp[1] - lineLen], [lamp[0], lamp[1] + 2]] : null; // the lamp's bail: from the hook while it hangs, then it goes with the lamp
  const lampBot = [lamp[0], lamp[1] + HM.lampD.h * lS * 0.93];
  if (qI) E.cords.cord1 = sl.quayOn ? [lampBot, hole1] : null;
  else { const s0 = T.douse + 0.55, sw = t > s0 ? 22 * Math.exp(-(t - s0) * 1.4) * Math.sin((t - s0) * 5.2) : 0, top = [hook[0], hook[1] + lineLen + HM.lampD.h * lS * 0.93]; // the cut end, tied under where the lamp hung
    E.cords.cord1 = sl.quayOn ? [top, hAdd(top, hRot([0, 70 * ss], -sw))] : null; }
  const lg1 = sl.quayOn ? lit1 * (0.8 + 0.08 * a * Math.sin(t * 7) * Math.sin(t * 4.3)) : 0, lc1 = [lamp[0], lamp[1] + 52 * lS];
  E.glows.gLamp1 = [lc1[0], lc1[1], lg1]; if (lg1 > 0.02) E.lights.push([lc1[0], lc1[1], 300 * lS * lg1]);
  E.lamp1 = { at: lamp, lit: lit1, carried };
  // ---- the engine's heads (posed while the Dessous is on; hidden with it)
  hHeads(t, L, xd, lanC[0], P, R_, E);
  if (!sl.dessOn) { for (const id of ['nA0', 'nB0', 'nC0', 'nD0', 'nDrod', 'nDw', 'nAstick', 'nBp', 'nBw', 'nCw']) P[id] = null; for (const k of ['nCcord', 'nCwl', 'nBl', 'nBwl']) E.cords[k] = null; }
  // the fire-door's red glow: to an ember after the stop; the eyes; the rosin; the grey square of the trap
  const door = hPtOn('engine', engP, HM.engine.door), gd = sl.dessOn ? (t < T.STOP ? 0.86 + 0.08 * a * Math.sin(t * 6.1) * Math.sin(t * 3.7) : lerp(0.86, 0.38, smooth((t - T.STOP) / 3.0))) : 0; // to an ember
  E.glows.gDoor = [door[0], door[1], gd]; if (gd > 0.02) E.lights.push([door[0], door[1], 330 * L.es * gd]);
  for (const k of ['A', 'B', 'C', 'D']) { const e = E.eyes[k], v = sl.dessOn ? e[2] * (0.86 + 0.1 * a * Math.sin(t * 7 + k.charCodeAt(0))) : 0; E.glows['gEye' + k] = [e[0], e[1], v]; if (v > 0.03) E.lights.push([e[0], e[1], 120 * L.hs * v]); }
  // each neck is lit along its length by its own head's fire (a hole in the dark at every joint, and one at the socket where it leaves the engine), and goes dark as its head is stopped
  if (sl.dessOn) for (const k of ['A', 'B', 'C', 'D']) { const h = E.heads[k], v = E.eyes[k][2]; if (v < 0.03) continue; const j = h.joints, n = j.length > 3 ? 2 : 1, pts = [...j.filter((_q, i) => i % n === 0), h.tip]; pts.forEach((q, i) => E.lights.push([q[0], q[1], (i === 0 ? 105 : 80 * n) * L.hs * v])); } // (every second joint of a long chain: a hole costs a gradient in the mask, redrawn as the neck moves)
  E.glows.gSpark = [E.spark[0], E.spark[1], sl.dessOn ? E.spark[2] : 0];
  E.glows.gTrap = [L.ladder + xd, L.joistY + 30, sl.dessOn ? 0.75 : 0]; if (sl.dessOn) E.lights.push([L.ladder + xd, L.joistY + 30, 300 * ss]); // the grey of the trap above
  E.glows.gFill = [L.engine + xd - 60 * L.es, FEET - 220 * L.es, sl.dessOn ? 0.6 : 0]; // cool light falling through the planks: dark, never black
  { const pl = t >= T.II && t < T.III ? hand(T.lift + 0.9, T.lift + 1.9) - hand(T.sink + 0.2, T.sink + 1.0) : 0; E.glows.gPlate = [L.browX + xd, L.browY, sl.dessOn ? 0.75 * pl : 0]; E.plateLit = 0.18 + 0.82 * pl; /* the brass is dark until the lantern comes up to it */ if (sl.dessOn && pl > 0.02) E.lights.push([L.browX + xd, L.browY, 170 * L.es * L.plateS * pl]); }
  // the lever on the engine's flank and the stop-line: from its tip up over a pulley under the joists, down to where he stands; he hauls, the lever falls
  const lvBase = hPtOn('engine', engP, HM.engine.lever), haul = clamp((t - T.haul) / (T.STOP - T.haul)), fallL = t < T.STOP ? 0 : hBounce(clamp((t - T.STOP) / 0.7), 0.5, [0.12, 0.04]);
  const lvDeg = lerp(-30, 6, smooth(haul)) + 64 * fallL; P.lever = D_([lvBase[0], lvBase[1], lvDeg, L.es]);
  const lvTip = hAdd(lvBase, hRot([0, -0.8 * HM.lever.h * L.es], lvDeg)), spx = RS.grip[0] + xd, sp = [spx, L.joistY + 22]; P.stopPul = D_([sp[0], sp[1] - 34, 0, ss]);
  const free0 = [spx, RS.grip[1] + 40 * fs], rel = [RS.release[0] + xd, RS.release[1]];
  const end = t < T.reach ? free0 : t < T.reach + 0.7 ? blend(free0, glove, hand(T.reach, T.reach + 0.7)) : t < T.STOP + 0.6 ? glove : rel;
  E.cords.stopA = sl.dessOn ? [lvTip, [sp[0] + 8 * ss, sp[1]]] : null; E.cords.stopB = sl.dessOn ? [[sp[0] - 7 * ss, sp[1] + 4], end] : null; E.stopEnd = end;
  // ---- the hand: brass, on its post at the engine's foot, nodding on the beat; the cord from its fingers up through the hole to the lamp. The stroke parts the cord; it falls and lies.
  const cutAt = T.cut, fallH = t < cutAt ? 0 : hBounce(clamp((t - cutAt) / 1.25), 0.62, [0.1, 0.035]);
  const nod0 = -14 * hDip(cutAt), nodH = t < cutAt ? -14 * dip : nod0 * (1 - smooth((t - cutAt) / 0.25));
  const hS = L.handS, handPose = [L.hand + xd, FEET + 2, nodH + 84 * fallH, hS]; P.hand = D_(handPose);
  const fingers = hPtOn('hand', handPose, HM.hand.cord), jh = [L.hand + 6 * ss + xd, L.joistY + 30];
  { const f0 = hPtOn('hand', [L.hand + xd, FEET + 2, t < cutAt ? nodH : nod0, hS], HM.hand.cord), V = [jh[0] - f0[0], jh[1] - f0[1]], l0 = Math.hypot(...V), M0 = hAdd(f0, [(V[0] * 34 * ss) / l0, (V[1] * 34 * ss) / l0]);
    if (t < cutAt) { E.cords.handUp = [jh, M0]; E.cords.handLo = [M0, f0]; }
    else { const u = t - cutAt, len0 = Math.hypot(M0[0] - jh[0], M0[1] - jh[1]), len = lerp(len0, len0 * 0.4, smooth(u / 0.5)), ang0 = Math.atan2(M0[0] - jh[0], M0[1] - jh[1]) / hR, sw = ang0 + (8 - ang0) * (1 - Math.exp(-u * 1.4)) + 8 * Math.exp(-u * 1.1) * Math.sin(u * 4.4);
      E.cords.handUp = [jh, hAdd(jh, [Math.sin(sw * hR) * len, Math.cos(sw * hR) * len])]; E.cords.handLo = [hAdd(fingers, hRot([0, -34 * ss], handPose[2])), fingers]; }
  }
  if (!sl.dessOn) { E.cords.handUp = null; E.cords.handLo = null; }
  E.hand = { fingers, fallen: fallH, cut: t >= cutAt };
  { const pool = [L.hand + xd + 22 * hS, FEET - 46 * hS], v = sl.dessOn ? 0.85 + (still ? 0 : 0.04 * a * Math.sin(t * 5.3) * Math.sin(t * 3.1)) : 0; // its own small light, steady as a votive: on it standing, on it lying
    E.glows.gHand = [pool[0], pool[1], v]; if (v > 0.02) E.lights.push([pool[0], pool[1], 120 * hS]); }
  // ---- the dark: a little at dusk, deep under the stage, almost none at dawn; holes where a flame lights it
  E.dim = t < T.sl1 ? 0.32 : t < T.II ? lerp(0.32, 0.8, smooth((t - T.sl1 - 1.2) / 3.6)) : t < T.sl2 ? 0.8 : lerp(0.8, 0.1, smooth((t - T.sl2 - 0.5) / 4.8));
  E.act = act; E.slide = sl; E.life = hLife(t);
  return { P, R: R_, E };
}

// ---------------------------------------------------------------- the curtain call
/** The call: the Dessous lit by the house, the engine at its work (the stage's own clock for it, a stretch in which no head has begun to die), and the company before it, bowing: the Doubter and the Keeper at the left, before the ladder.
 *  The heads bow one after another, in the order they were stopped, then the Hand nods lowest (its own beat, put on the second bow); the dead stand again, as at every call. */
function hCallFrame(t, o) {
  const tH = Math.min(HT.haul - 0.4, 46.81 + (t - (HL.BOWS[1] + 1.8))), L = hLay(o.cut ?? 'mid'), { fs, ss } = L, bow = hCall.bow(t);
  const b2 = (d) => smooth((t - HL.BOWS[1] - d) / 0.6) - smooth((t - HL.BOWS[1] - d - 1.1) / 0.7);
  const f = hFrame(tH, { ...o, bow: { B: b2(0), A: b2(0.45), C: b2(0.9), D: b2(1.35) } }), { P, E } = f;
  for (const id of ['keeper', 'keeperArm', 'keeperHead', 'lantern', 'book', 'bookOpen', 'pen', 'hatchet', 'broom']) P[id] = null;
  E.cords.stopB = [[L.rest.grip[0] - 7 * ss, L.joistY + 26], [L.rest.grip[0], L.rest.grip[1] + 40 * fs]]; // the stop-line hangs free
  E.glows.gLantern = [0, 0, 0]; E.dim = 0.03; E.lights = [];
  const pw = HM.doubter.w * fs, xD = L.v0 + 0.5 * pw, xK = xD + 0.75 * pw, deg = 14 * bow; // the two stand at the left, before the ladder, facing the engine: the room there is the same in every cut
  const kp = [xK, FEET, deg, fs, -1], neck = hPtOn('keeper', kp, HM.keeper.neck), sh = hPtOn('keeper', kp, HM.keeper.shoulder), dp = [xD, FEET, deg, fs, -1], dn = hPtOn('doubter', dp, HM.doubter.neck);
  P.keeper = kp; P.keeperHead = [neck[0], neck[1], 1.4 * deg, fs, -1]; P.keeperArm = [sh[0], sh[1], deg - 6, fs, -1];
  P.doubter = dp; P.doubterH = [dn[0], dn[1], 1.4 * deg, fs, -1];
  return f;
}
/** Every board at second t of the whole play: the three tableaux, then the call; with the last curtain's draw and the house lights. */
export function hPlay(t, o = {}) {
  const f = t < HL.CALL ? hFrame(t, o) : hCallFrame(t, o);
  f.E.curtain = t < HL.LAST ? 0 : hCall.curtain(t); f.E.house = hCall.house(t); return f;
}

// ---------------------------------------------------------------- the boards, placed for a cut
const HGLOW = { gLantern: [520, '255,184,96', 0.8], gLamp1: [330, '255,190,110', 0.8], gLamp2: [330, '255,190,110', 0.8], gDoor: [380, '230,70,30', 0.85], gEyeA: [120, '255,150,60', 0.95], gEyeB: [120, '255,150,60', 0.95], gEyeC: [120, '255,150,60', 0.95], gEyeD: [120, '255,150,60', 0.95], gSpark: [80, '255,214,120', 1], gTrap: [420, '170,185,215', 0.45], gHull: [300, '230,70,30', 0.8], gHullOld: [520, '200,190,175', 0.3], gHullLt: [700, '255,214,170', 0.35], gFill: [1100, '110,130,175', 0.22], gPlate: [340, '255,200,120', 0.7], gHand: [230, '255,196,120', 0.5] };
export const HGLOWS = Object.keys(HGLOW);
export const HCHILD = ['nA1', 'nAh', 'nB1', 'nB2', 'nB3', 'nBh', 'nC1', 'nC2', 'nC3', 'nC4', 'nC5', 'nCh', 'nCj', 'nDh', 'nDj', 'lamp1L', 'lamp2L', 'lanternL'];
/** Every board of the set for a cut: { id, art, at, w, z, pin?, parent?, clip?, cord?, ... } (theatre.js stands them). */
export function hBoards(cut) {
  const L = hLay(cut), { fs, ss, es } = L, A = (r) => HNAME[r], J = (id, role, o = {}) => ({ id, art: role ? A(role) : null, at: [0, 0], w: (HM[role]?.w ?? 10), z: 20, pin: HM[role]?.pin ?? [0.5, 0.5], ...o });
  const cordB = (id, z, th = 5, o = {}) => ({ id, art: null, at: [0, 0], w: 10, h: th, z, cord: 1, pin: [0, 0.5], layers: ['rope 0 0/auto 100% repeat-x'], ...o });
  const css = (id, z, w, h, style, o = {}) => ({ id, art: null, at: [0, 0], w, h, z, pin: [0.5, 0.5], css: style, ...o });
  const kid = (id, role, parent, attach, z, o = {}) => ({ id, art: A(role), at: attach, w: HM[role].w, z, parent, pin: HM[role].pin ?? [0.5, 0.5], ...o });
  const segPin = (role) => HM[role].hinge[1], segTop = (role) => HM[role].hinge[0];
  const chain = (k, roles, head, jaw, z) => {
    const ps = [J(`${k}0`, roles[0], { z, pin: segPin(roles[0]), dk: 0.12 })];
    for (let i = 1; i < roles.length; i++) ps.push(kid(`${k}${i}`, roles[i], `${k}${i - 1}`, segTop(roles[i - 1]), 2, { pin: segPin(roles[i]) }));
    ps.push(kid(`${k}h`, head, `${k}${roles.length - 1}`, segTop(roles.at(-1)), 3, { pin: HM[head].neck }));
    if (jaw) ps.push(kid(`${k}j`, jaw, `${k}h`, HM[head].jaw, -1));
    return ps;
  };
  const floorW = L.vw + 2 * L.SW + 600, deckW = L.vw + 600, view = L.view, B = DIMB({ view }); // the sliding joists and their dark band run the slide's length past the frame; the floor and the nosing need only the frame's
  const ps = [
    // the Dessous' back: the house's loft wall, flown as one cloth, its dark tile running on either side
    { id: 'cloth', art: null, at: [512, 768], w: 1864 + 2 * 1400, h: 1536, z: 1, pin: [0.5, 0.5], dk: 0.35, layers: [`${A('cloth')} 50% 0/${((1864 / (1864 + 2800)) * 100).toFixed(3)}% 100% no-repeat`, `${A('tile')} 0 0/auto 100% repeat-x`] },
    // the quay: its painted plate (and the dawn copy over it), edges feathered into the house's sea and sky
    J('quay', 'quay', { at: [512, 768], z: 3, mask: 'linear-gradient(90deg,transparent,#000 14%,#000 86%,transparent)' }),
    J('quayDawn', 'quayDawn', { at: [512, 768], z: 4, mask: 'linear-gradient(90deg,transparent,#000 14%,#000 86%,transparent)', css: 'opacity:0;filter:brightness(1.65) saturate(.45) contrast(.8)' }),
    { id: 'floor', art: null, at: [512, FEET], w: deckW, h: HM.floor.h, z: 4, pin: [0.5, HM.floor.pin[1]], dk: 0.22, layers: [`${A('floor')} 0 0/auto 100% repeat-x`] },
    { id: 'nosing', art: null, at: [512, FEET - 76], w: deckW, h: HM.nosing.h, z: 5, pin: [0.5, 0], dk: 0.2, layers: [`${A('nosing')} 0 0/auto 100% repeat-x`] },
    J('stairBack', 'stairBack', { z: 6 }), J('hullOld', 'hullOld', { z: 9, dk: 0.05 }),
    J('doubter', 'doubter', { z: 15, dk: 0.42, clip: true }), J('doubterH', 'doubterH', { z: 16, dk: 0.42, clip: true }), J('dbook', 'book', { z: 17, dk: 0.4, clip: true }), J('barrel', 'barrel', { z: 12, dk: 0.35, clip: true }), // (with the players, in front of the hull on the stocks behind them)
    J('post', 'post', { z: 12, dk: 0.2 }), cordB('lamp1line', 12, 4), J('lamp1', 'lampD', { z: 13 }), kid('lamp1L', 'lampL', 'lamp1', [0.511, 0], 1, { pin: [0.511, 0] }), J('tag1', 'tagOld', { z: 14 }), cordB('cord1', 12, 4),
    J('post2', 'post', { z: 5, dk: 0.1, clip: true }), cordB('lamp2line', 5, 4, { clip: true }), J('lamp2', 'lampD', { z: 6, clip: true }), kid('lamp2L', 'lampL', 'lamp2', [0.511, 0], 1, { pin: [0.511, 0] }), J('tag2', 'tagNew', { z: 7, clip: true }), cordB('cord2', 5, 4, { clip: true }),
    J('hullNew', 'hullNew', { z: 4, clip: true, dk: 0.15 }), cordB('hullLine', 4, 6, { clip: true }), J('hullPul', 'pulley', { z: 4, clip: true }),
    // the Dessous: under the quay's planks, a ladder from the trap, timbers, a windlass, the engine, the heads, the hand, the stop-line
    { id: 'joists', art: null, at: [512, 692], w: floorW, h: HM.joists.h, z: 22, pin: [0.5, 0], dk: 0.3, layers: [`${A('joists')} calc(var(--k)*${(((L.ladder - (512 - floorW / 2) - HM.joists.w / 2) % HM.joists.w) + HM.joists.w) % HM.joists.w}) 0/auto 100% repeat-x`] },
    { id: 'darkBand', art: null, at: [512, 692], w: floorW, h: 520, z: 21, pin: [0.5, 1], css: 'background:linear-gradient(#050505,#0d0a08 80%,#17110c)' },
    J('trapLt', 'trap', { z: 23, css: 'mix-blend-mode:screen;opacity:.75' }), J('jhole', 'cordhole', { z: 23 }),
    J('timberL', 'timber', { z: 7, dk: 0.3 }), J('timberR', 'timber', { z: 7, dk: 0.3 }), J('windlass', 'windlass', { z: 8, dk: 0.3 }),
    { id: 'ladder', art: null, at: [0, FEET], w: 64 * ss, h: FEET - L.joistY + 70, z: 8, pin: [0.5, 1], dk: 0.2, css: `background:linear-gradient(90deg,transparent 0 6%,#5b4128 6% 9%,#8a6640 9% 14%,#3d2a18 14% 17%,transparent 17% 83%,#3d2a18 83% 86%,#8a6640 86% 91%,#5b4128 91% 94%,transparent 94%),repeating-linear-gradient(transparent 0 calc(var(--k)*${(38 * ss).toFixed(1)}),#7a5a36 calc(var(--k)*${(38 * ss).toFixed(1)}) calc(var(--k)*${(44 * ss).toFixed(1)}),#3a2716 calc(var(--k)*${(44 * ss).toFixed(1)}) calc(var(--k)*${(47 * ss).toFixed(1)}))` },
    J('nBp', 'pulley', { z: 9 }), cordB('nBl', 9, 5), cordB('nBwl', 9, 5), J('nBw', 'cwt', { z: 9 }),
    J('nAstick', null, { w: 9, h: 120, z: 12, pin: [0.5, 0.04], css: 'background:linear-gradient(90deg,#3a2a18,#7a5a34,#3a2a18);border-radius:3px' }),
    ...chain('nC', ['segS', 'segS', 'segS', 'segS', 'segS', 'segS'], 'headC', 'jawC', 13), ...chain('nB', ['segS', 'segS', 'segS', 'segS'], 'headB', null, 14), ...chain('nA', ['segL', 'segL'], 'headA', null, 15), ...chain('nD', ['segL'], 'headD', 'jawD', 16),
    J('engine', 'engine', { z: 11, dk: 0.1 }), J('engineF', 'engine', { z: 17, dk: 0.1, css: `clip-path:${frontOf(MOUTHS)}` }), J('brass', 'brass', { z: 18 }),
    cordB('nCcord', 18, 3), cordB('nCwl', 18, 3), J('nCw', 'weight', { z: 18 }),
    J('nDrod', null, { w: 8, h: 100, z: 18, pin: [0.5, 0.04], css: 'background:linear-gradient(90deg,#5a4520,#c9a24a,#5a4520);border-radius:3px' }), J('nDw', 'weight', { z: 19 }),
    J('lever', 'lever', { z: 19 }), J('stopPul', 'pulley', { z: 19 }), cordB('stopA', 19, 5), cordB('stopB', 20, 5),
    J('hand', 'hand', { z: 20, dk: 0 }), cordB('handUp', 19, 4), cordB('handLo', 20, 4),
    // the quay's stair-head (in front of the trap's opening; the Keeper goes down behind the rail)
    J('stairRail', 'stairRail', { z: 27 }), J('sign', 'sign', { z: 19 }), J('rook', 'rook', { z: 20 }), // (the sign is planted at the stair-head: the Keeper stands before it, and goes down behind the rail)
    J('hole1', 'cordhole', { z: 7 }), J('hole2', 'cordhole', { z: 7 }),
    // the Keeper (in the floor's clip: he goes down through the trap) and what he carries
    J('keeper', 'keeper', { z: 20, clip: true }), J('keeperArm', 'keeperArm', { z: 22, clip: true }), J('keeperHead', 'keeperHead', { z: 21, clip: true }),
    J('lantern', 'lampD', { z: 23, clip: true }), kid('lanternL', 'lampL', 'lantern', [0.511, 0], 1, { pin: [0.511, 0] }),
    J('book', 'book', { z: 22, clip: true }), J('bookOpen', 'bookOpen', { z: 22, clip: true }), J('pen', 'pen', { z: 23, clip: true }), J('hatchet', 'hatchet', { z: 23, clip: true }), J('broom', 'broom', { z: 23, clip: true }),
    // the dark, one board with a hole where each flame lights it; light added over it
    { id: 'hdim', art: null, at: [B.x0 + B.w / 2, B.y0 + B.h / 2], w: B.w, h: B.h, z: 45, pin: [0.5, 0.5], css: 'background:#080d18' },
    ...HGLOWS.map((id) => { const [d, rgb, al] = HGLOW[id]; return css(id, 47, d, d, `mix-blend-mode:screen;opacity:0;pointer-events:none;background:radial-gradient(closest-side,rgba(${rgb},${al}),rgba(${rgb},${al * 0.4}) 45%,rgba(${rgb},0))`); }),
  ];
  void fs; void ss; void es;
  return ps;
}

/** The scene the theatre mounts. `S` is the player: { t, playing, cut, card } owned by the page. */
export default function hydra(S) {
  const pieces = hBoards(S.cut ?? 'mid');
  let last = -1, lastMask = '', lastN = -1, house = -1;
  const cords = pieces.filter((p) => p.cord).map((p) => p.id), child = new Set(HCHILD), gl = {}, op = {};
  const cord = (T, id, a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), h = T.pc[id].p.h ?? 5; T.rect(id, a[0], a[1] - h / 2, L, h); T.put(id, [0, 0, (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI]); };
  const setOp = (T, id, v) => { const s = v.toFixed(3); if (op[id] !== s) { op[id] = s; T.pc[id].el.style.opacity = s; } };
  return {
    id: 'hydra', fit: 2.1, hf: 1, sh: 0.62, starsClear: [0.2, 0], starsTo: 0, pieces, clip: { y: CLIP, z: 24 },
    rates: {}, drive: () => ({}),
    busy: () => S.playing, // while the clock runs the stage asks for frames; held or finished, it rests
    start(T) { T.stars.style.display = 'none'; if (T.lc) Object.assign(T.lc.el.style, { overflow: 'visible', clipPath: 'inset(-100% -300% 0 -300%)' }); /* the floor's clip cuts only below the boards: in the wide cut the quay runs past the plate's sides */ for (const id of HGLOWS) T.pc[id].el.querySelector('i').style.cssText = 'display:block;width:100%;height:100%'; for (const id of ['nAstick', 'nDrod', 'hdim', 'darkBand', 'ladder']) { const i = T.pc[id]?.el.querySelector('i'); if (i) i.style.cssText = 'display:block;width:100%;height:100%'; } this.render(T, true); },
    recut(T, cut) { // the theatre refits each board; the tiled and drawn ones (the joists' trap, the ladder's rungs) are cut for the new size here
      S.cut = cut; const ps = hBoards(cut); T.recut(ps); T.plate(HPLATE);
      for (const p of ps) { const e = T.pc[p.id]?.el; if (!e) continue; if (p.layers) e.style.background = p.layers.map((l) => { const [n, ...r] = l.split(' '); return `url(${T.art[n].src}) ${r.join(' ')}`; }).join(','); if (p.css && !p.art) e.style.cssText += ';' + p.css; }
      lastMask = ''; last = -1; lastN = -1; for (const k in op) delete op[k]; },
    tick(T, dt) { if (S.playing && !T.still) S.t = Math.min(HEND, S.t + dt); if (S.playing && S.t >= HEND) S.playing = false; this.render(T, false); },
    render(T, force) {
      if (!force && S.t === last) return; last = S.t;
      const cut = S.cut ?? 'mid', { P, R: Rr, E } = hPlay(S.t, { still: T.still, life: T.life, cut });
      for (const [id, v] of Object.entries(P)) { if (!T.pc[id]) continue; if (!v) T.put(id, null); else T.putAt(id, v[0], v[1], v[2], v[3] || 0, v[4], v[5]); }
      for (const [id, d] of Object.entries(Rr)) if (T.pc[id] && child.has(id)) T.put(id, [0, 0, d]);
      for (const id of cords) { const v = E.cords[id]; if (v) cord(T, id, v[0], v[1]); else if (T.pc[id].pose) T.put(id, null); }
      for (const id of HGLOWS) { const v = E.glows[id]; if (v && v[2] > 0.004) { T.putAt(id, v[0], v[1], 0); setOp(T, id, v[2]); } else setOp(T, id, 0); }
      { const b = (Math.round((E.plateLit ?? 1) * 20) / 20).toFixed(2); if (op.brassLit !== b) { op.brassLit = b; T.pc.brass.el.style.setProperty('--lit', b); } } setOp(T, 'lamp1L', E.lit1 ?? 1); setOp(T, 'quayDawn', clamp(E.dawn ?? 0)); setOp(T, 'lanternL', 1); setOp(T, 'lamp2L', 1);
      if (Math.abs(E.n - lastN) > 0.0005) { lastN = E.n; T.setNight(E.n); }
      const B = DIMB({ view: CUTS[cut].view }), dm = T.pc.hdim.el.style; setOp(T, 'hdim', E.dim);
      const m = holes(E.lights.map(([x, y, r]) => [[Math.round(x), Math.round(y)], Math.round(r)]), B) + '|' + cut; if (m !== lastMask) { lastMask = m; const mk = m.slice(0, m.lastIndexOf('|')); dm.cssText += `;-webkit-mask-image:${mk};mask-image:${mk};-webkit-mask-composite:source-in;mask-composite:intersect`; }
      T.curtain(E.curtain); if (E.house !== house) { house = E.house; T.box.style.setProperty('--house', house.toFixed(3)); }
      void gl; S.card?.(hCardAt(S.t), T);
    },
  };
}
/** The plate the theatre stands behind the set: none of its own (the quay and the cloth are boards that slide); the house's sky and sea show beside the quay. */
export const HPLATE = 'plate-night';
hUseArt({ ...engineArt, ...manifest }); // (the pictures' own anchors drive the stage: the boards of this folder, and the engine's pulley)
