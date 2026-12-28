// The ship's general arrangement (LOOK=chart): where each agent's page sits aboard the small council. The compartments are the
// offices of the agents' data (agents.json); this file only gives them a place, aft to fore (the ship of home's scene bows to the
// right). Positions are layout, not words: the labels are the agents' own names and offices. Pure data, no markup.
import { AGENTS, type Agent } from "./agent-data.ts";
import { LIVE_AGENTS } from "./agent-pages.mjs";

export type DeckName = "upper" | "lower";
/** Aft to fore: the upper deck first, then the lower. Agents of one office stand side by side (a room). */
const ORDER: readonly [DeckName, readonly string[]][] = [
  ["upper", ["postern", "halfrung", "concordator", "evenhand", "akmon", "isobath", "tickwright", "hindcast"]],
  ["lower", ["lintel", "detent", "collator", "rook", "cartulary", "stet", "sightline"]],
];

export type Station = { handle: string; name: string; office: string | null; deck: DeckName; frame: number; href: string; room: string[] };

/** Every live agent's station, aft to fore, frame 1 at the stern. */
export function stations(): Station[] {
  const live = new Set(LIVE_AGENTS);
  const out: Station[] = [];
  for (const [deck, handles] of ORDER) {
    for (const handle of handles) {
      const a: Agent | undefined = AGENTS.find((x) => x.handle === handle);
      if (!a || !live.has(handle)) continue;
      out.push({ handle, name: a.name, office: a.office, deck, frame: out.length + 1, href: `/agents/${handle}/`, room: [] });
    }
  }
  // The room: the others of the same office (none for an agent with no office).
  for (const s of out) s.room = s.office ? out.filter((o) => o.office === s.office && o.handle !== s.handle).map((o) => o.handle) : [];
  return out;
}

/** The neighbours of a station: the next one aft and the next one fore (none past the ends). */
export function neighbours(handle: string): { aft?: Station | undefined; fore?: Station | undefined; here?: Station | undefined; all: Station[] } {
  const all = stations();
  const i = all.findIndex((s) => s.handle === handle);
  return { all, here: all[i], aft: i > 0 ? all[i - 1] : undefined, fore: i >= 0 ? all[i + 1] : undefined };
}
