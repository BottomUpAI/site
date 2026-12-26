// The model room's small models: each study's object, drawn as the Builds wall's research case draws it, by the same functions
// (render.js specOf, art-papers.js, art-specimens*.js) from the same data (loadWallThings): one source, no copy. A study whose
// object is not drawn gets the case's own sealed folio, so a new study needs its YAML file and nothing else.
// `defs` is the shared sprite (gradients, patterns, lettering) that every drawing on the page refers to, written once.
import { loadWallThings } from "../lib/wall-things.ts";
import { buildX, FONTS, specOf, studyOf } from "../wall/render.js";
import { ART, glyphDefs, resetUid, takeShared, useGlyphs } from "../wall/core.js";

export type Model = { svg: string; wide: boolean };
export type Models = { defs: string; models: Map<string, Model>; pictures: Map<string, string> };

// the case's own choice: the study's large drawing if it has one, else its named object, else its chart's, else the folio
const artFor = (slug: string, t: Parameters<typeof specOf>[0]): string => (ART[`paper-${slug}`] ? `paper-${slug}` : specOf(t));

export function studyModels(only?: string): Models {
  const used = new Set<string>(), models = new Map<string, Model>(), pictures = new Map<string, string>(), X = buildX(Date.now());
  let symbols = "";
  useGlyphs(FONTS, (font: string, ch: string) => used.add(font + ch));
  resetUid("rm");
  for (const t of loadWallThings().things) {
    if (t.kind === "piece") { const pic = t.facts["picture"]; if (typeof pic === "string") pictures.set(t.id.replace(/^piece-/, ""), pic); continue; }
    if (t.kind !== "paper") continue;
    const slug = studyOf(t);
    if (only && slug !== only) continue;
    let A = ART[artFor(slug, t)];
    let body: string;
    // a drawing that fails gives way to the folio, in the folio's own frame (not the failed drawing's: a wide paper's would stretch it)
    try { body = A.draw(t, X); } catch { A = ART["spec-generic"]; body = A.draw(t, X); }
    // no filters in the room: the paper grain (feTurbulence) goes, the drawing's own paint stays
    body = body.replace(/<filter\b[\s\S]*?<\/filter>/g, "").replace(/ filter="url\(#[^)]*\)"/g, "");
    const [w, h] = A.view;
    symbols += `<symbol id="rm-${slug}" viewBox="0 0 ${w} ${h}">${body}</symbol>`;
    models.set(slug, { wide: w > 200, svg: `<svg class="rm-art" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true" focusable="false"><use href="#rm-${slug}"/></svg>` });
  }
  const defs = `<svg class="rm-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>${glyphDefs(used)}${takeShared()}${symbols}</defs></svg>`;
  useGlyphs(FONTS, null);
  return { defs, models, pictures };
}
