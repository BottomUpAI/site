# The chart-room look (`LOOK=chart`)

A build switch, off unless `LOOK` is exactly `chart`. With it off nothing changes (a build without it is checked against the same tree built from `link-graph`: see design/whole-site-2.md in small-council): the stylesheet files are emitted but no page references them, there is no footer, no door plate and no scene, and `/builds/` is #137's plain list. With it on:

- `packages/ui/src/Base.astro` marks `<html data-look="chart">`, links `styles/chart.css`, renders `SiteFooter.astro` (the map of every room) and swaps the header's items for `chartNav()` (`nav.ts`): the same six on every host, Blog, Wiki, Notebooks, Learning, Builds, About. Learning is left out of the apex's list when the build has no feed, as before.
- `chart.css` is the frame: the masthead, the plates (`.day-record`, `.lw-plate`, home's days and timeline), the foot. Every rule is scoped by `html[data-look="chart"]`. No green (his), no motion, no new font.
- `/builds/` exists in every build (the list of public things, PR #137); with the switch the shelf is the ship's hold, each build a brass window with a paper tag (`BuildPorthole.astro`, `styles/builds-chart.css`); home's builds band uses the same component, small.
- Home opens on the scene (`HomeStage.astro`, `styles/stage.css`, `scripts/stage.ts`, `lib/stage.ts`, `styles/scene.css`, `scripts/scene.ts`, `lib/sky.ts`): the small council's ship on a painted stage, played by itself: the real hour of New York in the sky, the agents at work in the portholes, the kraken up only for a real open incident, the wake drawn from the activity feed. `__CHART__` (a `define` in `astro.config.mjs`) keeps the scene's chunk out of a build without the switch.
- `sites/blog/src/components/DayTide.astro` is "the days round this one" under a day or a post.
- `sites/apex/src/styles/learning.css` holds the cyan ramp (design C-1) under the switch, and the phone fix for the subjects table in both looks.

Tests: `LOOK=chart npm run build:fixtures && LOOK=chart npx playwright test` runs the same suites; the tests that name the bands, the header's items and the second header row at 320 px read `LOOK`. Visual baselines are not regenerated: they are rendered in CI's container, and with the switch off they are unchanged.

To turn it on after his yes: set `LOOK=chart` in `build` and `build:production` of all four sites, regenerate the baselines in CI, and merge the links from run `link-graph` into `builds.json` and `nav.ts`. Design, rulings and pictures: `design/whole-site.md` in small-council.
