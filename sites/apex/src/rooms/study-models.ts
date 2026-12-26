// The model room's small models: each study's object, drawn as the Builds wall's research case draws it, by the same functions
// (render.js specOf, art-papers.js, art-specimens*.js) from the same data (loadWallThings): one source, no copy. A study whose
// object is not drawn gets the case's own sealed folio, so a new study needs its YAML file and nothing else.
// `defs` is the shared sprite (gradients, patterns, lettering) that every drawing on the page refers to, written once.
import { loadWallThings } from "../lib/wall-things.ts";
import { buildX, drawnLarge, FONTS, specOf, studyOf } from "../wall/render.js";
import { plan } from "../wall/logic.js";
import { ART as WALL_ART, glyphDefs, resetUid, takeShared, useGlyphs as useGlyphsJs } from "../wall/core.js";

// the wall's plain-JS kit, typed as far as this file uses it
type Art = { view: [number, number]; draw: (t: unknown, x: unknown) => string };
const ART = WALL_ART as Record<string, Art> & { "spec-generic": Art };
const useGlyphs = useGlyphsJs as (fonts: unknown, onChar: ((font: string, ch: string) => void) | null) => void;

export type Model = { svg: string };
export type Models = { defs: string; models: Map<string, Model>; pictures: Map<string, string> };

export function studyModels(only?: string): Models {
  const used = new Set<string>(), models = new Map<string, Model>(), pictures = new Map<string, string>(), X = buildX(Date.now()); // as the wall's page does
  let symbols = "";
  useGlyphs(FONTS, (font: string, ch: string) => used.add(font + ch));
  resetUid("rm");
  const wall = loadWallThings();
  for (const t of wall.things) if (t.kind === "piece" && typeof t.facts["picture"] === "string") pictures.set(t.id.replace(/^piece-/, ""), t.facts["picture"]);
  // the case's own choice, by its own function: the large drawing for the newest few that have one, else the named object, else the chart's, else the folio
  const studies = plan(wall).studies, large = new Set(drawnLarge(studies));
  for (const t of studies) {
    const slug = studyOf(t);
    if (only && slug !== only) continue;
    let A = ART[large.has(t) ? `paper-${slug}` : specOf(t)] ?? ART["spec-generic"], body: string;
    try { body = A.draw(t, X); } catch { A = ART["spec-generic"]; body = A.draw(t, X); }
    // no filters in the room: the paper grain (feTurbulence) goes, the drawing's own paint stays
    body = body.replace(/<filter\b[\s\S]*?<\/filter>/g, "").replace(/ filter="url\(#[^)]*\)"/g, "");
    const [w, h] = A.view;
    symbols += `<symbol id="rm-${slug}" viewBox="0 0 ${w} ${h}">${body}</symbol>`;
    models.set(slug, { svg: `<svg class="rm-art" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true" focusable="false"><use href="#rm-${slug}"/></svg>` });
  }
  const defs = `<svg class="rm-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>${glyphDefs(used)}${takeShared()}${symbols}</defs></svg>`;
  useGlyphs(FONTS, null);
  return { defs, models, pictures };
}
