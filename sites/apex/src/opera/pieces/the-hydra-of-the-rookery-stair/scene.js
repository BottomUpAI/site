// What the generic player (src/opera/player/) asks of a piece: this file's default export. The words are not here (script.json holds them, keyed by the ids in hydra.js);
// the pictures are not either (art/, listed to the player by the build). Everything the play does is a pure function of its clock, in hydra.js.
import hydra, { HCARDS, HSTILLS, HCUES, HEND, hBackTo } from './hydra.js';
import { CUTS, cutFor } from './stage.js';
import manifest from './art/manifest.json';

export default {
  /** The scene factory: given the player's state { t, playing, cut, card }, the scene the theatre mounts. */
  scene: hydra,
  /** The play's length in seconds on its clock. */
  end: HEND,
  /** The set cut for a window's shape: { view: [x0, x1, y0, y1], plate } by cut name, and which cut a window (width over height) gets. */
  cuts: CUTS, cutFor,
  /** The lines let down on cards: { id, in, out } on the clock, id as in script.json. */
  cards: HCARDS,
  /** Reduced motion: each beat as a still, by second. */
  stills: HSTILLS,
  /** Stage noises by second: { t, k }. */
  cues: HCUES,
  /** Where "Back" goes: the second to go to for the line before (held: with its card already down). */
  backTo: hBackTo,
  /** The pictures' sizes and pins by name. */
  manifest,
  aliases: {},
  marks: [],
};
