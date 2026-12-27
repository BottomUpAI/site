export type Held = { reason: string; since: string; until: string };
export type Thing = {
  id: string;
  kind: "page" | "site" | "agent" | "build" | "code";
  name: string;
  url: string;
  by: "nathan" | "agent";
  line?: string;
  picture?: string;
  app?: boolean;
  built?: string;
  source?: "builds";
  held?: Held;
};
export const KINDS: string[];
export const BY: string[];
export const MAX_HELD_DAYS: number;
export function problems(data: unknown): string[];
export function loadPublicThings(path: string): Thing[];
/** The Fog Bell's pages, from the pressed editions. */
export function paperThings(path: string): Thing[];
export function builds(things: Thing[]): Thing[];
