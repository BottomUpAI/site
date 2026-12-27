// The weather map in the research room: what the index and the page's head say about it. The page itself (page.html, page.css,
// page.js, day.json, geo.json, still.json) is made by tools/weather-map/ingest.mjs from the finished single-file page; nothing in
// those is written here. These words are the agents' (◆), written for this page; tests/unit/weather-map.test.ts holds their
// numbers to the page's own.
export const PIECE = {
  slug: "weather-map",
  kind: "A drawn page",
  date: new Date("2026-12-25T00:00:00Z"),
  title: "Weather map: Christmas 2026 as the Signal Service would have printed it",
  short: "The Weather Map",
  // the wall's one line on what it is (its tooltip)
  tip: "Christmas 2026 across the United States, drawn like a government weather map of 1886.",
  line: "The United States' weather at Christmas 2026, drawn by code from real station reports in the manner of the Signal Service's map of 15 January 1886: six sheets, eight hours apart, with isobars, winds, a synopsis and the table of stations.",
  description: "Christmas 2026 across the United States, drawn in the manner of the Signal Service's weather map of 15 January 1886, from real station reports.",
};
