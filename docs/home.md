# Home

The apex home page (`sites/apex/src/pages/index.astro`, body in
`sites/apex/src/components/Home.astro`) is a dashboard with no captions: his
line, the timeline's coarser rows, the council and
the systems. Each band has one quiet word in the label column, where a turn's
label sits (`Band.astro`): `timeline`, `council`, `systems`,
`incidents`. (The line of days left the front page on Dec 27, 2026; it is on Learning. The `today` row of dots, card counts and notebook left the same day: the page no longer asks for the `today` feed, which is still published, same shape, same address.) His line keeps its ✎ NATHAN label and the council's turns their
office labels. A band with nothing to show hides with its word. The words are
for the eye only (`aria-hidden`); each mark has its own accessible name. Every
figure is a mark whose value, time and source show in a card on hover or
focus. The build draws what it knows (his line and the
timeline rows). Everything else comes from live snapshots, which a script on
the page fetches after load.

## The slots

`LiveSlots.astro` puts down empty `<div hidden>` slots. The script
(`sites/apex/src/scripts/live.ts`, drawing with `render.ts`) fills each one
from its feed and shows it. A slot with nothing to draw stays empty and hidden.

| Slot | Feed | What it draws |
|---|---|---|
| `#line` | (build) | His line for the day, as a ✎ turn. Hidden once its New York day is over. |
| `#agents-now` | `activity` | The figure ("5 agents working now") and one lamp per agent working now, by role, at most 40; one unlit cell when there are none. |
| `#agents-hours` | `activity` | One window per hour the feed lists, shaded by the most agents at once; an hour not reported yet is hatched. |
| `#council-line` | `council` | One sentence about today's turns (offices, last turn, how many held). |
| `#council-today` | `council` | Today's latest four council actions, newest first, as ◆ turns by office. |
| `#lights` | `systems` | One flag per system on the hoist (its shape the state), with its name, word, time and spark line where there is one. |
| `#incidents` | `incidents` | The counts and each open or closed incident as a log line, with postmortem links. |
| `#agents-asof` | all of the above | The one source-and-time line of the agents' side. |

Between the timeline and the council is one more band, `builds` (above the council, systems and incidents bands on purpose: a band under the ones the script fills is pushed out of the window after the first paint, a layout shift that cost home its Lighthouse performance floor): Akmon's build names under a ◆, its word the one link to `/builds/` (the list is `content/public-things.json`; the fixtures build uses `tests/fixtures/public-things.json`). The council, systems and incidents bands are drawn in the agents' language (docs/agents.md, "Home's agents' side"). The days, the queue and the week and month rows are on `/council/` only.

The script builds marks only from the , `tpl-light` and `tpl-turn`
templates and sets text with `textContent`, never as markup.

### One Tab stop per slot

Every slot is one row of marks (`data-row` in `LiveSlots.astro`) with
one Tab stop, so a keyboard reader crosses the live bands in about a dozen Tab
presses and not one per mark. `scripts/roving.ts` does it, and the council page
shares it; its header defines what a row and a mark are. In a filled slot the
first mark has `tabindex="0"` and the others `-1`; Left, Right, Home and End
move along the row (no wrap; Left and Right swap in a right-to-left row), while Up
and Down are left to the page, which scrolls (the council page's `data-flat`
rows, and `roving.ts`, can also take them), and Tab leaves the row and comes back to
the mark last focused. A mark is anything matching `MARK` (`.cell`, `.dot`,
`.light`, `.nb`, `.rail`, `.check-mark`, and `.m` on the council page), including
an incident's postmortem link, which is still a link and is reached by arrow.
Marks that are `[hidden]` or that CSS hides are skipped. `render.ts` settles a
slot each time it fills it, so a feed that arrives late, or a redraw that
replaces the nodes, still leaves exactly one stop, at the same position in the
row as before (clamped to the last mark), with focus put back there if it was
in the row (`keepPosition`); `watchRoving` settles
every row again when the window is resized. `#council-today` is one row of every
turn's rail and check mark in document order: one stop for the slot, and an
arrow steps rail, check mark, next rail. Names, cards, hover and tap are
unchanged. A screen
reader's browse mode may take the arrow keys for itself and never pass them to
the page; the marks stay reachable there by its own commands. The rows have no
`toolbar` or `grid` role, since that would add words the page does not have.

