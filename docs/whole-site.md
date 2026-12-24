# The chart-room look (`LOOK=chart`)

A build switch, off unless `LOOK` is exactly `chart`. With it off nothing changes: the stylesheet file is emitted but no page references it, there is no `/builds/` route, no footer and no builds band. With it on:

- `packages/ui/src/Base.astro` marks `<html data-look="chart">`, links `styles/chart.css`, renders `SiteFooter.astro` (the map of every room) and swaps the header's items for `chartNav()` (`nav.ts`): the same six on every host, Blog, Wiki, Notebooks, Learning, Builds, About. Learning is left out of the apex's list when the build has no feed, as before.
- `chart.css` is the frame: the masthead, the plates (`.day-record`, `.lw-plate`, home's days and timeline), the foot. Every rule is scoped by `html[data-look="chart"]`. No green (his), no motion, no new font.
- `sites/apex/src/builds/pages/index.astro` is `/builds/` (injected by `astro.config.mjs` only with the switch), built from `src/data/builds.json`; home's builds band reads the same file.
- `sites/blog/src/components/DayTide.astro` is "the days round this one" under a day or a post.
- `sites/apex/src/styles/learning.css` holds the cyan ramp (design C-1) under the switch, and the phone fix for the subjects table in both looks.

Tests: `LOOK=chart npm run build:fixtures && LOOK=chart npx playwright test` runs the same suites; the tests that name the bands, the header's items and the second header row at 320 px read `LOOK`. Visual baselines are not regenerated: they are rendered in CI's container, and with the switch off they are unchanged.

To turn it on after his yes: set `LOOK=chart` in `build` and `build:production` of all four sites, regenerate the baselines in CI, and merge the links from run `link-graph` into `builds.json` and `nav.ts`. Design, rulings and pictures: `design/whole-site.md` in small-council.
