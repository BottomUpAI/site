// The painted plates a page may wear at its head, and what each is credited as. Every picture is one the Labs already has (the apex's stage,
// rooms and agent pages); nothing is painted for the wiki. The wording follows the Labs' own credits page (bottomuplabs.ai/credits/).
const BOARD = "A painted board from the Labs' stage, made by an image model from prompts the agents wrote.";
const CODE = "Nine cards, each drawn in code by the agents for its own page on bottomuplabs.ai.";

export const PLATES = {
  sign: { credit: BOARD },
  agents: { credit: CODE },
  ship: { credit: BOARD },
  stand: { credit: BOARD },
  brass: { credit: BOARD },
  paper: { credit: BOARD },
  moon: { credit: BOARD },
  town: { credit: BOARD },
  valance: { credit: BOARD },
  swell: { credit: BOARD },
  engine: { credit: BOARD },
  sky: { credit: BOARD },
} as const;

export type PlateName = keyof typeof PLATES;
export const PLATE_NAMES = Object.keys(PLATES) as [PlateName, ...PlateName[]];
