// The contract "a new piece is a folder and a record, no code in the page": a Vite plugin that gives the pages and the player a virtual module made ONLY from the
// pieces the door (gate.mjs) lets in. A piece left out contributes no import here, so no chunk, no picture and no string of it reaches dist.
//   virtual:opera              { slug: () => import("virtual:opera/piece/<slug>") }       the player's lazy loaders (nothing is fetched until one is called)
//   virtual:opera/piece/<slug> { scene, art: { name: url } }                              a piece's scene.js and the urls of the files in its art/ (explicit imports, hashed by Vite)
//   virtual:opera/posters      { slug: { narrow, mid, wide } }                            the stills the page shows before Begin (server side only)
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { operaDir, published } from "./gate.mjs";

const PREFIX = "virtual:opera";
const POSTER = /^poster-(narrow|mid|wide)\.webp$/;
const q = JSON.stringify;

/** The files of a piece's art/ folder that are pictures, by name without the extension. */
const artOf = (dir) => (existsSync(join(dir, "art")) ? readdirSync(join(dir, "art")).filter((f) => f.endsWith(".webp")).sort() : []);

export const loadersModule = (pieces) => `export default {${pieces.map((p) => `${q(p.slug)}:()=>import(${q(`${PREFIX}/piece/${p.slug}`)})`).join(",")}};\n`;
export function pieceModule(piece) {
  const art = artOf(piece.dir);
  return `import scene from ${q(join(piece.dir, "scene.js"))};\n${art.map((f, i) => `import a${i} from ${q(join(piece.dir, "art", f) + "?url")};`).join("\n")}\nexport default { scene, art: {${art.map((f, i) => `${q(f.slice(0, -5))}:a${i}`).join(",")}} };\n`;
}
export function postersModule(pieces) {
  const some = pieces.map((p) => ({ p, files: existsSync(p.dir) ? readdirSync(p.dir).filter((f) => POSTER.test(f)).sort() : [] }));
  let n = 0, imports = "";
  const body = some.map(({ p, files }) => `${q(p.slug)}:{${files.map((f) => { imports += `import u${n} from ${q(join(p.dir, f) + "?url")};\n`; return `${q(POSTER.exec(f)[1])}:u${n++}`; }).join(",")}}`).join(",");
  return `${imports}export default {${body}};\n`;
}

/** @param {{ dir?: () => string }} [o] */
export function operaPlugin(o = {}) {
  const dir = o.dir ?? operaDir;
  const pieces = () => published(dir());
  return {
    name: "opera-pieces",
    resolveId: (id) => (id === PREFIX || id.startsWith(PREFIX + "/") ? "\0" + id : undefined),
    load(id) {
      if (!id.startsWith("\0" + PREFIX)) return undefined;
      const what = id.slice(PREFIX.length + 2);
      if (what === "") return loadersModule(pieces());
      if (what === "posters") return postersModule(pieces());
      if (what.startsWith("piece/")) {
        const piece = pieces().find((p) => p.slug === what.slice(6));
        if (!piece) throw new Error(`opera: "${what.slice(6)}" is not a published piece`);
        return pieceModule(piece);
      }
      return undefined;
    },
  };
}
