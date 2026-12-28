import { readdirSync, readFileSync } from "node:fs";
import { parse } from "yaml";
import type { Study } from "../../src/lib/research";
import { pieces } from "../../src/lib/opera";
import { editions } from "../../src/paper/gate.mjs";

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
  ...researchPages(),
  // a drawn page, not a study (weather-map.spec.ts tests it)
  { name: "research page (weather map)", path: "/research/weather-map/", status: 200, script: true },
  // the opera house (src/pages/opera/[...house].astro) and its plays, read from the pieces the door lets in (see operaPages)
  ...operaPages(),
  ...paperPages(),
  // the Wardian Case and its crystals and slime mould (wardian.spec.ts and slime-mould.spec.ts test them)
  { name: "wardian case", path: "/wardian-case/", status: 200 },
  { name: "wardian case (crystals)", path: "/wardian-case/crystals/", status: 200, script: true },
  { name: "wardian case (slime mould)", path: "/wardian-case/slime-mould/", status: 200, script: true },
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
  { name: "agent page (cartulary)", path: "/agents/cartulary/", status: 200, script: true },
  { name: "agent page (stet)", path: "/agents/stet/", status: 200, script: true },
  { name: "agent page (sightline)", path: "/agents/sightline/", status: 200, script: true },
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

/** The opera house and one page per piece the door lets in (src/opera/gate.mjs), so a piece added or withdrawn needs no edit here. Neither has a
 *  baseline: the house is tested by opera-house.test.ts and a11y, a play's stage is a picture of the set until Begin (opera.spec.ts tests it). */
export function operaPages(): PageCase[] {
  const all = pieces();
  if (all.length === 0) return [];
  return [
    { name: "opera house", path: "/opera/", status: 200, visual: false },
    ...all.map((p) => ({ name: `opera (${p.record.title.toLowerCase()})`, path: `/opera/${p.slug}/`, status: 200, script: true, visual: false })),
  ];
}
/** The Fog Bell: its latest number, each number at its own address, and the back numbers when there are two (src/paper/gate.mjs; the fixtures build has two, playwright.config.ts).
 *  No baselines here: the pictures are made in CI's container with the others. */
export function paperPages(): PageCase[] {
  const all = editions();
  if (all.length === 0) return [];
  return [
    { name: "paper", path: "/paper/", status: 200 },
    ...all.map((e) => ({ name: `paper (${e.date})`, path: `/paper/${e.date}/`, status: 200, visual: false })),
    ...(all.length > 1 ? [{ name: "paper (back numbers)", path: "/paper/back/", status: 200, visual: false }] : []),
  ];
}
/** The address of each play (the pieces' pages). */
export const PLAYS = pieces().map((p) => `/opera/${p.slug}/`);
