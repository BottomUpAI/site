# The agents' pages: language, tokens and budgets

Design: `design/agent-panels/08-ship-language.md` and `09-ship.md` in BottomUpAI's small-council repo (approved on Dec 23, per the council's decisions log). The language is for the agents' side only: `/council/`, the agents' pages, and the council, systems and incidents bands of home. His line, his bands, the nav and every other page stay plain (the authorship marks depend on it: plain is him, ◆ is an agent).

## Pieces (each its own pull request, stacked, each green by itself)

1. Tokens and Fraunces (`packages/ui/src/styles/agents.css`, `packages/ui/src/agents/palette.*`). No page changes.
2. The parts: log, almanac, watch bill, signal hoist, manifest, scale, as pure functions with hostile-reading and escape tests.
3. `/council/` panel by panel (done: branch `agent-council`; see "The council parts" below and `docs/live-insight/council-page.md`).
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
| fonts | 170 KB | unchanged for the sheets; **`/council/` is raised to 200 KB** (measured 197.2 KB) | Fraunces is the Latin subset with the weight axis only: 36.4 KB (`fraunces-latin-wght-normal.woff2` of `@fontsource-variable/fraunces` 5.3.2, OFL-1.1, self-hosted like the others). The other faces a page uses are about 114 KB, so an agent page loads about 150 KB. The mock's 66 KB file had four axes the pages do not use. |
| css | 30 KB | raised per page, in each piece's own override in `sites/apex/budgets.json` | the shared agent styles are split by page (tokens, parts, one hero) and each override says what it holds. |
| js | 0 KB | raised per page, in each piece's own override | a page that draws live readings needs its script. |

`agents.css` is imported only by the pages that draw an agent, never by `Base`, so no other page downloads Fraunces or the extra css (`tests/agents/palette.test.ts` checks that Base does not load it).

## The drawing kit and the parts (piece 2)

Code: `packages/ui/src/agents/draw.ts` (the instruments), `parts.ts` (the six parts and `asOf`), `text.ts` (escaping, Eastern time). Styles: `styles/agents-instruments.css` and `styles/agents-parts.css`. Tests: `packages/ui/tests/agents/{draw,parts,escape,colours}.test.ts` with fixtures in `fixtures.ts` (fixtures only, labelled, never imported by a page). No page uses any of this yet.

Rules every function keeps:

- **Pure.** A function takes a reading and options and returns a string. It never reads the clock: a page passes `now` (milliseconds) as an option, and `Date.now()` is only the default when it does not.
- **Hostile input.** Anything can arrive: `null`, strings where numbers go, negative, fractional or huge numbers, out-of-order days, objects whose `toString` throws, getters that throw, `__proto__` keys, arrays of thousands. The input is copied to a plain object first (a getter that throws is a missing field); a reading that cannot be drawn is drawn **not reported**. Every string goes through `esc()`; ids and class words are `[A-Za-z0-9-]` only.
- **Missing is never zero.** Missing is taken from the payload, not from the `state` flag alone: the flag `missing` can only make a reading more missing. A missing part is a hatched frame with the words "not reported" and no digit. A true `0` is printed as 0.
- **A day or hour with no reading is a hatched cell, never a bar.** Almanac: a hatched tile, and the key says "not reported". Watch bill: a short hatched cell on the floor. Tide: a short hatched cell on the floor of that day (not a full-height line), and the line under the chart says "hatched: N not reported".
- **A part carries no source-and-time stamp.** The page puts one line, once (below).
- **Colour.** No green, no red, not `--color-state-ok` or `--color-state-bad`. ok is the instrument slate (`--color-instrument`), warn is lamp-amber (`--color-state-warn`), bad is plain ink with a different pennant shape and its word. `tests/agents/colours.test.ts` scans both stylesheets and all generated markup.

### The draw kinds (`import * as D from "@bottomuplabs/ui/agents/draw"`)

