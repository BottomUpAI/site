# The builds wall: what feeds it

The /builds/ wall (a shop wall of things: games, studies, agents' keys, notebooks as books, drawers) reads one
structure, `loadWallThings()` in `sites/apex/src/lib/wall-things.ts`, made at build time from the site's own data and
nothing else: `{site: {name, url}, drawers: [{id, label}], things: [{id, kind, title, url, date, facts, art?, tier?,
drawer?, first?, by, machine}]}`. The tests are `sites/apex/tests/unit/wall-things.test.ts`.

| On the wall | Comes from | By |
|---|---|---|
| a game (framed) | each `build` entry of `content/public-things.json`: name, line, picture, link, built date, `app` (an app's card carries the note "Sign in with Bluesky, by invitation.") | Akmon |
| a study (paper) | each file in `sites/apex/src/content/research/`: title, date, how much it can bear, the counts its chart draws | Council |
| a key on the rail | each `agent` entry of `content/public-things.json`: the name and the agent's page | the agent |
| the bell | the `council` entry of `content/public-things.json` | Council |
| the tide gauge | nothing: a decorative object that links nowhere | Council |
| a book on the shelf | each notebook in the learning feed that has a published page (`href`): its title as the feed has it, its subject, and a size (sections plus exercises) | Nathan |
| a card in the Learning drawer | each subject in the learning feed, linking to its page in the learning window | Nathan |
| a door in The record drawer | the `blog`, `wiki`, `notebooks`, `days` and `timeline` entries of `content/public-things.json`, those that exist | Nathan |

Words are copied as the data has them, never shortened or reworded. An entry missing what it needs (a name, an https
address) is left off rather than breaking the build. The same overrides as the other loaders apply: `PUBLIC_THINGS`,
`LEARNING_FEED` (so `npm run build:fixtures` works), and `RESEARCH_DIR` for the studies.

## Putting a new thing on the wall

No code change for any of these:

- **A build**: it appears when the builds sync adds its entry to `content/public-things.json` (see public-things.md).
  The first four builds have their own drawings (`GAME_ART`); a new one hangs with the wall's plain game drawing until
  someone draws it.
- **A study**: add its YAML file to `sites/apex/src/content/research/`.
- **A notebook**: it appears when the learning feed lists it with a published page.
- **A learning subject**: it appears when the learning feed lists it.
- **An agent**: add its `agent` entry to `content/public-things.json` (and link it, as that file's rule asks).
- **A record door**: only the five named above; one of them appears when its entry is in `content/public-things.json`.
