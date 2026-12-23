// Whether this build has the council page (/council/).
//
// Off unless COUNCIL_PAGE is exactly "1". Unset, empty and every other value
// is off. This is not modelled on LEARNING_FEED (learning-feed.mjs), whose
// empty value means "use the real feed" and so builds the window: an off
// switch has no real value to fall back to. `npm run build:fixtures` (the
// tests, the previews) sets it; `build`, `build:production` and `dev` do not.
//
// A build with it off has no /council/ route and nothing links to it, so the
// page, and the one new reading it draws (`activity.queue.days`), cannot reach
// production before Nathan's yes (design rulings R-2, question Y2). Turning it
// on for production is one change: `COUNCIL_PAGE=1` in `build:production`
// and in `build` (the deploy workflow's dry run), in package.json.
//
// Plain JavaScript so astro.config.mjs can import it too.

/** @returns {boolean} */
export function councilPageOn() {
  return process.env["COUNCIL_PAGE"] === "1";
}

/** The page's file, outside src/pages (Astro builds every file under it). */
export const COUNCIL_PAGE_FILE = "./src/council/pages/index.astro";
