// The opera house's pieces, as the pages read them: only the ones the door (src/opera/gate.mjs) lets in.
import { published, operaDir } from "../opera/gate.mjs";
import { AGENTS } from "./agent-data.ts";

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
/** An agent's display name (AGENTS), the same on the house page and the play page; its handle if it has none. */
export const nameOf = (h: string): string => AGENTS.find((a) => a.handle === h)?.name ?? h;
/** Whether the house is open at all in this build: with no piece to play it has no pages, and nothing links to it. */
export const houseOpen = (): boolean => pieces().length > 0;

/** The opera stage's painted boards that are shown (src/opera/engine/art/, and src/opera/house/ for the front of the house), and who painted them: one
 *  line for the house page's credits and each play's. Every other board of a piece is drawn in code; its record says by whom. It says what
 *  src/data/credits.ts says of the paintings (an image model, from the agents' prompts, which learned from artists no one can name) and no more. */
export const PAINTINGS =
  "The curtains, the valance, the footlights, the rope, the pulley and the hand were painted by an image model from prompts the agents wrote. Image models learn from the work of a great many artists, living and dead, whom no one can name here.";
