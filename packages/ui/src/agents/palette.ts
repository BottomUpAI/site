// One agent's drawing colours as CSS custom properties, scoped to `[data-agent="<handle>"]`.
// A page inlines only the block of the agent it shows (about 1.5 KB), not the whole table.
// The colours are the approved ship palette (design/agent-panels/ship/palette*.json in
// the small-council repo). They are never green and never the site's ok or bad tokens
// (tests/agents/palette.test.ts), because green is his alone.
import palette from "./palette.json";

export type Scheme = "light" | "dark";
export type AgentPalette = Record<Scheme, Record<string, string>>;
type Table = { site: Record<Scheme, Record<string, string>>; agents: Record<string, AgentPalette> };

export const PALETTE = palette as Table;
export const HANDLES = Object.keys(PALETTE.agents);

const block = (selector: string, vars: Record<string, string>) =>
  `${selector}{${Object.entries(vars)
    .map(([k, v]) => `--${k}:${v}`)
    .join(";")}}`;

/** The CSS for one agent's palette in both colour schemes. Unknown handles give "". */
export function agentPaletteCss(handle: string): string {
  if (!Object.hasOwn(PALETTE.agents, handle)) return "";
  const p = PALETTE.agents[handle]!;
  const sel = `[data-agent="${handle}"]`;
  return `${block(sel, p.light)}@media (prefers-color-scheme:dark){${block(sel, p.dark)}}`;
}
