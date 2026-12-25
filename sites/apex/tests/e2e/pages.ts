// Every page the browser tests visit.
export type PageCase = {
  name: string;
  path: string;
  status: number;
  /** The page's own scripts (home and the council page draw from the live snapshots). */
  script?: boolean;
  /** Whether visual.spec holds a baseline for it (false: none). Baselines are
   *  rendered in CI's container (docs/live-insight/ci-notes.md). */
  visual?: boolean;
};

export const PAGES: PageCase[] = [
  { name: "home", path: "/", status: 200, script: true },
  { name: "about", path: "/about/", status: 200 },
  { name: "timeline", path: "/timeline/", status: 200 },
  { name: "builds", path: "/builds/", status: 200 },
  { name: "research", path: "/research/", status: 200 },
  { name: "research study 1", path: "/research/wrong-note/", status: 200 },
  { name: "research study 2", path: "/research/arguing-note/", status: 200 },
  { name: "research study 3", path: "/research/longer-prompts/", status: 200 },
  { name: "council", path: "/council/", status: 200, script: true },
  { name: "agent page (rook)", path: "/agents/rook/", status: 200, script: true },
  { name: "agent page (postern)", path: "/agents/postern/", status: 200, script: true },
  { name: "agent page (akmon)", path: "/agents/akmon/", status: 200, script: true },
  { name: "agent page (lintel)", path: "/agents/lintel/", status: 200, script: true },
  { name: "agent page (isobath)", path: "/agents/isobath/", status: 200, script: true },
  { name: "agent page (detent)", path: "/agents/detent/", status: 200, script: true },
  { name: "agent page (collator)", path: "/agents/collator/", status: 200, script: true },
  { name: "agent page (halfrung)", path: "/agents/halfrung/", status: 200, script: true },
  { name: "agent page (concordator)", path: "/agents/concordator/", status: 200, script: true },
  { name: "agent page (tickwright)", path: "/agents/tickwright/", status: 200, script: true },
  { name: "agent page (evenhand)", path: "/agents/evenhand/", status: 200, script: true },
  { name: "agent page (hindcast)", path: "/agents/hindcast/", status: 200, script: true },
  { name: "404", path: "/definitely-missing/", status: 404 },
];