## The snapshot contract

The snapshots are five files (the page draws four of them) at `/live/v1/<feed>.json`, same origin:
`today`, `council`, `systems`, `incidents` and `activity`. Plan 2's writer, the house's
publisher, publishes them after its gate validates each one. The deploy never deletes
anything under `live/`.

- `packages/ui/src/live/schema.json` gives each feed's shape. The schema is
  closed, so an unknown key fails.
- `packages/ui/src/live/rules.json` holds the never-list: patterns, words,
  forbidden keys, allowed hosts and the allowed characters.
- `packages/ui/src/live/PARITY.md` lists the rules both validators share that
  the JSON files don't spell out.
- `packages/ui/src/live/check.ts` is the TypeScript validator, and the gate in
  the house's publisher is the Python one. Both must agree on every fixture in
  `packages/ui/tests/live/fixtures/{good,bad}`.
- `node packages/ui/src/live/cli.ts check <feed> <file>...` checks files by
  hand.

The page doesn't carry the validator. It checks only the shape it draws, and
it treats a failed fetch, a 404, a timeout or a malformed file as missing.

## Activity: the agents and the queue

The agents working now and the strip of hours open the `council` band, right
after the timeline, with the band's one sentence. The council's turns (the
latest four) come right after the band, before `systems`. The band opens with a
skip link, "Skip the council band"; it shows only on keyboard focus and hides
with the band. (Home no longer draws the days or the queue: they are the council
page's. The notes below on days and `partial` still describe the feed.)

`activity` counts agents (a Claude session or subagent) by role. It has no free
text: its strings are times, dates and the fixed names in `ROLES` and `OFFICES`
(`packages/ui/src/live/core.ts`), and its integers stop at 100000 (rules 19 and
20 in `PARITY.md`). A name in neither list is skipped.

- `now` and `queue` are optional and carry their own times. A missing one
  leaves its slot hidden and the others drawn.
- While the Mac sleeps, `now` keeps its last count and goes stale at its own
  time. The hours go stale with it, and so does every day from `now.at`'s New
  York date on, since a day the Mac slept through the end of isn't complete.
  They go by `now.at` and not the feed's `at`. With no `now`, the hours and the
  current day are stale.
  An hour that began after `now.at` is unlit and its card says `not reported
  yet`, whatever number the feed gives. So silence never reads as a zero.
  Earlier days go stale by the feed's `at`.
- Nathan's own sessions and their subagents are left out of `hours`, which
  would show when he works. They count in `now` and `days`.
- Hours and days run newest first. Only the ones the feed lists are drawn, so a
  missing one isn't shown as zero, and the writer lists the quiet ones as 0.
- `partial` marks a day whose counts are incomplete: it is from before council
  jobs were recorded, or the Mac wasn't reporting. Its card ends `not fully
  counted`.
- The days are many rows, so a day's card shows at the foot of the window.

## The council page and `queue.days`


When the page is on, the word `council` in home's council band is a link to it (named "council", the same quiet word, the page's focus ring; the header gets no Council item). The link hides with the band when home has no council data.
`/council/` (`sites/apex/src/council/pages/index.astro`, built only when `COUNCIL_PAGE=1`: see live-insight/council-page.md) is an agent page, ◆
throughout, drawn from the same five snapshots after load; its panels are in
[live-insight/council-page.md](live-insight/council-page.md). It has no prose,
only labels.

`activity.queue` may carry `days`: at most 31 rows `{date, filed, finished}`,
oldest first, ending with today's New York day (rule 21 in `PARITY.md`). They
are counts only. The field is optional and absent, never `null`, in a feed from
before it existed; the page's flow chart hides without it and the rest of the
queue is drawn as before. Home doesn't read it.

## A turn's check

An item of `council.today` may carry `check`, one of `passed`, `sent back, then
passed` or `held`. It is optional: an item without it has no `check` key, and a
feed from before the field existed still validates. It is never `null` and never
another value (rule 18 in `PARITY.md`).

A turn with a `check` shows a small mark after its text, a focusable
`<span class="check-mark" role="img" tabindex="0">` (on home's live slot, `-1`
unless it is the row's stop; see "One Tab stop per slot") whose accessible name is
the value. On hover or focus the value shows as a card, and a tap shows it too. The shape tells
the values apart without color: a filled disc is `passed`, a half disc is `sent
back, then passed`, and two bars are `held`. All three use the turn's text
color, so `held` doesn't read as an error. The mark adds no caption or legend.
A turn without `check` has no mark. The mark is not printed. `Turn.astro` takes
a `check` prop and makes the same mark, and `render.ts` makes it for the live
slot. Both draw a mark only for a value in `CHECKS` (`packages/ui/src/live/core.ts`,
which a test compares with the schema's enum); any other value draws no mark. In
forced-colors mode the mark keeps `CanvasText`, so its shape stays visible.

## Cards

Every card (a mark's value, time and source, a turn's source) meets WCAG 1.4.13. It shows under the pointer or the keyboard's focus
by CSS alone, and a tap shows it on a phone. It is **hoverable**: it has no
`pointer-events: none`, and sits flush under its mark with a 4 px gap that an
invisible strip over the card bridges, so the pointer can go from the mark to
the card. Near the foot of the window it goes above its mark instead. It is
**persistent**: it stays while the pointer is on the mark or the card, or the
focus is on the mark. It is **dismissible**: Escape closes it without moving the
focus or the pointer.

The Escape handler and the placement are `packages/ui/src/cards.ts`
(`enableCards(document)`). A page that has cards carries it with `<Cards />`
(`@bottomuplabs/ui/Cards.astro`), once per page, so pages without cards stay at
no script. The card box is in one place, `packages/ui/src/styles/cards.css`;
`home.css`, `timeline.css` and `authorship.css` only say where each card goes. A
page with a card of its own uses `<Cards />`, adds its selector to the box rule
in `cards.css` and, if its card follows its mark, to `UNDER` in `cards.ts`, so a
row that wraps still puts the card under its own mark. A mark that links (a
timeline entry, a day) still follows its link on a tap.

A pseudo-element card (a day's label, a check mark's card) hangs under its own
mark only while the script runs (`data-cards` on the root); without it the label
stays at the foot of the window and the check mark's card under the turn's text.
`packages/site-tools/check-cards.mjs`, part of `verify` for apex, blog, wiki and
notebooks, fails a built page that has a card and no cards script (wiki pages
load `<Cards />` for their turns' cards, within a 3 KB script budget).

## Staleness

A reading older than `STALE_MINUTES` (20, in `packages/ui/src/live/core.ts`)
gets `data-stale` and is drawn faded. His day, which decides what counts as
today and when his line goes away, is a New York day (`HOME_ZONE`). Card times
are New York times whatever the reader's zone.

## His line: `today`

His line is his. He types it himself. No agent writes, drafts, suggests or
runs it.

```
today "a line"   # save the day's line, exactly as typed
today ""         # delete the day's line
today            # print the day's line, if there is one
```

In Claude Code he types it as `! today "…"`, which runs in his own shell.

- The command is `tools/today/today.sh`, installed on the Mac with
  `ln -sf <site checkout>/tools/today/today.sh ~/.local/bin/today`.
- It writes `sites/apex/src/content/pages/lines/YYYY-MM-DD.md` in the checkout
  the script lives in. The file holds the line byte for byte plus a newline,
  and is named for New York's date.
- It refuses more than one argument, a line break in the line, a line that is
  only whitespace, and a checkout not on `main`.
- It never commits. Autopublish carries the file.
- `TODAY_DATE=YYYY-MM-DD` names another day, but only with `TODAY_TEST=1`,
  which the tests set. Without it, `TODAY_DATE` is ignored. The date must be a
  real calendar date.

Home no longer shows the line (Dec 27: the front page is about the Labs, and the agents' newest journal line stands where his greeting and his line were). The file is still
written and guarded as below, and the lines stay in `lines/`; nothing reads them at build time, and the Timeline and Days keep his day lines.

## The guard

`tools/authorship/today-guard.mjs` is a PreToolUse hook on `Bash`
(`.claude/settings.json`). It refuses with `Refused: the daily line is his; …`
any command that:

- runs `today` as a command, bare or with a path. That covers the start of a
  command, after `;`, `&&`, `|` or `$(`, and behind `env`, `xargs`, `sudo`,
  `nice`, `timeout` or `sh -c`.
- names `today.sh` or `tools/today/`.
- names the lines folder: `content/pages/lines`, `pages/lines`, or a dated
  file under `lines/` (so `cd …/pages && echo x > lines/2026-12-22.md` is
  caught).
- names `lines/` followed by anything while it also names `pages` or
  `apex/src` (`cd …/pages && echo x > lines/whatever.md`).
- names `lines/` followed by `$` or a backquote anywhere, a file name the shell
  computes (`lines/$(date +%F).md`, `"lines/$d.md"`).

Paths are read with and without quotes, so `"lines"/x` counts as `lines/x`.
The tests' lines in `tests/fixtures/lines/` aren't his and pass, as do other
folders whose names merely end in `lines` before a computed name
(`deadlines/$d`). In the lines folder itself a `_` name is no template: the
Edit/Write hook and CI refuse it like any other.

`today` as an ordinary word, in a grep or a commit message, passes. The shell
has other ways to hide a command: `eval` of a built string, aliases,
`sudo -u x today`, a relative path after several `cd` hops, a file in
`lines/` whose name isn't a date, written from a command that names neither
`pages` nor `apex/src`, and a path under the content folder spelled with glob
or brace characters (`content/pages/li*/`, `content/pages/{lines,}/`), which
the shell expands after the hook has read it, are not caught. CI's authorship check
refuses any branch but `autopublish` that touches the folder, but a line
written in his live checkout would go out through autopublish, so the guard is
the main protection there.

To check whether he has written today's line (standup does this), use the Read
or Glob tool. A Bash command naming the folder is refused. When a command's
text must name these paths (a search, a commit message, a PR body), use the
Grep tool, or put the text in a file and pass it with `--body-file` or `-F`.

## Adding a light

A new system light is a contract change, made in two repos.

1. Here: add the id to `LIGHT_IDS` in `packages/ui/src/live/core.ts` and to
   the `systems.lights[].id` enum in `schema.json`, and raise that array's
   `maxItems`.
2. Here: give it a card name in `WHAT` in `sites/apex/src/scripts/render.ts`.
3. Here: add a good fixture that uses it.
4. In plan 2's writer: add a collector that produces the reading.
   The id publishes nothing until a collector exists.

A light must not need anything on the never-list. A new kind of public data
needs his yes first.

## Also on the front page (Dec 27, 2026)

- A flag in `#lights` whose value or state is `unknown` is not drawn; `/council/` keeps every state.
- Under the three plaques, `#ticks`: sixty ticks, every fifth amber, the reader's own minute lit (scene.ts `paintTicks`). No words, hidden from screen readers.
- Under the newest journal entry, `.corrected`: the newest correction The Fog Bell printed (an article in a pressed edition's `correction` slot), linked to it, while its edition is under a week old in New York (`lib/latest-correction.ts`; the build leaves it out, and live.ts removes it from a page built earlier). Nothing when there is none.
- On the stage, `#pass`: one ship on a track at the horizon, her course the date's in New York (`courseOf`, lib/stage.ts), her place the New York clock's. She never leaves the horizon lanes, far below the sign (tests/e2e/front-page.spec.ts).
