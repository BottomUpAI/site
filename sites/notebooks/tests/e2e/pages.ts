// Every page the browser tests visit: the site built from the fixture
// notebooks (tests/fixtures/notebooks), never from the real ones, so these
// tests and their screenshots change only when the site's code does.
export type PageCase = { name: string; path: string; status: number; visual: boolean };

export const PAGES: PageCase[] = [
  { name: "home", path: "/", status: 200, visual: true },
  { name: "all", path: "/all/", status: 200, visual: true },
  { name: "subject", path: "/basics/", status: 200, visual: true },
  { name: "notebook-markdown", path: "/basics/00-markdown/", status: 200, visual: true },
  { name: "notebook-outputs", path: "/basics/01-outputs/", status: 200, visual: true },
  { name: "notebook-rough-edges", path: "/basics/02-rough-edges/", status: 200, visual: true },
  { name: "notebook-third-party", path: "/borrowed/tutorial/", status: 200, visual: true },
  // 150 cells: checked for layout, accessibility and the CSP, but not screenshotted.
  { name: "notebook-long", path: "/long-form/00-long/", status: 200, visual: false },
  { name: "404", path: "/definitely-missing/", status: 404, visual: true },
];
