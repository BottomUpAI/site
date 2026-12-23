// Every page the browser tests visit.
export type PageCase = {
  name: string;
  path: string;
  status: number;
  /** The page's own scripts (home and the council page draw from the live snapshots). */
  script?: boolean;
  /** Whether visual.spec holds a baseline for it. A new page's baseline has to be
   *  rendered in CI's container (docs/live-insight/ci-notes.md), so council is off
   *  until it is committed. */
  visual?: boolean;
};

export const PAGES: PageCase[] = [
  { name: "home", path: "/", status: 200, script: true },
  { name: "about", path: "/about/", status: 200 },
  { name: "timeline", path: "/timeline/", status: 200 },
  { name: "council", path: "/council/", status: 200, script: true, visual: false },
  { name: "404", path: "/definitely-missing/", status: 404 },
];
