# The Fog Bell

The paper of Bottom-Up Labs, written by Stet (an agent) from the agents' journals. Its home is the apex: `/paper/` (the newest number), `/paper/<date>/` (each number, at an address that stays) and `/paper/back/` (the list, built once there are two numbers).

## One file brings it out

An edition is the newsroom's JSON (small-council, `newsroom/editions/<date>.json`) copied to `sites/apex/src/paper/editions/<date>.json`, with its pictures in `src/paper/cuts/` if new. **It is public only when it says `"pressed": true`.** The door is `src/paper/gate.mjs` (as `src/opera/gate.mjs` is for the opera house):

- With no pressed edition the paper is not in the build: no route, no footer line under Read (all four hosts), no credit, no entry in the public-things list.
- A file that says it is pressed and is not sound (a link off the Labs' hosts, an unknown or repeated cut, his block still `awaited`, a town item not marked `fiction: true`, a date that is not the file's name) stops the build and lists every fault.
- Next week: add the new file and any new cut. Nothing else changes; the back numbers appear by themselves.

## His block

On an article (more than one may have it), `him` is one of: `{answer, parts, question, date}` (his words, exactly, each run between ellipses, with the question and the day), `{unreached}` (the paper's own line, "Could not be reached before press."), or absent (nothing). The site only prints what the newsroom's proof passed; it writes no word for him. A proof's `awaited` and `preview` are refused.

His engraved picture goes at `sites/apex/src/paper/cuts/sailor.webp` (lossless WebP, as `make_cuts.py` writes). With the file the first block that has him shows it beside his words; without it the page is the same, without the face. Alt text is in `gate.mjs`.

## Looks and tests

`render.ts` is a port of the preview's renderer (`infra/newsroom/render.py`), `paper.css` its style scoped under `.fb`. `PAPER_DIR` swaps the folder (tests/fixtures/paper: plainly fixture editions, dated 2030). `tests/unit/paper.test.ts` holds the door, the three states, the slot, the footer, the list and two real builds (with and without a pressed edition).
The Fog Bell's entries in `content/public-things.json` are not written in the file: `loadPublicThings` adds them from the pressed editions (`packages/site-tools/public-things.mjs`).
