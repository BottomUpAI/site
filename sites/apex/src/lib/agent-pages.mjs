// Whether this build has the agents' pages (/agents/<handle>/), and which.
//
// Off unless AGENT_PAGES is exactly "1" (as COUNCIL_PAGE, council-page.mjs):
// unset, empty and every other value is off. `build`, `build:fixtures` and
// `build:production` set it; `dev` does not. A build with it off has no
// /agents/ route at all.
//
// Only the agents listed in LIVE_AGENTS have a page: the others have none yet
// (a 404), whatever agents.json says of them. Piece 5 turns on Rook; each later
// piece adds its agent to this one list. Plain JavaScript so astro.config.mjs
// can import it too.

/** The handles that have a page. The one place to add an agent. */
export const LIVE_AGENTS = ["rook", "postern", "akmon", "lintel", "isobath", "detent", "collator", "halfrung", "concordator", "tickwright", "evenhand", "hindcast", "cartulary", "stet", "sightline"];

/** The nine agents whose page is NinePage (the hero object kind), in the order they are added. Each has its own entry file in NINE_PAGE_DIR (its own palette and hero css, so no page downloads another's) and a route of its own, so it needs LIVE_AGENTS too. */
export const NINE_AGENTS = ["lintel", "isobath", "detent", "collator", "halfrung", "concordator", "tickwright", "evenhand", "hindcast", "cartulary", "stet", "sightline"];
export const NINE_PAGE_DIR = "./src/agent-pages/nine";
/** the live ones of the nine */
export const liveNine = () => NINE_AGENTS.filter((h) => LIVE_AGENTS.includes(h));

/** The page's file, outside src/pages (Astro builds every file under it). */
export const AGENT_PAGE_FILE = "./src/agent-pages/pages/[handle].astro";

/** @returns {boolean} */
export function agentPagesOn() {
  return process.env["AGENT_PAGES"] === "1";
}
