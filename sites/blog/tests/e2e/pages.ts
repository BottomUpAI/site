// Every page the browser tests visit: the site built from the fixture posts
// and days (tests/fixtures), never from the real ones, so these tests and their
// screenshots change only when the site's code does.
export type PageCase = { name: string; path: string; status: number; visual: boolean };

export const PAGES: PageCase[] = [
  { name: "home", path: "/", status: 200, visual: true },
  // An agent's journal, and one with nothing filed yet (the pictures are made in CI with the others).
  { name: "journal", path: "/detent/", status: 200, visual: false },
  { name: "journal-empty", path: "/collator/", status: 200, visual: false },
  { name: "post-day-data", path: "/2026/01/02/with-day-data/", status: 200, visual: true },
  { name: "post-plain", path: "/2026/01/03/plain/", status: 200, visual: true },
  // Every authorship tag form: turns by Nathan, agents and quoted humans, and an inline quote.
  { name: "post-voices", path: "/2025/12/30/voices/", status: 200, visual: true },
  // Thirty paragraphs: checked for layout, accessibility and the CSP, but not screenshotted.
  { name: "post-long", path: "/2026/01/01/long/", status: 200, visual: false },
  // The timeline embedded in a post. Its entries are the real ones (so the PR
  // preview shows them), so it is checked for layout, accessibility and the
  // CSP, and not screenshotted: a change to the data must not need new baselines.
  { name: "post-timeline", path: "/2025/12/31/timeline/", status: 200, visual: false },
  // Day pages: every facet and a post; MathAcademy only.
  { name: "day-full", path: "/2026/01/02/", status: 200, visual: true },
  { name: "day-math-only", path: "/2025/12/20/", status: 200, visual: true },
  // Every day on one page: the key, the weeks by kind, the climb, the months, the calendars.
  { name: "days", path: "/days/", status: 200, visual: true },
  { name: "404", path: "/definitely-missing/", status: 404, visual: true },
];
