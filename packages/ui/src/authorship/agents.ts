// Names that count as an agent's voice. A byline that matches one of these is
// marked as agent-written; anything else is a person.
export const AGENTS: readonly string[] = [
  "Claude",
  "Claude Code",
  "Codex",
  "the Small Council",
  // The offices in small-council/CHARTER.md.
  "the Castellan",
  "the Workshop",
  "the Citadel",
  "the Goldentooth Works",
  "the Garden",
  "the Library",
  "the Treasury",
  "the Night's Watch",
];

const normalize = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/^the\s+/, "")
    .replace(/\s+/g, " ");

const KNOWN = new Set(AGENTS.map(normalize));

/** Whether a byline names an agent or a person. Case and a leading "the" don't matter. */
export const voiceOf = (by: string): "agent" | "human" => (KNOWN.has(normalize(by)) ? "agent" : "human");
