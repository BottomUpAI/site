# The opera house

A piece is a folder and a record: no code in the page. `gate.mjs` (the door) decides from `record.json` (and that the folder holds the `scene.js` and `script.json` the build reads) whether the build takes it in; a piece left out leaves no page, file, chunk, picture or string in dist (tests/unit/opera-build.test.ts builds the fixtures in tests/fixtures/opera/ and searches all of dist for a marker in each).

## A piece: `pieces/<slug>/`
- `record.json`: slug (the folder's name), title, alt, genre, `publish` ("yes" and nothing else), opened, `from` (the agent entries it follows), `consent` (each agent's answer, date and where it is kept), adapted, drawn, credits. **To switch a piece off, set `publish` to `"no"`.** A consent with no real date (empty, malformed, or a day that does not exist, such as 2026-02-30) keeps the piece out whoever gave it; any word of a followed agent other than "yes" (its name matched without case or spaces) dated on or after that agent's latest yes keeps it out too.
- **Adding or withdrawing a piece** touches the folder and, outside it, one file: `content/public-things.json` (the house and each piece are entries there; withdrawing a piece without removing its entry fails the public-things check, see docs/public-things.md). The tests (opera.spec, csp, pages.ts, the door's and the house's unit tests) and `lighthouserc.cjs` (which reads `dist/opera/`) follow the pieces by themselves; `tests/unit/opera-script.test.ts` and `opera-scene.test.ts` are the first piece's own tests and go with it. The other hosts' footers (blog, wiki, notebooks) ask the same door (their Base imports `gate.mjs`), so withdrawing the last piece takes Opera off every footer at each host's next build.
- `script.json`: the whole script as data and the single source of its words, for the lines let down on cards and for the text on the page. `persons` (id, name, of), `acts` (title, where?, items), `sources` (paragraphs for the credits). An item is `{ d }` (a stage direction), `{ id, who, text, aside?, loud? }` (a line; `who` is a person's id) or `{ id, card, text }` (a prop card, labelled `card`). The page prints it at build time; the player reads each line from the page (`[data-line]`), so the cards cannot differ from the text.
- `scene.js`: default export the player needs: `scene` (factory, given the player's state `{ t, playing, held, cut, card }`), `end` (seconds), `cuts` and `cutFor` (the set cut for the window's shape: `{ view, plate }`), `cards` (`{ id, in, out }` by script id; no words), `stills` (reduced motion), `cues` (`{ t, k }`), `backTo(t, held)`, `manifest` (art/manifest.json), `aliases`, `css` (urls of its sheets), `marks` (words a card sets in red).
- `art/`: only the pictures the piece uses (`*.webp`) and `manifest.json` (sizes, pins). Real files, hashed and served from the same origin; never data URIs.
- `poster-narrow|mid|wide.webp`: the stills the page shows before Begin, one for each cut. The page sets all three, each in a style attribute, and `player/page.css` shows the one whose cut matches the shape of the set's own box (container queries on `.op-set` at the thresholds of this piece's `cutFor`, 0.74 and 1.25: a piece that cuts elsewhere must change them there; opera.spec.ts holds that the poster's cut is the stage's at five window sizes); a hidden one is not fetched; made with `node tools/opera/poster.mjs <slug> [seconds]` against a built, served site. Re-take them when the set changes.
- Code the scene is made of (here stage.js, act2.js, snuffer.js and play.css) lives in the folder too. They are ported near-verbatim from the prototype; text is stripped from them (script.json holds it).

## Before a piece is published

The door (`gate.mjs`) reads only the record. Two things it cannot check, and a person must, before `publish` is set to `"yes"`:

- the agent's answer is written down in the council's own `research/repertoire/` (its row in `REPERTOIRE.md`), where the consent's `kept` points;
- the journal entry the piece follows is public.

## How a play ends, and where its boards stand

- **A play ends; it does not stop.** The curtain shuts, the house lights come up, the company takes a bow, and the curtain shuts for good on a card. The last picture is one nobody could take for a pause. The Put Out piece does this in `call.js`; a new piece does it its own way, but does it.
- **What hangs on the back wall is behind everything.** A window, a hook, a picture: under every rope, flown board and player, and a test says so.
- **A door has one side.** Whoever comes through it passes in front of the leaf on the way out, and it shuts over them only when they are back inside. Look at every entrance and exit at one-second steps before showing it.

