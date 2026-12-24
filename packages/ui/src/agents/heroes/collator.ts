// COLLATOR (the Library): a reading lens over a page. Each line in the glass is a claim: solid when it has been checked
// against its source, a dashed outline when it has not.
import { type HeroSpec, type Kit, type Reading, num, units } from "./common";

function draw(K: Kit, r: Reading) {
  const { n, lit: solid } = units(r, 9, 14);
  const cx = 246, cy = 286, Rg = 168;
  const un = new Set<number>();
  const k = n - solid;
  for (let i = 0; i < k; i++) un.add(Math.min(n - 1, Math.max(0, Math.round(((i + 1) * n) / (k + 1)) - 1)));
  if (k === 1) { un.clear(); un.add(n - 1); }
  for (let i = n - 1; un.size < k && i >= 0; i--) un.add(i);
  const sp = Math.min(32, 250 / Math.max(1, n - 1)), y0 = cy - (sp * (n - 1)) / 2, lh = Math.min(20, sp * 0.62);
  const widths = [0.96, 0.78, 0.9, 0.7, 0.96, 0.84, 0.74, 0.92, 0.8, 0.88, 0.72, 0.94, 0.8, 0.86];
  let rows = "";
  for (let i = 0; i < n; i++) {
    const y = y0 + i * sp, x0 = cx - 120, w = 240 * widths[i % widths.length]!;
    rows += un.has(i)
      ? `<rect x="${x0 + 1.5}" y="${num(y - lh / 2 + 1.5)}" width="${num(w - 3)}" height="${num(lh - 3)}" rx="${num(lh / 2)}" class="h-unchecked"/>`
      : `<rect x="${x0}" y="${num(y - lh / 2)}" width="${num(w)}" height="${lh}" rx="${num(lh / 2)}" class="hf-carve"/>`;
  }
  const hl0 = Rg + 22, hl1 = hl0 + 150, ang = 45;
  const paper = K.lin([[0, "sky-top"], [1, "sky-bot"]], 'x1="0.1" y1="0" x2="0.4" y2="1"');
  const glass = K.rad([[0, "sky-top"], [0.75, "sky-top"], [1, "sky-bot"]], 'cx="0.45" cy="0.4" r="0.7"');
  const ring = K.lin([[0, "m-hi"], [0.45, "m-mid"], [1, "m-lo"]], 'x1="0.1" y1="0" x2="0.9" y2="1"');
  const handle = K.lin([[0, "o-hi"], [0.4, "o-mid"], [1, "o-lo"]]);
  const ferrule = K.lin([[0, "a-hi"], [0.5, "a-mid"], [1, "a-lo"]]);
  const shade = K.rad([[0.7, "f-lo", 0], [1, "f-lo", 0.35]]);
  const lens = K.clip(`<circle cx="${cx}" cy="${cy}" r="${Rg - 2}"/>`);
  const hrect = `x="${cx + hl0 - 4}" y="${cy - 16}" width="${hl1 - hl0 + 4}" height="32" rx="13"`;
  const body = `<rect x="72" y="62" width="440" height="476" rx="5" class="h-cast" filter="${K.blur(9)}" transform="translate(0 10)"/>
<rect x="72" y="62" width="440" height="476" rx="5" fill="${paper}" class="hk-o-lo" stroke-width="2"/>
<circle cx="${cx + 8}" cy="${cy + 14}" r="${Rg + 26}" class="h-cast" filter="${K.blur(9)}"/>
<g transform="rotate(${ang} ${cx} ${cy})"><rect ${hrect} class="h-cast" filter="${K.blur(3)}" transform="translate(0 8)"/><rect ${hrect} fill="${handle}" class="hk-o-edge" stroke-width="3"/><rect x="${cx + hl0 - 10}" y="${cy - 14}" width="32" height="28" rx="5" fill="${ferrule}" class="hk-a-edge" stroke-width="2.5"/></g>
<circle cx="${cx}" cy="${cy}" r="${Rg + 24}" fill="${ring}" class="h-bezel" stroke-width="3"/><circle cx="${cx}" cy="${cy}" r="${Rg + 6}" class="hf-m-lo"/>
<circle cx="${cx}" cy="${cy}" r="${Rg - 2}" fill="${glass}"/>
<g clip-path="${lens}">${rows}<circle cx="${cx}" cy="${cy}" r="${Rg}" fill="${shade}"/></g>
<circle cx="${cx}" cy="${cy}" r="${Rg - 2}" fill="none" class="hk-m-lo" stroke-width="2.5"/>`;
  const missArt = `<circle cx="${cx}" cy="${cy}" r="${Rg}" class="h-miss"/><g transform="rotate(${ang} ${cx} ${cy})"><rect x="${cx + hl0}" y="${cy - 16}" width="${hl1 - hl0}" height="32" rx="13" class="h-miss"/></g>`;
  const left = (r.of ?? 0) - (r.value ?? 0);
  const word = left === 0 ? "all checked" : r.value === 0 ? "none checked yet" : `${left} unverified`;
  return { body, missArt, word };
}

export const collator: HeroSpec = {
  handle: "collator", name: "Collator", office: "the Library", caption: "Claims checked", label: "CLAIMS",
  means: "Each line in the glass is a claim. A solid line has been checked against its source; a dashed outline has not.",
  cap: 14, dflt: 9, draw,
};
