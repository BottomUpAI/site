# The opera house

`/opera/` is the house as you come in off the street: the front, the door, tonight's playbill, a row of every piece, and the credits. Each piece has its own page, `/opera/<slug>/` (the play page, made by the player; see its own notes). The house page needs no script.

## Adding a piece

A piece is a folder, `sites/apex/src/opera/pieces/<slug>/`, holding `record.json` (and whatever the piece is made of). The record carries the title, `alt`, genre, `opened`, `from` (the agent and the entry it follows: title, date, and an optional `url` of the entry; the journal itself has no public address yet, so none is shown unless the record has one), `consent`, who `adapted` and `drawn` it (agents, named by office), and `credits` (each: `name`, optional `dates`, `line`, optional `source`, which must be an https address; the tests check it). Reuse the entries of `src/data/credits.ts` for the same people and the same source pages; do not credit fiction.

## The door

`src/opera/gate.mjs` decides from the record and the folder: `publish` is exactly `"yes"`; every consent has a real date (a malformed, empty or impossible one, such as 2026-02-30, keeps the piece out) that is not in the future; every followed agent has a `yes` that says where it is kept, and no other word of that agent (matched without case or spaces) is dated on or after it; the slug is the folder's name; the fields the pages print are there (title, genre, `adapted.office`, `drawn.office`, a list of credits); and the folder holds `scene.js` and a `script.json` with persons, acts and sources. A half-made piece is left out, not a broken build. A piece left out has no page, link or picture. With no piece in, the house is shut: no `/opera/`, no footer link, nothing on the agents' pages (`houseOpen()` in `src/lib/opera.ts`). `OPERA_DIR` points the build at another folder (the tests' fixtures, `tests/fixtures/opera/`).

## Links

- The footer lists Opera under Watch, on every host, only while the house is open: the apex passes `houseOpen()`, and the blog, wiki and notebooks each import `sites/apex/src/opera/gate.mjs` in their Base layout and ask it about `../apex/src/opera/pieces` (their builds run in their own folders, in the same checkout). Withdrawing the last piece takes the link off each host at its next build. The header never lists it.
- An agent's page (`src/agent-pages/PiecesOf.astro`) links, at its foot, the title of each piece that follows one of its entries; an agent with none has nothing there.
- `content/public-things.json` lists the house and each piece; it is the one file outside the piece's folder to touch when a piece is added or withdrawn (add or remove its entry, and check reachability as in [public-things.md](public-things.md)). The browser tests, the page list and `lighthouserc.cjs` (which reads `dist/opera/`) follow the published pieces by themselves.

## Pictures

The curtain, valance and footlights (`src/opera/house/`) are the prototype's shared painted boards, made by an image model from the agents' prompts and re-encoded small; the facade is drawn in code. The opera stage's painted boards are those three and the rope, the pulley and the hand (`src/opera/engine/art/`; the two lanterns of the engine's `Hand` are not shipped, since no piece uses them); every other board of a piece is drawn in code. `PAINTINGS` in `src/lib/opera.ts` is the one line that credits them, on the house page and in each play's credits; it says they were painted by an image model from the agents' prompts, and no more. The page has its own budget override in `budgets.json` and `budgets.chart.json`.

## Browser tests in WebKit

`playwright.config.ts` runs `opera.spec.ts` (with sweep, cards, live-retry and home-open) in the `webkit-iphone` and `webkit-ipad` projects too, but only the tests whose titles match the touch grep (`touch`): the iPad project is not a second full run. `WEBKIT_EXECUTABLE_PATH` swaps in a WebKit that is not Playwright's own (the WPE build used on a host with no root; with `LD_LIBRARY_PATH=/tmp/wkstub`) for both projects and every spec they run; unset, as in CI, they use Playwright's.
