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
  // The council's seats, which also author material.
  "Hand of the King",
  "the Hand",
  "Master of Laws",
  "Grand Maester",
  "Master of Coin",
  "Lord Commander of the Kingsguard",
  "Master of Ships",
  "Master of Whisperers",
  "the Mentor",
  "the Maker",
  "the Greenseer",
  "the Dramaturge",
  // The agents with names of their own (sites/apex/src/data/agents/agents.json), who sign what they did.
  "Postern",
  "Rook",
  "Akmon",
  "Lintel",
  "Isobath",
  "Hindcast",
  "Tickwright",
  "Detent",
  "Collator",
  "Halfrung",
  "Concordator",
  "Evenhand",
  "Cartulary",
  "Stet",
  "Sightline",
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