`D.defs(agent)` returns the hidden block of gradients and patterns for one agent's scope; a page prints it once per agent it draws. `D.KINDS[kind](reading, options)` (also `D.dial`, `level`, `tide`, `strip`, `tally`, `lamp`, `log`) returns `{ body, col, lead?, readout? }` (for a hero, `body` is `{ object, read }`); `D.frame({...})` wraps one in its plate. Options: `agent` (a palette handle), `hero`, `unit`, `aria`, `word`, `id`, `window` (days of a tide), `scale`, `variant`, `spans` (a log of incidents), `now`. Readings: `{ state: "ok" | "stale" | "missing", at, source, ... }` plus `value`/`of` (dial), `value`/`hi`/`lo`/`scale` (level), `days: [{ date, v, partial? }]` (tide), `samples` (strip), `parts` or `open`/`held`/`finished` (tally), `word`/`s` (lamp), `rows` (log). `D.readingLine(reading, now)` is the old per-instrument line, kept for the heroes; pages use `asOf` instead.

### The parts (`import { PARTS, asOf } from "@bottomuplabs/ui/agents/parts"`)

Each part is `part(reading, options) -> "<section class=\"part p-...\" data-state=\"ok|stale|missing\">…</section>"`. Common options: `title`, `eyebrow`, `unit`, `now`. `state` is `ok`, `stale` (one small flag, the drawing desaturated) or `missing`.

| part | reading | what "missing" looks like |
|---|---|---|
| `log` | `rows`: turns `{ at, text }`, incidents `{ id, opened, closed, postmortem?, office? }` or dated lines `{ on, text, figure? }` (one kind per log). Option `empty`. | `rows` absent, over 200, or any row of none of those kinds: the whole log is "not reported" (one unreadable row means we cannot vouch for the book). An empty list is a true zero ("0 turns", the `empty` words). |
| `almanac` | `days: [{ date: "YYYY-MM-DD", v: count, partial? }]` in ascending order, at most 400; weeks as rows, a tile a day, newest 10 weeks. | no days, a bad or repeated or out-of-order date, or no counted day: a hatched frame. A day inside the window with no count: a hatched tile. |
| `watchBill` | `samples`: 2 to 60 counts, oldest first, `null` where not reported; optional `now: { value, state, at }`; `at` for hourly labels. Options `slot`, `unit`, `axis`, `names`, `legend`, `noPeak`. | any bad sample or none counted: a hatched frame. A `null` sample: a hatched cell. A stale `now` is drawn hollow. |
| `hoist` | `flags: [{ label, word, s: "ok" \| "warn" \| "bad" \| "none", at, state? }]`, 1 to 12. The shape says the state: ok a pennant, warn a swallow-tail, bad a square flag with a bar, none a hollow ribbon. Option `compact`. | a flag with no word or a bad `s`: a furled hatched roll, "not reported". |
| `manifest` | `open`/`held`/`finished` counts, or `parts: [{ label, n, cls }]`, 1 to 8. Options `line`, `lead`, `caption`. | any non-count: the dashes and "not reported", no total. |
| `scale` | `value`, and `of` (a whole scale) or `scale`, with `lo`/`hi` (the range kept, drawn only when real and inside the scale). Options `window`, `word`, `count: false` for fractional values. | not a count, negative, over the scale: hatched. |

`asOf({ at, sources, now?, stale? })` is the **one** source-and-time line of a page: `As of 15:20 ET · source: council, systems`. `at` is one instant or a list (the latest valid one is said). Anything unknown is said plainly ("Time not reported", "source not reported") and with nothing known the line says "No reading yet."; with `stale: true` and `now` the age is added.

How a page composes them: print `D.defs(handle)` once, then the instruments and parts it needs inside one container carrying `data-agent="<handle>"` (the palette is scoped by it), then `asOf(...)` once under the sheet, then the "What is not live yet" fold. The page owns the layout; the parts are plain blocks that stack.

### Weight, as ported

| file | raw | gzip -9 |
|---|---|---|
| `agents.css` (piece 1: font, tokens) | 1.5 KB | 0.7 KB |
| `agents-instruments.css` (hero, dial, level, tide, strip, tally, lamp, log, materials) | 13.4 KB | 3.7 KB |
| `agents-parts.css` (log, almanac, watch bill, hoist, manifest, scale, `asOf`) | 15.9 KB | 3.9 KB |

