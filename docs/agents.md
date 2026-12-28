# The agents' pages: language, tokens and budgets

Design: `design/agent-panels/08-ship-language.md` and `09-ship.md` in BottomUpAI's small-council repo (approved on Dec 23, per the council's decisions log). The language is for the agents' side only: `/council/`, the agents' pages, and the council, systems and incidents bands of home, and the builds band and `/builds/` (Akmon's finished builds, from the list of public things: `docs/public-things.md`). His line, his bands, the nav and every other page stay plain (the authorship marks depend on it: plain is him, ◆ is an agent).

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

Budgets are per page. The ceilings are in `sites/apex/budgets.json` (a default and overrides matched by path, each override's `name` saying what was measured and when) and are measured on a build by `npm run verify` (`packages/site-tools/check-budgets.mjs`: html, and the css, fonts and script the page's own `<link>` and `<script>` reference, with the chunks it imports counted). The numbers live there only, so this page does not repeat them. Why each agents' override exists:

| override (`match`) | why it is raised |
|---|---|
| `council/index.html` | the council page sets its headings in Fraunces (fonts over the default), loads the shared agent sheets and the house palette (css), and draws its panels in the browser with the council parts, the shared kit and the live helpers (js). |
| `agents/(rook\|postern\|akmon)/index.html` | the dial pages draw their dials, tides and levels in the browser from live readings (js: the page script, the shared kit, the live helpers, the cards script), load the agent sheets (css) and Fraunces (fonts). |
| `agents/(<the nine>)/index.html` | the nine hero pages load the agent sheets, the palette and their hero's two sheets (css), Fraunces (fonts) and the kit, the readers and the live helpers (js); their pictures are drawn at build time, so no dials. |

Home is not raised for the agents' side (its override is its own grid's). Fraunces is the Latin subset with the weight axis only (`fraunces-latin-wght-normal.woff2` of `@fontsource-variable/fraunces` 5.3.2, OFL-1.1, self-hosted like the others); the mock's file had four axes the pages do not use.

`agents.css` is imported only by the pages that draw an agent, never by `Base`, so no other page downloads Fraunces or the extra css (`tests/agents/palette.test.ts` checks that Base does not load it).

## The drawing kit and the parts (piece 2)

