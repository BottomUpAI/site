# Link-preview pictures

Every page of the four sites has an `og:image` (1200 x 630, JPEG, 40 to 160 KB), `og:image:alt`, width, height, type and `twitter:card`.
They are drawn after each `astro build` by an integration that `siteConfig` adds (`packages/site-tools/share/`), so no page file knows about them.

- `rules.mjs` says which picture a page gets: from its host, its path and its name (its `<h1>`, else the first part of its `og:title`). Pages
  with the same `key` share one file. A page the rules do not know gets its section's picture with its own name, so a new page is never without one.
- `compose.mjs` draws one: a painted ground from the repo, the section's pieces laid on it, the name set in gold on an ink outline in Fraunces
  (glyph outlines read from the font the pages already load), a one- or two-word kicker. No browser, no network, no clock: the same spec gives the same bytes.
- `integration.mjs` writes `dist/share/<key>.<hash>.jpg` and the tags. A page that already carries an `og:image` is left alone; a bare redirect has no title and gets nothing.
- `check-share.mjs` (in each site's `verify`) fails a page with no picture, a relative or non-https address, a file that is missing, not 1200 x 630,
  not the type declared, over 900 KB (Bluesky's card thumbnail limit is 1,000,000 bytes) or with empty alt words.
- `art/` holds the pieces drawn in CSS and SVG on the site (each study's model stage, each notebook's binding), photographed once by `paint.mjs`
  (`node packages/site-tools/share/paint.mjs <apex dist> <notebooks dist>`; needs Chromium). Run it for a new study or a new binding; without it the page gets its section's picture.
- `sheet.mjs` makes a contact sheet of a build's pictures: `node packages/site-tools/share/sheet.mjs out.jpg 350 4 sites/*/dist`.

## The newspaper (`/paper/`)

A page under `/paper/` on the apex gets the `paper` kind: the rooms' damask, the music stand, its own name from its `<h1>` or title, one file per page.
Nothing has to be called. To draw the issues differently change `K.paper` (or add a branch for `a === "paper"`) in `rules.mjs`; a function in that file
that returns `{ key, bg, layers, name, kicker, alt }` is all a rule is.