The mock's sheets were 37 KB (`ship-pages.css`) and 26 KB (`warm.css`) before gzip; they carried the mock's own masthead, nav bar, board, specimen sheets, the three-heroes picture and four rounds of overrides, none of which is ported. The watch bill's axis labels sit on a shared grid (`.at0`..`.at23`) instead of 45 per-count rules. Every class the instruments and parts print either has a rule or is a hook with none. A page that draws only parts loads `agents.css` and `agents-parts.css`; a page that draws only instruments loads `agents.css` and `agents-instruments.css`; the council page and an agent page load all three.

## The council parts (piece 3)

`packages/ui/src/agents/council-parts.ts` (`import { COUNCIL_PARTS } from "@bottomuplabs/ui/agents/council-parts"`) holds the figures `parts.ts` has no equivalent for. Each is a pure function from a reading to a string; all text goes through `esc()`, a malformed reading is a hatched "not reported" frame (never a zero; but one bad item in a list is dropped and the rest drawn, and a list past its cap keeps the newest), nothing carries a `style` attribute or a script, and a mark is only a `data-card` / `data-name` / `data-x` / `data-r` attribute that the page script (`enhance()` in `council-render.ts`) turns into a focusable mark and a card.

| part | reading | draws |
|---|---|---|
| `bigFigure` | `{ n, unit }` or `{ words }`, `notes` | the one big number or word of a panel |
| `onWatch` | `{ items: [{ label, n }], total? }` | who is on watch now |
| `hall` | `{ windows: [{ v or null, label, card }], lamp }` | a hall of lit windows, one a listed hour, two rows of 12 for 24 (a wide view and a phone view, the wide drawn larger); hatched for an hour not reported |
| `lanes` | `{ lanes: [{ label, turns: [{ x, card }] }], nowX? }` | the watch bill: a lane an office, a diamond a turn, packed in sub-rows by pixels (`layoutLanes`, re-laid on resize) |
| `turnLog` | `{ rows: [{ at, shown, by, text, check? }] }` | the day's log; a check is a shape and its word; more than six rows fold to the last three on a phone |
| `ledger` | `{ rows: [{ label, open, held, finished }], total? }` | the manifest: a figure per state (no bar: the figures are the reading) |
| `flow` | `{ days: [{ label, filed, finished }] }` (2 to 62) | filed up, finished down, a hatched cell for a day with no reading |
| `incidents` | `{ at, from, items: [{ id, by, opened, closed, x0, x1, ... }] }` | an incident log, newest first, with an https-only postmortem link and a span with end caps on an axis whose right end is `to` |

The feed-to-reading adapters are `sites/apex/src/lib/agent-readings.ts` (`nowReadings`, `todayReadings`, `officesReading`, `queueReadings`, `incidentsReadings`); they reuse `readNow` and `hourReadings` and are tested with the `packages/ui/tests/live/fixtures/good` feeds. `council-parts.test.ts` runs every part against hostile readings.

Styles: `agents-council.css` (the parts' own rules, a stale part fades to `--stale` 0.85 and desaturates, forced colors keep the hatch) and `sites/apex/src/styles/council-house.css`, the house palette as a real stylesheet (generated from `palette.json` and kept equal to `agentPaletteCss("house")` by `council-house.test.ts`, so no inline `<style>` is needed under the CSP). `/council/` loads agents, instruments, parts, council and house css only there.

`/council/` budget (override in `sites/apex/budgets.json`), measured with the chunks the page imports counted (`check-budgets.mjs` follows static imports and modulepreloads): html 4.1 KB, css 47.4 KB (48), js 49.0 KB (50), fonts 197.2 KB (200), total 297.7 KB (300); the first figure is measured, the ceiling in brackets. The drawing kit is always one chunk (`agents-kit`, 24.6 KB, a group in `astro.config.mjs`), so what /council/ downloads does not change with the pages that are built beside it.
