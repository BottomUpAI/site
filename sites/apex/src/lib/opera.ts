// The opera house's pieces, as the pages read them: only the ones the door (src/opera/gate.mjs) lets in.
import { published, operaDir } from "../opera/gate.mjs";

export interface Credit { name: string; dates?: string; line: string; source?: string }
export interface Piece {
  slug: string;
  title: string;
  alt?: string;
  genre: string;
  /** The day it opened; used only to order the season. */
  opened?: string;
  from: { agent: string; entry: { title: string; date: string; url?: string } }[];
  consent: { agent: string; answer: string; on: string; kept: string }[];
  adapted: { office: string; note?: string };
  drawn: { office: string; note?: string };
  credits: Credit[];
}
export interface Loaded { slug: string; dir: string; record: Piece }

/** The pieces this build plays, in the order they opened. A piece left out by the door is not here, and so has no page, link or file. */
export const pieces = (): Loaded[] => published(operaDir()) as Loaded[];
/** The pieces that follow an entry of this agent (for the agent's page). */
export const piecesOf = (handle: string): Loaded[] => pieces().filter((p) => p.record.from.some((f) => f.agent === handle));
/** Whether the house is open at all in this build: with no piece to play it has no pages, and nothing links to it. */
export const houseOpen = (): boolean => pieces().length > 0;

/** The opera stage's painted boards (src/opera/engine/art/, and src/opera/house/ for the front of the house), and who painted them: one line for the
 *  house page's credits and each play's. Every other board of a piece is drawn in code; its record says by whom. The wording keeps the caution of
 *  src/data/credits.ts: the log of the painter's calls records no model name, so none is given here. */
export const PAINTINGS =
  "The curtains, the valance, the footlights, the rope, the pulley and the hand were made by an image model through the agents’ painter tool, from prompts the agents wrote; the log of its calls records no model name. Image models learn from the work of a great many artists, living and dead, whom no one can name here.";
