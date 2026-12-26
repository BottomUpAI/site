// What the generic player (src/opera/player/) asks of a piece: this file's default export. The words are not here (script.json holds them, keyed by the ids below);
// the pictures are not either (art/, listed to the player by the build). Everything else the play does is a pure function of its clock, in snuffer.js.
import snuffer, { CARDS, STILLS, CUES, END, backTo, CUTS, cutFor } from './snuffer.js';
import manifest from './art/manifest.json';
import playCss from './play.css?url';

export default {
  /** The scene factory: given the player's state { t, playing, cut, card }, the scene the theatre mounts. */
  scene: snuffer,
  /** The play's length in seconds on its clock. */
  end: END,
  /** The set cut for a window's shape: { view: [x0, x1, y0, y1], plate } by cut name, and which cut a window (width over height) gets. */
  cuts: CUTS, cutFor,
  /** The lines let down on cards: { id, in, out } on the clock, id as in script.json. */
  cards: CARDS,
  /** Reduced motion: each beat as a still, by second. */
  stills: STILLS,
  /** Stage noises by second: { t, k }. */
  cues: CUES,
  /** Where "Back" goes: the second to go to for the line before (held: with its card already down). */
  backTo,
  /** The pictures' sizes and pins by name, and the names the theatre asks for that are other pictures (one backstage plate at both hours, the dark tile beyond it). */
  manifest,
  /** The piece's own stylesheets (urls; loaded with the stage). */
  css: [playCss],
  /** Words the card sets in red (a prop word the farce is about). */
  marks: ['PEEP'],
  aliases: { 'plate-night': 'plate', 'plate-noon': 'plate', 'pano-night': 'tile', 'pano-noon': 'tile' },
};
