// Every page the browser tests visit: the site built from the fixture pages
// (tests/fixtures/pages), never from the real ones, so these tests and their
// screenshots change only when the site's code does.
export type PageCase = { name: string; path: string; status: number; visual: boolean };

export const PAGES: PageCase[] = [
  { name: "home", path: "/", status: 200, visual: true },
  { name: "page-long", path: "/long/", status: 200, visual: true },
  { name: "page-short", path: "/short/", status: 200, visual: true },
  { name: "page-described", path: "/described/", status: 200, visual: false },
  // A removed page's old address: the short page that sends the reader to the front.
  { name: "moved", path: "/mathematics/", status: 200, visual: false },
  { name: "404", path: "/definitely-missing/", status: 404, visual: true },
];