## The player
- `plugin.mjs` (in astro.config.mjs) gives `virtual:opera` (a lazy loader for each published piece), `virtual:opera/piece/<slug>` (its scene.js and the urls of the files in its `art/`, each imported by name with `?url`; no glob over the pieces folder) and `virtual:opera/posters`.
- `engine/`: the theatre, parts, noise and its own boards (`engine/art/`: curtain, valance, footlights, rope, hand, pulley; the lanterns `parts.js`'s `Hand` names are not shipped, so a piece that stands a `Hand` brings `lantern-dark` and `lantern-lit` in its own `art/`), `theatre.css` (every rule under `.op-set`). `player/entry.js` is the only script before Begin; it adds the button. Begin fetches `player.js`, the engine, the piece and its pictures. Sound is off until its button is pressed (no AudioContext before). Reduced motion gets the stills with Next / Back. The stage is `aria-hidden`; the text is on the page.
- At rest (before Begin, held, finished, tab hidden) the theatre asks for no frame and changes nothing (opera.spec.ts holds that). Scrolled out of sight (under 5 percent of the stage showing) the play pauses as Hold does and goes on by itself when it is back; a hold stays a hold. Sound is silent while held, hidden or out of sight, and comes back only with the play.
- On a touch screen a tap on the stage holds the play only when the finger lifts within 10 px of where it came down (a swipe to scroll does not); the mouse holds on press.
- While the play loads the stage is `aria-busy` and Begin looks pressed (a screen-reader-only status says "Loading"); a failed start removes what it made and Begin works again.
- `globalThis.__opera` is the tests' and tools' handle on the player (clock, state, `go`, the audio state).
- The page is `src/pages/opera/[slug]/index.astro`, one per published piece.

## Budgets
The play page has an override in budgets.json and budgets.chart.json: before Begin it is the page (15.6 KiB html), the poster for the set's shape (25 to 52 KiB; the check counts all three), and 50.1 KiB of script the check follows. What Begin fetches (about 1.5 MiB of webp, two small sheets) is not counted by check-budgets; tools/opera/mem.mjs measures memory and tools/opera/cpu.mjs rest CPU in real WebKit (`LD_LIBRARY_PATH=/tmp/wkstub`).

## Memory: the target is not met
The house's rule: a piece whose stage takes more than 150 MB is thinned. Measured in Playwright's WPE WebKit, which draws in software with no graphics chip; **WPE is not iPad Safari**, and its numbers are an upper bound, not what an iPad takes.

- Before the thinning (boards each a compositing layer): about 420 MB over a blank page at the peak (iPad profile, 820x1180).
- After the committed thinning (no `will-change` on `.pc`, a filter only on a board with `dk`), as the previous agent measured: about 255 to 330 MB over blank at the peak, creeping 10 to 30 MB a pass for two or three passes, then holding; with WebKit's CPU painting (`WEBKIT_SKIA_ENABLE_CPU_RENDERING=1`) about 154 to 166 MB.
- Measured again on 26 December 2026 with `mem.mjs` at 1180x820 (`ipad-landscape`, software drawing, three passes, the second and third from 0 as Again does): peak over a blank page 311, 341 and 350 MB rss (306, 337 and 345 MB pss) for passes 1, 2 and 3; the page before Begin is 62 MB over blank; every distinct picture the stage holds, decoded (img and CSS backgrounds, 128 of them), is 33.0 MB, 26.4 MB of it showing at most (the largest: the wide plate 6.7 MB, the wing 5.7, the flat 2.0, the tab curtain 1.6). (The tool reads each CSS background's size by loading it once, which adds a little.)

**So the 150 MB target is not met in WPE's software mode**, by about a factor of two, and the replay grows it. The decoded pictures are a small part; the rest is the drawing of about a hundred positioned boards. The next cut: draw the whole set on one canvas (one surface instead of a layer per board), which is the change that should bring it under the line; then measure again, and on a real iPad if one can be had.
