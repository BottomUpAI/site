// SIGHTLINE (the dramaturge): a seat in the house with a poor view. Each paper card on the stage is an entry: lit when it has been
// read and checked from here, dark when it has not. The pillar takes the side of the stage; the two dotted lines are all the seat sees.
import { type HeroSpec, type Kit, type Reading, num, units } from "./common";

function draw(K: Kit, r: Reading) {
  const { n, lit } = units(r, 8, 12);
  const x0 = 196, x1 = 504, step = (x1 - x0) / n, cw = Math.min(38, step - 8), ch = cw * 1.5, fy = 338;
  let cards = "";
  for (let i = 0; i < n; i++) {
    const cx = x0 + step * (i + 0.5);
    cards += i < lit
      ? `<circle cx="${num(cx)}" cy="${fy - ch / 2}" r="${num(cw * 1.5)}" fill="${K.rad([[0, "halo", 1], [1, "halo", 0]])}" class="h-halo"/><rect x="${num(cx - cw / 2)}" y="${num(fy - ch)}" width="${num(cw)}" height="${num(ch)}" rx="2" class="hf-lit hk-lit-edge" stroke-width="3"/>`
      : `<rect x="${num(cx - cw / 2)}" y="${num(fy - ch)}" width="${num(cw)}" height="${num(ch)}" rx="2" class="hf-unlit hk-unlit-edge" stroke-width="3"/>`;
  }
  const dark = K.lin([[0, "f-hi"], [1, "f-lo"]]);
  const floor = K.lin([[0, "o-mid"], [1, "o-lo"]]);
  const stone = K.lin([[0, "m-hi"], [0.5, "m-mid"], [1, "m-lo"]], 'x1="0" y1="0" x2="1" y2="0"');
  const velvet = K.lin([[0, "e-hi"], [0.5, "e-mid"], [1, "e-lo"]]);
  const brass = K.lin([[0, "a-hi"], [0.5, "a-mid"], [1, "a-lo"]]);
  const arch = "M110 360V160C110 108 190 84 310 84S510 108 510 160V360Z";
  const body = `<path d="${arch}" fill="${dark}" class="hk-o-edge" stroke-width="4"/>
<path d="M110 338H510V360H110Z" fill="${floor}"/><path d="M110 338H510" class="hk-o-hi" fill="none" stroke-width="2"/>
${cards}
<path d="M300 468L${num(x0 + step / 2 - cw / 2)} ${num(fy - ch)}M300 468L${num(x1 - step / 2 + cw / 2)} ${num(fy - ch)}" class="hk-hatch" fill="none" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round"/>
<rect x="40" y="404" width="520" height="12" rx="4" fill="${brass}" class="hk-a-edge" stroke-width="2.5"/>
<path d="M70 416v54M120 416v54M170 416v54M220 416v54M270 416v54M320 416v54M370 416v54M420 416v54M470 416v54M520 416v54" class="hk-a-edge" fill="none" stroke-width="6" stroke-linecap="round"/>
<path d="M64 60h96l10 410H54Z" class="h-cast" filter="${K.blur(9)}" transform="translate(12 6)"/>
<path d="M64 60h96l10 410H54Z" fill="${stone}" class="hk-m-lo" stroke-width="3"/><path d="M54 60h116M44 468h136" class="hk-m-lo" fill="none" stroke-width="12" stroke-linecap="round"/>
<circle cx="190" cy="230" r="60" fill="${K.rad([[0, "halo", 1], [1, "halo", 0]])}" class="h-halo"/><rect x="170" y="236" width="9" height="28" rx="3" fill="${brass}" class="hk-a-edge" stroke-width="2"/><ellipse cx="174" cy="226" rx="10" ry="13" class="hf-lit"/>
<path d="M60 560V500C60 478 80 470 110 470H490C520 470 540 478 540 500V560Z" fill="${velvet}" class="hk-e-edge" stroke-width="3"/>
<path d="M60 500H540" class="hk-e-edge" fill="none" stroke-width="2.5"/>
<circle cx="170" cy="522" r="5" class="hf-e-edge"/><circle cx="300" cy="522" r="5" class="hf-e-edge"/><circle cx="430" cy="522" r="5" class="hf-e-edge"/>`;
  const left = (r.of ?? 0) - (r.value ?? 0);
  const word = left === 0 ? "all read" : r.value === 0 ? "none read yet" : `${left} not yet read`;
  return { body, word };
}

export const sightline: HeroSpec = {
  handle: "sightline", name: "Sightline", office: "the dramaturge", caption: "Entries read", label: "ENTRIES",
  means: "Each card on the stage is an entry. A lit card has been read and checked from the seat; a dark one has not.",
  cap: 12, dflt: 8, draw,
};
