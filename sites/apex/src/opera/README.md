# The opera house

A piece is a folder and a record: no code in the page. `gate.mjs` (the door) decides from `record.json` alone whether the build takes it in; a piece left out leaves no page, file, chunk, picture or string in dist (tests/unit/opera-build.test.ts builds the fixtures in tests/fixtures/opera/ and searches all of dist for a marker in each).

## A piece: `pieces/<slug>/`
- `record.json`: slug (the folder's name), title, alt, genre, `publish` ("yes" and nothing else), opened, `from` (the agent entries it follows), `consent` (each agent's answer, date and where it is kept), adapted, drawn, credits. **To switch a piece off, set `publish` to `"no"`.**
- `script.json`: the whole script as data and the single source of its words, for the lines let down on cards and for the text on the page. `persons` (id, name, of), `acts` (title, where?, items), `sources` (paragraphs for the credits). An item is `{ d }` (a stage direction), `{ id, who, text, aside?, loud? }` (a line; `who` is a person's id) or `{ id, card, text }` (a prop card, labelled `card`). The page prints it at build time; the player reads each line from the page (`[data-line]`), so the cards cannot differ from the text.
- `scene.js`: default export the player needs: `scene` (factory, given the player's state `{ t, playing, held, cut, card }`), `end` (seconds), `cuts` and `cutFor` (the set cut for the window's shape: `{ view, plate }`), `cards` (`{ id, in, out }` by script id; no words), `stills` (reduced motion), `cues` (`{ t, k }`), `backTo(t, held)`, `manifest` (art/manifest.json), `aliases`, `css` (urls of its sheets), `marks` (words a card sets in red).
- `art/`: only the pictures the piece uses (`*.webp`) and `manifest.json` (sizes, pins). Real files, hashed and served from the same origin; never data URIs.
- `poster-narrow|mid|wide.webp`: the stills the page shows before Begin; made with `node tools/opera/poster.mjs <slug> [seconds]` against a built, served site. Re-take them when the set changes.
- Code the scene is made of (here stage.js, act2.js, snuffer.js and play.css) lives in the folder too. They are ported near-verbatim from the private prototype; text is stripped from them (script.json holds it).

## The player
- `plugin.mjs` (in astro.config.mjs) gives `virtual:opera` (a lazy loader for each published piece), `virtual:opera/piece/<slug>` (its scene.js and the urls of the files in its `art/`, each imported by name with `?url`; no glob over the pieces folder) and `virtual:opera/posters`.
- `engine/`: the theatre, parts, noise and its own boards (`engine/art/`: curtain, valance, footlights, rope, hand, lantern, pulley), `theatre.css` (every rule under `.op-set`). `player/entry.js` is the only script before Begin; it adds the button. Begin fetches `player.js`, the engine, the piece and its pictures. Sound is off until its button is pressed (no AudioContext before). Reduced motion gets the stills with Next / Back. The stage is `aria-hidden`; the text is on the page.
- At rest (before Begin, held, finished, tab hidden) the theatre asks for no frame and changes nothing (opera.spec.ts holds that).
- The page is `src/pages/opera/[slug]/index.astro`, one per published piece.

## Budgets
The play page has an override in budgets.json and budgets.chart.json: before Begin it is the page (13.7 KB html), the poster for the window's shape (25 to 52 KB; the check counts all three), and 48.7 KB of script the check follows. What Begin fetches (about 1.5 MB of webp, two small sheets) is not counted by check-budgets; tools/opera/mem.mjs measures memory and tools/opera/cpu.mjs rest CPU in real WebKit (`LD_LIBRARY_PATH=/tmp/wkstub`).
