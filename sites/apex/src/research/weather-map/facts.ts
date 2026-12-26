// Where every number on the weather map's page comes from. tests/unit/weather-map.test.ts reads the page's words (the page's own
// paragraphs, the still's description, piece.ts) and holds every number in them to one of these lists. The prototype's notes are
// in a private repository: with WEATHER_MAP_SOURCES naming its folder, each quote is found word for word in them.
export const WEATHER_MAP_FACTS = {
  // Copied word for word from the prototype's README.md, STUDY.md and its feed timer (whitespace and ** bold aside).
  quotes: [
    "The U.S. weather map of 15 January 1886",
    "from the last 48 hours of real station observations",
    "Isobars every 0.1 inch and isotherms every 10 degrees are our own Barnes analysis of the station values",
    "Six sheets, one every eight hours back from the newest observation",
    "2026-12-26 00Z, mean difference 1.35 hPa (0.040 in.), RMS 1.75, ours 0.8 hPa higher; held-out hour 2026-12-25 12Z, 1.38 / 1.88 / 0.8. That is about 0.4 of an isobar interval.",
    "Where the sheet draws lines (within about 210 km of a station)",
    "The cautionary square at an arrow's tail is drawn for a coastal or lake station whose own wind is 25 knots or more",
    "Its hours were 7 a.m., 3 p.m. and 11 p.m.",
    "Columns: Barometer Change in 8 (or 9) hrs; Mean A.M. Temp. for the month; Thermometer Change in 24 hrs; Dew point",
    "OnCalendar=*-*-* 01,09,17:40:00 UTC",
    "export const FRESH_STALE_H = 10; // a sheet is due every 8 hours, read 40 minutes after its hour",
    "The \"Indications\" are the service's own forecast text for twelve cities, verbatim, on the newest sheet only",
  ],
  // Phrases the page works out from its own data (day.json, still.json); the test computes each one again.
  data: [
    "25 December 2026",
  ],
  // The page's own reckoning from the quotes above, said as such on the page.
  rules: [
    // 8 hours between sheets and 40 minutes from the hour to the reading: 8 h 40 min, said as about nine hours
    "at most about nine hours old",
  ],
  unsourced: [] as string[],
};
