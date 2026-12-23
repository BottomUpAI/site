# CI notes for the council page

- **Visual baselines.** `/council/` is in `tests/e2e/pages.ts` with `visual: false`, so `visual.spec.ts` skips it: its baselines have to be rendered in CI's container. To add them, run the repo's baseline job (`npm run baselines` in `sites/apex`, in the Playwright container), remove `visual: false` from the `council` entry, and commit the four `council-{light,dark}-{desktop,phone}.png` images. Until then the other pages' baselines are untouched.
- **Existing baselines.** Nothing that appears on home, about, timeline or the 404 changed. The top navigation has no Council link (see below). Home, about, timeline and 404, in both schemes at 1280 and 375 px, were screenshotted before and after the earlier branch and were byte-identical; this branch's changes to home are listed in its pull request.
- **Off by default.** The page exists only when `COUNCIL_PAGE=1` (`build:fixtures`, the previews). Every production, plain or dry-run build leaves it out, so the browser tests and the previews have it and the live site does not.
- **Nav link.** Left out on purpose (R-3: no header link; the word `council` in home's band is the link once the page is on): the apex layout has its own `NAV`, so a link is possible, but every apex page's baseline would change. Adding `{ label: "Council", href: "/council/" }` to `NAV` in `sites/apex/src/layouts/Base.astro` is the whole change, plus regenerating the apex baselines.
- **Budgets.** `sites/apex/budgets.json` has an override for `council/index.html`: 16 KB of script (the default is 0).
- **Contract.** `activity.queue.days` is parity rule 21. The Python gate must accept it and refuse the five `bad/queue-days-*.json` fixtures. The collector writes it oldest first, ending with today's New York day.
- **Pictures.** `docs/live-insight/screenshots/` is written by `docs/live-insight/council-shots.mjs`; it is not part of CI.
- **Not run here.** lychee is not installed, so the offline link check did not run.
