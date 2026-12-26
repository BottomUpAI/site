// How a play ends, for any piece: the last curtain shuts, the house lights come up, the curtain opens on the company, they bow, and it shuts for good on a card.
// A piece gives the seconds (its own clock) and poses its company; this gives the curtain, the lights, the bow's curve and the noises that go with them.
import { smooth } from './theatre.js';

/** T: { LAST, LAST_BY } the last curtain shuts; { CALL } the stage is changed behind it; { OPEN, OPEN_BY } it opens on the company; { BOWS: [s, ...] }; { DOWN, DOWN_BY } it shuts for good. */
export const callOf = (T) => ({
  /** How far the last curtain is drawn (0 open, 1 shut). */
  curtain: (t) => (t < T.CALL ? smooth((t - T.LAST) / (T.LAST_BY - T.LAST)) : t < T.DOWN ? 1 - smooth((t - T.OPEN) / (T.OPEN_BY - T.OPEN)) : smooth((t - T.DOWN) / (T.DOWN_BY - T.DOWN))),
  /** How far the house lights are up. */
  house: (t) => smooth((t - T.LAST_BY + 0.6) / 1.6),
  /** The bow: 0 upright, 1 at the bottom of a bow, once for each second in BOWS. */
  bow: (t) => T.BOWS.reduce((m, b) => m + smooth((t - b) / 0.55) - smooth((t - b - 1.15) / 0.6), 0),
  /** The noises: a bump as the curtain meets, a house clapping as it opens and as it comes down, a bump as it meets. */
  cues: [{ t: T.LAST_BY - 0.1, k: 'bump' }, { t: T.OPEN + 1.2, k: 'clap' }, { t: T.DOWN - 0.4, k: 'clap' }, { t: T.DOWN_BY - 0.1, k: 'bump' }],
});
