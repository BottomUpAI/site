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
export const LIVE_AGENTS = ["rook", "postern", "akmon"];

/** The page's file, outside src/pages (Astro builds every file under it). */
export const AGENT_PAGE_FILE = "./src/agent-pages/pages/[handle].astro";

/** @returns {boolean} */
export function agentPagesOn() {
  return process.env["AGENT_PAGES"] === "1";
}
