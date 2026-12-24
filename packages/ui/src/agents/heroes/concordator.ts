// CONCORDATOR (the Master of Laws): the open ledger. One tab down the margins for each entry filed under the wrong
// heading; a solid amber tab is an entry that has been moved, an outline is one that has not.
import { type HeroSpec, type Kit, type Reading, num, units } from "./common";

function draw(K: Kit, r: Reading) {
  const { n, lit } = units(r, 27, 30);
  const G = "translate(300 300) scale(.9) translate(-300 -295)";
  const lp = "M58 78Q178 66 298 92V548Q178 530 58 544Z", rp = "M542 78Q422 66 302 92V548Q422 530 542 544Z";
  const pageG = (side: "L" | "R") => K.lin([[0, "sky-top"], [0.7, "sky-top"], [1, "page-shade"]], side === "L" ? 'x1="0" y1="0" x2="1" y2="0"' : 'x1="1" y1="0" x2="0" y2="0"');
  const book = `<rect x="34" y="40" width="532" height="490" rx="16" class="h-cast" filter="${K.blur(9)}" transform="translate(0 14)"/>
  <rect x="34" y="40" width="532" height="490" rx="16" fill="${K.lin([[0, "m-hi"], [0.5, "m-mid"], [1, "m-lo"]], 'x1="0.1" y1="0" x2="0.4" y2="1"')}"/><rect x="34" y="40" width="532" height="490" rx="16" class="h-bezel" fill="none" stroke-width="2"/>
  <path d="${lp}" transform="translate(-4 5)" class="hf-page-edge"/><path d="${rp}" transform="translate(4 5)" class="hf-page-edge"/>
  <path d="${lp}" fill="${pageG("L")}"/><path d="${rp}" fill="${pageG("R")}"/>`;
  const nl = Math.ceil(n / 2), nr = n - nl;
  const side = (rows: number, idx0: number, left: boolean) => {
    let out = "";
    const pitch = Math.min(31, (488 - 118) / Math.max(1, rows - 1)), th = Math.min(21, pitch * 0.72);
    for (let i = 0; i < rows; i++) {
      const y = 122 + i * pitch, on = idx0 + i < lit, x = left ? 62 : 508;
      out += `<rect x="${x}" y="${num(y - th / 2)}" width="34" height="${num(th)}" rx="4" ${on ? 'class="hf-now hk-gold-lo" stroke-width="2"' : 'class="hk-m-lo" fill="none" stroke-width="2.4"'}/>`
        + `<path d="M${left ? 108 : 336} ${num(y + th / 2)}H${left ? 266 : 494}" class="hk-h2o-lo" stroke-width="1.4" opacity=".4"/>`;
    }
    return out;
  };
  const tabs = side(nl, 0, true) + side(nr, nl, false);
  const gutter = `<rect x="262" y="90" width="38" height="458" fill="${K.lin([[0, "ring", 0], [1, "ring", 0.28]], 'x1="0" y1="0" x2="1" y2="0"')}"/><rect x="300" y="90" width="38" height="458" fill="${K.lin([[0, "ring", 0.28], [1, "ring", 0]], 'x1="0" y1="0" x2="1" y2="0"')}"/>`;
  const body = `<g transform="${G}">${book}${tabs}${gutter}</g>`;
  const missArt = `<g transform="${G}"><path d="${lp}" class="h-miss"/><path d="${rp}" class="h-miss"/></g>`;
  const word = r.value === 0 ? "none moved yet" : r.value === r.of ? "all moved" : "moved so far";
  return { body, missArt, word };
}

export const concordator: HeroSpec = {
  handle: "concordator", name: "Concordator", office: "the Master of Laws", caption: "Entries moved", label: "ENTRIES",
  means: "One tab down the margins of the ledger for each entry filed under the wrong heading. A solid amber tab is an entry that has been moved; an outline is one still to move.",
  cap: 30, dflt: 27, draw,
};
