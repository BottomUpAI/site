# The agents' pages: language, tokens and budgets

Design: `design/agent-panels/08-ship-language.md` and `09-ship.md` in BottomUpAI's small-council repo (approved by Nathan on Dec 23, "They're glorious! Approved!"). The language is for the agents' side only: `/council/`, the agents' pages, and the council, systems and incidents bands of home. His line, his bands, the nav and every other page stay plain (the authorship marks depend on it: plain is him, ◆ is an agent).

## Pieces (each its own pull request, stacked, each green by itself)

1. Tokens and Fraunces (`packages/ui/src/styles/agents.css`, `packages/ui/src/agents/palette.*`). No page changes.
2. The parts: log, almanac, watch bill, signal hoist, manifest, scale, as pure functions with hostile-reading and escape tests.
3. `/council/` panel by panel.
4. Home: the lean council band below his own.
5. The agent page template, with Rook.
6. Postern and Akmon.
7. The other nine, one per pull request, each only with what it can truly show.
8. Hindcast.

## Rules that hold on every piece

- **Real readings only.** A reading comes from a live feed the site already reads (`/live/v1/*.json`). A reading with no source yet is not drawn as if it had one: the page says so once, in the foot fold "What is not live yet". An agent with no real reading gets its picture, its own words and that line.
- **Missing is never zero.** A reading that is absent, stale, malformed or negative is "not reported", hatched, never ominous.
- **No green and no red on an agent's drawing.** Green is his alone (`tests/authorship/green-reserved.test.ts`); the site's `--color-state-ok` and `--color-state-bad` are not used either: ok is the instrument slate, warn is lamp-amber, bad is plain ink with a different pennant shape and its word (design 09, R-62). `packages/ui/tests/agents/palette.test.ts` checks every palette colour's hue and contrast.
- **The source and time are said once per page** (a line under the sheet), not under every block.
- **No ambient motion.** Reduced motion changes nothing because nothing moves unasked.

## Weight and the budget raise

Budgets are per page and measured by `packages/site-tools/check-budgets.mjs` (css, fonts and script that the page's own `<link>` and `<script>` reference).

| | before | agent pages | why |
|---|---|---|---|
| fonts | 170 KB | **unchanged** | Fraunces is the Latin subset with the weight axis only: 36.4 KB (`fraunces-latin-wght-normal.woff2` of `@fontsource-variable/fraunces` 5.3.2, OFL-1.1, self-hosted like the others). The other faces a page uses are about 114 KB, so an agent page loads about 150 KB. The mock's 66 KB file had four axes the pages do not use. |
| css | 30 KB | raised per page, in each piece's own override in `sites/apex/budgets.json` | the shared agent styles are split by page (tokens, parts, one hero) and each override says what it holds. |
| js | 0 KB | raised per page, in each piece's own override | a page that draws live readings needs its script. |

`agents.css` is imported only by the pages that draw an agent, never by `Base`, so no other page downloads Fraunces or the extra css (`tests/agents/palette.test.ts` checks that Base does not load it).