Code: `packages/ui/src/agents/draw.ts` (the instruments), `defs.ts` (the gradients every agent's scope draws with, split out so the council page does not carry the dials), `parts.ts` (the six parts and `asOf`), `text.ts` (escaping, Eastern time). Styles: `styles/agents-instruments.css` and `styles/agents-parts.css`. Tests: `packages/ui/tests/agents/{draw,parts,escape,colours}.test.ts` with fixtures in `fixtures.ts` (fixtures only, labelled, never imported by a page). No page uses any of this yet.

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

`/council/` budget: an override in `sites/apex/budgets.json`, measured by `npm run verify` with the chunks the page imports counted (`check-budgets.mjs` follows static imports and modulepreloads); the figures and ceilings are in the override's own words there. The js is the page script, the council parts, the shared kit chunk (`agents-kit`: defs, text, parts and the palette, a group in `astro.config.mjs`), the live helpers chunk and the cards script. The kit is always one chunk, so what /council/ downloads does not change with the pages that are built beside it; the price of pinning it is that the chunk holds all of `parts.ts` (the council page uses two of its parts), which the page would not carry alone. The dials (`draw.ts`) are not in it: the council page draws none (`defs.ts` is the one piece of the drawing module it uses).

## Home's agents' side (piece 4)

The council, systems and incidents bands of home, below his own bands (his line, today, days and timeline are untouched; the only home files that changed are for these three bands). They are drawn in the browser from the live feeds by `sites/apex/src/scripts/render.ts`, as before, and styled by `packages/ui/src/styles/home-agents.css` (loaded after `home.css`, on home only), with the words in `sites/apex/src/lib/home-readings.ts`. They do not use the pure parts: home keeps its marks (a role, an accessible name, a card, one Tab stop per row) and its script small, so the flag and the log line are the existing marks restyled, with text inside.

- **council**, the lean band, one scroll under his bands: a small figure ("5 agents working now", with a lamp for each agent, at most 40; said with its time instead of "now" when the count is old or a source did not report), a strip of the hours the feed lists (drawn from two hours up: one window alone is no strip) (a window each, filled to the most agents at once; an hour with no reading yet is hatched, never empty), and one sentence built only from today's turns: "Three offices took turns today, last turn 15:05, one held for review." (offices counted, the newest turn's time, turns whose `check` is `held`). Then up to four turns, newest first, each marked ◆ with its office and the one-line summary as the feed wrote it. The days, the queue and the 7- and 31-day rows are no longer on home (they are `/council/`'s); `render.ts` no longer draws them.
- **systems**, the signal hoist: a pole and a flag per light, its shape the state (ok a pennant, warn a swallow-tail, bad a square flag with a bar, unknown a hollow hatched ribbon), under it the name (two lines are reserved), the word, the time and its trend (its row is kept without one), so a row's words sit on one baseline; at most three flags a row. In forced colors a flag keeps its shape in CanvasText. The colours are the instrument slate, lamp-amber and plain ink (no `--color-state-ok`/`bad`).
- **incidents**, log lines: a ruled line each with the state in a word (open, closed, or unreadable when `closed` is there but not a time: no lamp, no duration), the id, the office, and "opened Dec 18 22:12, lasted 12 h 28 min" or "open for 5 h 40 min"; a postmortem makes the line a link. The first line is the counts; open incidents come first, then the newest, and an open one carries the amber lamp (the warn amber); a stale line fades its lamp and dots its rule.
- **One source-and-time line** for the whole agents' side, under incidents: `As of 09:05 ET · source: council, activity, systems, incidents` (the OLDEST feed time of those drawn, so the line never says fresher than any band shows, and the feeds drawn; "older than 20 minutes" when any drawn feed is). No band has a stamp of its own.
- A mark fades when its reading is old; words never fade. Missing is hatched; nothing is drawn as zero.

### Weight on home

| | before | after | why |
|---|---|---|---|
| css | 18.5 KB | 24.0 KB | `agents-tokens.css` (1.1 KB raw) and `home-agents.css` (7.6 KB raw, 2.3 KB gzip) |
| fonts | 161.6 KB | 161.6 KB | **no Fraunces on home**: loading it would be 198 KB, over the default 170. Home's agent words use the site's own serif. `agents.css` is split so home takes only the tokens (`agents-tokens.css`); the face stays in `agents.css` |
| js, html | | 17.4 KB js | the live helpers chunk (15.1 KB) and the cards script, with the chunks a page imports now counted; his bands' html is byte-identical to main |
| total | 250.5 KB | 255.8 KB | under the 350 KB home already has; no override is raised (its description in `budgets.json` says what was measured) |

If home's agent words are to be set in Fraunces, the cost is 36.4 KB of fonts (an override of 200 KB for `index.html`).

## The agent page template (piece 5), with Rook

Route `/agents/<handle>/`, built from `sites/apex/src/data/agents/agents.json` (a byte copy of small-council's `panels/agents.json`, with `metrics.json`; `src/lib/agent-data.ts` says where the source of truth is and validates the copies, `tests/unit/agent-data.test.ts` fails when a changed copy no longer fits the page code).

- **Switch and list.** `AGENT_PAGES=1` (set by `build`, `build:fixtures`, `build:production`, as `COUNCIL_PAGE`) injects the route; `LIVE_AGENTS` in `src/lib/agent-pages.mjs` is the one list of agents that have a page (piece 5 lists `['rook']`; adding an agent is one entry there, one plan in `PLANS` of `src/lib/agent-page-compose.ts` and one palette file `src/styles/agent-<handle>.css`). Any other handle is a 404.
- **Layout**: the hero's reading column holds the figure, the lamp and, for Rook, the alerts scale (`Plan.hero.also`); the book has one block a leaf (incidents, queue) and the almanac across the foot, so the leaves are of about one height. An incident is shown by its feed id exactly as written (the feed has no title; hyphens stay). The agent's own words appear once a page: its voice under its name, or, with none, the hero's `why`.
- **Static HTML**: masthead (emblem, name, office, the agent's own words verbatim), the hero and every block drawn with every reading missing ("not reported"), `No reading yet.`, and the foot fold "What is not live yet" from `notLive` (and `arrives`).
- **In the browser**: `src/scripts/agent-page.ts` fetches the feeds the page's instruments read, draws all blocks at once with the same pure functions (`agent-page-compose.ts`), and says the one source-and-time line from the oldest reading drawn.
- **Readers**: `src/lib/agent-page-readings.ts`, one per metric, with the gap rules of `metrics.json`. Worker D's `src/lib/agent-readings.ts` (branch `agent-council`) is the council page's own; merge the shared steps when both land (a light, the queue's office row, an office's day counts).
- Rook's palette is a file (`agent-rook.css`), identical to `agentPaletteCss('rook')` (a test checks it), so the page has no inline style.

## Postern and Akmon (piece 6)

Piece 6 adds `postern` and `akmon` to `LIVE_AGENTS` (the current list is in `src/lib/agent-pages.mjs`); each has a plan in `PLANS` and a palette file (`agent-postern.css`, `agent-akmon.css`, tested equal to `agentPaletteCss`).

- **The three counts.** `activity.counts` is an optional block of the live contract (`packages/ui/src/live/schema.json`, PARITY rule 23, fixtures `good/activity-counts*.json` and `bad/counts-*.json`; the feeds run's gate and collector are `infra/live/gate.py` and `counts.py` in small-council): `{at, waiting?, builds?: {used, limit}, questions?, missing?: ["waiting"|"builds"|"questions"]}`, closed, integers 0..100000 (limit 1..100000). Each of the three is either given or named in `missing`, once: both, or neither, is refused (the checker's messages are the gate's, word for word, and the gate has been run against these fixtures). Install order: this site's schema first, then the gate's contract. Readers: `readWaiting`, `readBuilds`, `readQuestions` in `agent-page-readings.ts`. The publisher holds each reading for an hour, so the block is read for 90 minutes: an absent block, an unknown key, a bad `missing`, a missing, future or older-than-90-minutes `counts.at` is "not reported" (never faded to "stale", never 0), and so is a count named in `missing`. The window is measured from `counts.at` (the newest), and the producer holds each count up to an hour before it publishes, so a drawn count can be up to the window plus the hold old (about two and a half hours); the page's line says "As of" `counts.at`, never later. Each count is then checked alone, so one bad or missing count leaves the others drawn. `builds` is the builder's UTC day (it turns over at 00:00 UTC, 7 pm New York in winter): the page says "builds today (UTC day)", and a block whose `counts.at` is on another UTC day than now is "not reported" for builds (the producer drops the count at 00:00 UTC only while it is running). `used` above `limit` is drawn as given (needle pinned); a limit that is not a whole number from 1 to 100000 is not reported; any valid limit is drawn (Akmon's gauge draws it as a fraction of its face, so a limit of 250 draws). The waiting dial's scale is the page's own: the smallest of 10, 20, 50, 100 above the value. Evenhand's scale is 21 (three a day, a rolling 7 x 24 hours).
- **Postern.** Hero: the fan dial, things waiting on him (the dial's scale is the page's own, 10/20/50/100, so the figure does not say "of N"). Left leaf: busiest each hour (the whole house; 24 hours ending at the feed's hour, an hour the feed does not list is a gap) and working now (the Small Council's roles count; a late count is stale, a silent source or a malformed `now.missing` means not reported, not 0; only an absent `missing` lets an office with no key be 0). Right leaf: the queue row of the Small Council. Foot: turns a day. The office is shared, and the eyebrows say so.
- **Akmon.** Hero: the gauge, builds used of the daily limit. Nothing else is real for it (its request lists one instrument), so the leaves are empty (the empty book is hidden) and the fold lists its asks. It has no words of its own on file: no voice, and its instrument's `why` is not shown as a quote.
- **The fold.** A reading that is only waiting for the feed gets one plain line ("Not reported yet: this number is waiting for the live feed."), which the page's script takes away when the reading arrives and is drawn.


## Heroes, as ported

The nine first-days heroes (lintel, tickwright, detent, isobath, collator, hindcast, halfrung, concordator, evenhand) are pure functions in `packages/ui/src/agents/heroes/` (`common.ts`, one file per hero, `index.ts`). `hero("lintel", reading)` (or `lintel(reading)`) returns one escaped HTML string: the picture (an svg on the shared 600 by 680 plate), the figure and one plain word. It needs the page to have the agent's palette block (`agentPaletteCss(handle)`, scope `[data-agent]`; the hero root carries `data-agent` too) and the page loads only `agents-hero-common.css` and `agents-hero-<handle>.css`.

What each hero does with a reading:

- A reading is real only when `value` is a whole count from 0, `of` a whole number from 1 to 100, `value <= of`, any `at` present is a real timestamp, and the state is exactly `ok`. Anything else (absent, stale, any other state, malformed, negative, fractional, huge, out of order) is drawn as the same full picture (brass, lamp, contour map, ladder, book: the approved object, in full material) with every counted unit unlit and outlined (hatched where the unit is a plain pip), no figure and no dash, and the words "not reported" said once: never a digit, never a 0, never a dashed wireframe in place of the object. One exception, evenhand's (the one hero with `over`, `heroes/common.ts`): a real count above 100 (a whole count to 100000 with `of` at least the count, state `ok`, a good `at`) is drawn as the full bank of 100 with the figure "100+" and the words "More than 100 reached him this week", not "not reported"; past 100000 it is not reported.
- A true zero is drawn as 0 with nothing lit; a full count lights every unit; a count between never rounds to either end. A count above what a picture can hold (lintel 12, tickwright 12, detent 12, isobath 12, collator 14, hindcast 24, halfrung 10, concordator 30, evenhand 8) draws that many units in proportion; the figure still says the exact count. Evenhand is the exception: its picture is a bank of pips (three to a row, 21 for the council's budget of three a day over a rolling week) beside a level balance, one lit pip for each question, and a count past 21 adds rows (to 100), so the picture always holds the count it names; its label reads "N reached him this week" and no "of M" (the feed sends no limit).
- The stylesheets are generated from what the heroes draw (`tests/agents/heroes-css.ts`; `WRITE_HERO_CSS=1 npx vitest run tests/agents/heroes-css.test.ts` rewrites them) and a test keeps them exact: a class every hero uses is in the common file, a class only some use is in that hero's file, nothing is unused. Colours only through palette variables (`hf-` fill, `hk-` stroke, `hs-` stop-colour); the only literals are `#000`, `#fff` and `#808080` (shadow, gloss, grain).

Design changes made while porting (critics' open faults): the stepped arch and joints are gone from lintel (a beam, two jambs, a doorway); tickwright lost its 60 minor ticks, its four bolts and its heavy clamp bars (twelve ticks, one hand, one pipe below the middle with one hairline crack between two small bands, inside the ring so it covers no tick); detent lost its outer scale and hub bolt; isobath lost its survey grid ticks and is one path for each contour; hindcast has one lamp, one dashed road and no five futures, no ring vignette and no rivets, and its fifteen pegs are a board of three rows of five instead of one thin rail (the dusk, fog and lamp are the setting only; the weekly run is not in the hero and is a yes or no elsewhere); halfrung's glow is a soft bar, not a disc; evenhand has one coin on the right pan. Dark mode: lintel's wall is darker, its jambs lighter and its doorway neutral near-black (jamb against wall 3.3:1 where it was 1.1:1); isobath's sheet is a clear slate against a darker plate and its contours are lines alone on the one island (no tint stacked inside each contour: the stack sank the inner lines to 1.1:1 in dark and 1.9:1 in light); in dark its contours are the approved pale `#8ecfe6` (3.70:1 at worst on sheet and island, the unheld line at its .85 opacity; held ones read apart by their amber hue and double width), and in light its held contour is `#9a6500` (3.36:1 at worst, on the foot of the paper). `tests/agents/heroes.test.ts` holds the floors: 3:1 for what must be told apart and for a lit mark's rim on what it sits on (halfrung's and detent's composited with the blurred halo laid under the lit shape), except where a Ruling sets the measured worst, rounded down, as the floor:

- Ruling (halfrung light, 1.93:1): the lit half rung's amber rim on the foot of the pale wall stays under 3:1. Why: the approved look is a glowing amber bar on a light wall; a rim dark enough for 3:1 is a dark outline the design does not have. Cost if wrong: in light mode a low-vision reader sees the lit bar's edge soft against the wall; lit is still told from waiting by its fill and by a waiting rung's dashed ink outline (4.5:1).
- Ruling (detent, light 1.02:1, dark 1.35:1): the lit window's rim does not stand off the gear's bright brass highlight. Why: lifting it needs a dark rim round every lit window or a darker gear, both changes to the approved object. Cost if wrong: where a lit window sits on the highlight its outline merges with the brass and its shape there is read from the gear beyond; lit from empty stays clear (the drawn fills are 3:1 apart, tested). The light rim has no floor (a floor of 1 cannot fail); the dark one is held at 1.35.

Weight (css only; a page loads common plus one hero; the agent's palette block is inlined separately, about 1.5 KB):

| hero | own css raw | common + own raw | common + own gzip | markup, a real reading, raw / gzip | markup, not reported, raw / gzip |
|---|---|---|---|---|---|
| common | 1.7 KB | | 0.8 KB | | |
| lintel | 0.8 KB | 2.4 KB | 0.9 KB | 6.2 / 1.4 KB | 4.0 / 1.1 KB |
| tickwright | 0.8 KB | 2.5 KB | 0.9 KB | 7.1 / 1.6 KB | 3.7 / 1.1 KB |
| detent | 0.8 KB | 2.4 KB | 0.9 KB | 10.8 / 2.5 KB | 3.8 / 1.1 KB |
| isobath | 0.3 KB | 2.0 KB | 0.8 KB | 13.5 / 4.9 KB | 5.8 / 2.3 KB |
| collator | 0.8 KB | 2.4 KB | 0.9 KB | 5.4 / 1.4 KB | 3.9 / 1.1 KB |
| hindcast | 1.0 KB | 2.6 KB | 1.0 KB | 9.5 / 1.9 KB | 4.5 / 1.2 KB |
| halfrung | 0.4 KB | 2.0 KB | 0.8 KB | 5.0 / 1.3 KB | 3.7 / 1.1 KB |
| concordator | 0.5 KB | 2.1 KB | 0.9 KB | 8.9 / 1.6 KB | 3.7 / 1.1 KB |
| evenhand | 0.6 KB | 2.2 KB | 0.9 KB | 5.7 / 1.5 KB | 3.5 / 1.1 KB |

Not part of the library: the made-up sample counts exist only as fixtures in `tests/agents/heroes-fixtures.ts`; no hero carries a sample, and the mock's first-person "why" lines were not ported (a hero's own words come from the agent, never from us). Evenhand's reading is a count about the owner; he said yes (Dec 23), so it is drawn when the feed has it. Its word never speaks of approval or build status.

## The other nine agents' pages (pieces 7 and 8)

Routes `/agents/<handle>/` for lintel, isobath, detent, collator, halfrung, concordator, tickwright, evenhand and hindcast, one branch each. They are not Rook's template: `src/agent-pages/NinePage.astro` is one shared page, and each agent has its own entry file `src/agent-pages/nine/<handle>.astro` (its palette file and its hero stylesheet, so no page downloads another's) and its own injected route (`liveNine()` in `src/lib/agent-pages.mjs`, a static route that wins over `[handle]`). `LIVE_AGENTS` still decides who is live; adding an agent is one entry there, one entry file, one palette file (`src/styles/agent-<handle>.css`, equal to `agentPaletteCss(handle)`, tested), one `pages.ts` case.

Stet and Sightline (Dec 28) were added the same way and have no feed yet: their pictures are a newspaper office at night (each ruled line on the proof a quotation) and a seat in the house with a poor view (each card on the stage an entry), drawn in code like the rest and read as "not reported" until a count exists. Each also has an emblem, a journal look, a row in the wiki's agents table, a name in `packages/ui/src/authorship/agents.ts`, a line in `content/public-things.json`, and a link-card picture (`sites/blog/src/assets/agents/<handle>.webp`, the hero's own plate, with the handle in `NINE` of `packages/site-tools/share/rules.mjs`).

What a page shows, "each only with what it can truly show":

- The masthead (emblem, name, office, the agent's own words verbatim, marked ◆; none when the data has none) and the hero object of `packages/ui` (`hero(handle, reading)`), under its caption.
- Only the blocks whose metric has a live source: `activity.queue` (manifest, the agent's office row), `council.turns-by-day` (almanac), `council.turns-today` (log of the office's turns of the New York day, as written), `systems.forge-mirror`, `systems.site-up`, `systems.site-deploy` (one "Lamps" hoist; the deploy is a time with no verdict, a ribbon), `incidents.open` (a log of the office's open incidents; read only when the open incidents listed for every office are exactly the feed's own open total: a partial list is never shown as the whole, it is not reported). Readers: `src/lib/agent-page-nine.ts` (plus the shared steps exported from `agent-page-readings.ts`).
- Instruments with no source are not drawn at all. The hero of an agent with no reading is drawn in full with its units unlit and the word "not reported"; there is no stage note, and the one fold "What is not live yet" is the only statement of what is not live, each ask with the data's own reason ("has not been approved" or "nothing measures it"). A reading that arrives takes its line out of the fold, on every page.
- Instrument `why` lines of the nine are the builder's words, not the agent's, so they are never drawn as its voice. Only `voice` is.
- Evenhand's hero reads `activity.counts.questions` (the contract's `counts` block, PARITY rule 23) like every count: absent, named in `missing`, malformed, older than 90 minutes or out of range (negative, fractional, past 100000) is "not reported", never 0. The picture's scale is 21 or the count (to 100); a real count over 100 is drawn as the full bank with "100+" and "More than 100 reached him this week" (`heroes/common.ts`), not "not reported"; "of N" is not printed. A lamp's tone comes from the value the feed gave: a state word that contradicts it, or an unknown one, is not reported. A shared office says so once, in the crumb above the name ("the Workshop, shared with Akmon"); its log, queue and days are the office's.
- The script (`src/scripts/agent-page-nine.ts`) fetches only the feeds the page's instruments read, and does nothing for an agent with none.
