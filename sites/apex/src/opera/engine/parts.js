// Parts that any scene may stand: the hand that holds a lantern, a rail with a board that rides it, a taut cord (a wire, a hoist line).
// A scene is built from these and from pieces of its own; none of them knows which scene it is in. Positions are plate pixels (see theatre.js).
import { approach, clamp, amb } from './theatre.js';

/** A hand out of an opening, holding a lantern on its finger. The engine does not ship the lanterns (no piece uses them): a piece that stands one brings `lantern-dark` and `lantern-lit` in its own art/. `ch.lamp` (0..1) lights the glass; `ch.arm` (0..1) is how far out the arm is. */
export class Hand {
  /** at: where the fingertip hangs when the arm is out; w: the arm's length on the plate; z: its depth; pull: how far the arm is drawn in at arm 0. */
  constructor({ at, w = 144, z = 28, pull = 26, dk = 0.3, mask = 'linear-gradient(90deg,transparent 4%,#000 34%)' }) {
    Object.assign(this, { at, w, z, pull, dk, mask }); this.swing = 0; this.swingV = 0; this.nod = 0; this.lastNod = 0;
  }
  pieces() {
    const { at, w, z, mask, dk } = this;
    return [
      { id: 'arm', art: 'arm', at, w, z, pin: [0.928, 0.385], dk, mask },
      { id: 'lamp', art: 'lantern-dark', at: [0.928, 0.385], w: 60, z: 2, parent: 'arm', pin: [0.511, 0] },
      { id: 'lit', art: 'lantern-lit', at: [0.511, 0], w: 60, z: 1, parent: 'lamp', pin: [0.511, 0] },
    ];
  }
  /** Still moving: the arm drawn in or out, nodding, or the lantern swinging. */
  busy() { return Math.abs(this.swing) > 0.3 || Math.abs(this.swingV) > 0.04 || this.nod !== this.lastNod; } // a swing too small to see is at rest
  /** A touch: the lantern swings. */
  poke() { this.swingV += 3.2 * (this.swingV > 0 ? -1 : 1); }
  /** nodTo: -1, 0 or 1 — the hand dips or lifts the lantern to answer something (a kick to the swing at each change of it). */
  tick(T, dt, nodTo = 0) {
    const still = T.still;
    if (Math.sign(nodTo) !== Math.sign(this.lastNod)) this.swingV += -0.5 * nodTo; this.lastNod = nodTo;
    this.nod = still ? 0 : approach(this.nod, nodTo, 3 * dt);
    const a = T.ch.arm ?? 0.5, k = 1 - a, armDeg = 0.6 * amb(T) * Math.sin(T.t * 0.7) + 5 * this.nod;
    T.put('arm', [-this.pull * k, 4 * k + 5 * this.nod, armDeg]);
    this.swingV += (-12 * this.swing - 1.2 * this.swingV) * dt; this.swing += this.swingV * dt * 57; if (still) { this.swing = 0; this.swingV = 0; }
    T.put('lamp', [0, 0, -armDeg + this.swing + 1.4 * amb(T) * Math.sin(T.t * 0.9)]);
    const lit = clamp(((T.ch.lamp ?? 0) - 0.02) / 0.6); if (T.litV !== (T.litV = Math.round(lit * 50))) T.pc.lit.el.style.opacity = String(T.litV / 50);
  }
}

/** A rail drawn as a piece: two end caps and a bar between (three small pictures), x0..x1 at height y (its centre line), `h` high. */
export const railPiece = (id, x0, x1, y, h, o = {}) => ({  id, at: [(x0 + x1) / 2, y], w: x1 - x0, h, z: o.z ?? 14, dk: o.dk ?? 0.1, layers: ['rail-l left/auto 100% no-repeat', 'rail-r right/auto 100% no-repeat', 'rail-m center/auto 100% repeat-x'], cls: 'rail',
});

/** A taut cord from `a` to `b`, drawn from a painted strip of rope `th` thick. Returns a piece; the scene sets its angle once with `cordDeg`. */
export const cordPiece = (id, a, b, th = 5, o = {}) => ({ id, at: a, w: Math.hypot(b[0] - a[0], b[1] - a[1]), h: th, z: o.z ?? 16, pin: [0, 0.5], dk: o.dk ?? 0.15, layers: ['rope 0 0/auto 100% repeat-x'], cls: 'cord' });
export const cordDeg = (a, b) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
