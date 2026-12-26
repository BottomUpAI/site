// Where the weather map reads today's sheet from: the one place in the site that names it. The feed (a timer on our own host,
// tools/feed in the prototype) writes today.json and feed-status.json there, on this site's own origin; the CSP lets the page
// fetch nothing else. With no file there the page draws the saved day it ships with. The browser never asks a weather service.
export const FEED = "/research/weather-map/data/";
