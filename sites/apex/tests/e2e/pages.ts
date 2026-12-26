import { readdirSync, readFileSync } from "node:fs";
import { parse } from "yaml";
import type { Study } from "../../src/lib/research";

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
  { name: "credits", path: "/credits/", status: 200 },
  // the opera house (src/pages/opera/[...house].astro); the play page is the player's, in its own spec
  { name: "opera house", path: "/opera/", status: 200, visual: false },
  ...researchPages(),
  // a drawn page, not a study (weather-map.spec.ts tests it)
  { name: "research page (weather map)", path: "/research/weather-map/", status: 200, script: true },
  // the first play of the opera house (opera.spec.ts tests it); the stage is a picture of the set until Begin, so it has no baseline of its own
  { name: "opera (put out by his own hand)", path: "/opera/put-out-by-his-own-hand/", status: 200, script: true, visual: false },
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

/** The research room: the index and one page per study file in src/content/research/, so a new study is tested without editing a list. */
export function researchStudies() {
  const dir = new URL("../../src/content/research/", import.meta.url);
  return readdirSync(dir).filter((f) => f.endsWith(".yaml")).sort().map((f) => ({
    slug: f.replace(/\.yaml$/, "").replace(/^\d+-/, ""),
    study: parse(readFileSync(new URL(f, dir), "utf8")) as Study,
  }));
}
function researchPages(): PageCase[] {
  return [
    { name: "research", path: "/research/", status: 200 },
    ...researchStudies().map(({ slug, study }) => ({ name: `research study ${study.n}`, path: `/research/${slug}/`, status: 200 })),
  ];
}
