// Every page the browser tests visit: the site built from the fixture posts
// and days (tests/fixtures), never from the real ones, so these tests and their
// screenshots change only when the site's code does.
export type PageCase = { name: string; path: string; status: number; visual: boolean };

export const PAGES: PageCase[] = [
  { name: "home", path: "/", status: 200, visual: true },
  { name: "post-day-data", path: "/2026/01/02/with-day-data/", status: 200, visual: true },
  { name: "post-plain", path: "/2026/01/03/plain/", status: 200, visual: true },
  // Thirty paragraphs: checked for layout, accessibility and the CSP, but not screenshotted.
  { name: "post-long", path: "/2026/01/01/long/", status: 200, visual: false },
  // Day pages: every facet and a post; MathAcademy only.
  { name: "day-full", path: "/2026/01/02/", status: 200, visual: true },
  { name: "day-math-only", path: "/2025/12/20/", status: 200, visual: true },
  { name: "404", path: "/definitely-missing/", status: 404, visual: true },
];
