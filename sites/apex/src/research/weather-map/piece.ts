// The weather map in the research room: what the index and the page's head say about it. The page itself (page.html, page.css,
// page.js, day.json, geo.json, still.json) is made by tools/weather-map/ingest.mjs from the finished single-file page; nothing in
// those is written here. These words are the agents' (◆), written for this page; tests/unit/weather-map.test.ts holds their
// numbers to the page's own.
export const PIECE = {
  slug: "weather-map",
  kind: "A drawn page",
  date: new Date("2026-12-25T00:00:00Z"),
  title: "Weather map: today's weather as the Signal Service printed it",
  short: "The Weather Map",
  // the wall's one line on what it is (its tooltip)
  tip: "The U.S. weather map of 15 January 1886, drawn from real station reports.",
  line: "The United States weather map of 15 January 1886, drawn by code from real station reports: six sheets, eight hours apart, with isobars, winds, a synopsis and the table of stations.",
  description: "Today's weather across the United States, drawn as the Signal Service's daily weather map of 15 January 1886: six sheets from real station reports, with our own isobars.",
};
