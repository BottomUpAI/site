// What the three tableaux stand on: the floor's height, and the set cut for a window (`view`: the part of the plate that fills the frame, [x0, x1, y0, y1]; `fs`: the players' scale).
// The sky and the sea beside the quay stand behind every cut, so every cut names the same plate.
import { cutFor } from '../../engine/craft.js';

export const FEET = 1195, CLIP = 1205;
export const CUTS = {
  narrow: { fs: 1.18, view: [284, 760, 640, 1345], plate: 'plate-night' },
  mid: { fs: 1.1, view: [176, 872, 640, 1345], plate: 'plate-night' },
  wide: { fs: 1.55, view: [-384, 1408, 640, 1345], plate: 'plate-night' },
};
export { cutFor };
