// Where the weather map reads today's sheet from: the one place in the site that names it. The feed (a timer on our own host)
// writes today.json and feed-status.json; the house's publisher puts them in the site's bucket under live/v1/weather/ (as it does
// the home page's snapshots: infra/live in the council's repository) with a five-minute cache, so they are on this site's own
// origin and the CSP (connect-src 'self') lets the page fetch nothing else. The site's deploy never touches live/. With no file
// there the page draws the saved day it ships with. The browser never asks a weather service.
export const FEED = "/live/v1/weather/";
