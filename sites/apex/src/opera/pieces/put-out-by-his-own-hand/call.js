// The curtain call, after the Tag: the house lights come up, the curtain opens on the company in a line, they bow twice toward the middle, and it closes on FINIS.
// Rigid boards: a bow is the whole board tipped on its feet, as a toy theatre's players bow. A pure function of the play's clock, like the acts.
import { smooth } from '../../engine/theatre.js';
import { FEET, SHOULDER, T2, cutOf } from './stage.js';

/** Seconds on the play's clock: the last curtain shuts [LAST, LAST_BY], the stage is changed behind it, it opens on the company, they bow, it shuts for good. */
const at = (u) => T2 + u;
export const LAST = at(117.0), LAST_BY = at(119.6), CALL = at(120.6), OPEN = at(121.4), OPEN_BY = at(123.6), BOWS = [at(124.6), at(127.2)], DOWN = at(130.0), DOWN_BY = at(132.6), OVER = at(136.0);
export const CARDS_END = [{ id: 'fin', in: at(132.8), out: OVER }];
export const STILLS_END = [at(125.4), at(134.6)];
export const CUES_END = [{ t: LAST_BY - 0.1, k: 'bump' }, { t: OPEN + 1.2, k: 'clap' }, { t: DOWN - 0.4, k: 'clap' }, { t: DOWN_BY - 0.1, k: 'bump' }];

/** How far the last curtain is drawn (0 open, 1 shut), and how far the house lights are up. */
export const endCurtain = (t) => (t < CALL ? smooth((t - LAST) / (LAST_BY - LAST)) : t < DOWN ? 1 - smooth((t - OPEN) / (OPEN_BY - OPEN)) : smooth((t - DOWN) / (DOWN_BY - DOWN)));
export const houseLights = (t) => smooth((t - LAST_BY + 0.6) / 1.6);

// each player's head or arm turns with the body: [board, where it is pinned on the body from the feet]
const COMPANY = [
  { id: 'doubter', on: [['doubterH', [-2.5, -250]]] },
  { id: 'sweeper', on: [] },
  { id: 'apprentice', on: [['apprenticeH', [-4, -211]]] },
  { id: 'househand', on: [['housear', SHOULDER]] },
  { id: 'warden', on: [] },
];
/** Every board of the call at second t. The players are drawn facing left, so those left of the middle are turned to face it; the Apprentice, in the middle, bows mostly with his head, or he would bow into the Sweeper. */
export function frameCall(t, o = {}) {
  const L = cutOf(o), [x0, x1] = L.view, s = Math.min(L.fs, (x1 - x0) / 560), gap = Math.min(170 * s, (x1 - x0 - 100 * s) / 5), mid = (x0 + x1) / 2, P = {};
  const bow = BOWS.reduce((m, b) => m + smooth((t - b) / 0.55) - smooth((t - b - 1.15) / 0.6), 0);
  COMPANY.forEach(({ id, on }, i) => {
    const x = mid + (i - 2) * gap, face = i < 2 ? -1 : 1, deg = (i < 2 ? 11 : i > 2 ? -11 : -4) * bow, r = (deg * Math.PI) / 180;
    P[id] = [x, FEET, deg, s, face];
    for (const [part, [px, py]] of on) { const fx = px * face * s, fy = py * s; P[part] = [x + fx * Math.cos(r) - fy * Math.sin(r), FEET + fx * Math.sin(r) + fy * Math.cos(r), part === 'apprenticeH' ? deg * 5 : part.endsWith('H') ? deg * 1.5 : deg, s, face]; }
  });
  return { P, E: { dim: 0.03, lights: [], glows: [['glowM', L.win, 620, 0.4]], smoke: 0 } };
}
