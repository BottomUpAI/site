// HINDCAST (the Greenseer): a lens at dusk with one lamp and one road into the fog, and under it a board of pegs, one for
// each forecast; a peg lights when its forecast resolves, and not before. The dusk is the setting only: the pegs are
// drawn as plainly as any other count, and a count of none is a board of unlit pegs, not a warning.
import { type HeroSpec, type Kit, type Reading, num, units } from "./common";

function draw(K: Kit, r: Reading) {
  const { n, lit } = units(r, 15, 24);
  const outer = "M20 262C100 -2 500 -2 580 262C500 526 100 526 20 262Z";
  const inner = "M50 262C130 38 470 38 550 262C470 486 130 486 50 262Z";
  const cl = K.clip(`<path d="${inner}"/>`);
  const G = "translate(300 300) scale(.84) translate(-300 -352)";
  const frame = `<path d="${outer}" transform="translate(0 12)" class="h-cast" filter="${K.blur(9)}"/>
  <path d="${outer}" fill="${K.lin([[0, "m-hi"], [0.42, "m-mid"], [1, "m-lo"]], 'x1="0.1" y1="0" x2="0.4" y2="1"')}"/><path d="${outer}" class="h-bezel" fill="none" stroke-width="2.5"/>
  <path d="${inner}" class="hf-ring"/>`;
  const lampX = 124, lampY = 318;
  const fogBand = (y: number, h: number, o = 1) => `<rect x="40" y="${y}" width="520" height="${h}" fill="${K.lin([[0, "fog", 0], [0.5, "fog", Math.round(60 * o) / 100], [1, "fog", 0]])}" class="h-fog"/>`;
  const stars = ([[120, 150, 1.8], [190, 190, 1.4], [250, 130, 2], [330, 160, 1.5], [400, 120, 1.9], [470, 170, 1.4], [300, 206, 1.2], [520, 214, 1.5]] as const)
    .map(([x, y, q]) => `<circle cx="${x}" cy="${y}" r="${q}" class="h-star"/>`).join("");
  const road = `<path d="M${lampX + 8} ${lampY + 2}C230 ${lampY - 12} 330 ${lampY - 50} 500 262" fill="none" stroke="${K.lin([[0, "h2o-edge", 1], [1, "h2o-edge", 0.4]], 'gradientUnits="userSpaceOnUse" x1="122" y1="0" x2="500" y2="0"')}" stroke-width="3.4" stroke-dasharray="10 9" stroke-linecap="round"/>`;
  const lamp = `<circle cx="${lampX}" cy="${lampY - 18}" r="110" fill="${K.rad([[0, "halo", 1], [1, "halo", 0]])}" class="h-halo"/>
    <rect x="${lampX - 3}" y="${lampY - 6}" width="6" height="52" class="hf-ring"/>
    <rect x="${lampX - 13}" y="${lampY - 34}" width="26" height="30" rx="7" fill="${K.rad([[0, "lit"], [0.7, "lit"], [1, "lit-edge"]], 'cx="0.5" cy="0.6" r="0.7"')}" class="hk-ring" stroke-width="3"/>`;
  const scene = `<g clip-path="${cl}">
      <rect x="40" y="80" width="520" height="200" fill="${K.lin([[0, "sky-top"], [1, "sky-bot"]])}"/>${stars}
      <path d="M40 272V246C90 228 130 238 170 244S250 222 300 232S400 216 450 228S520 224 560 236V272Z" class="hf-ridge-a"/>${fogBand(226, 58)}
      <path d="M40 290V262C100 248 160 270 220 266S330 246 400 260S500 254 560 264V290Z" class="hf-ridge-b"/>${fogBand(252, 46, 0.8)}
      <rect x="40" y="276" width="520" height="190" fill="${K.lin([[0, "ground-hi"], [1, "ground-lo"]])}"/>
      ${road}
      <path d="M40 470V350C70 328 130 322 190 344C230 360 260 394 310 470Z" class="hf-ridge-c"/>
      ${lamp}</g>
      <path d="${inner}" class="h-glass" fill="none" stroke-width="2"/>`;
  // the pegs sit in a board of rows of five (eight past fifteen): a count you can take in by fives
  const cols = n <= 5 ? n : n <= 15 ? 5 : 8, rows = Math.ceil(n / cols);
  const px = Math.min(64, 400 / cols), py = 46, pr = Math.min(17, px * 0.36);
  const bw = cols * px + 36, bh = rows * py + 22, bx = 300 - bw / 2, by = 484;
  let pegs = "";
  for (let i = 0; i < n; i++) {
    const c = i % cols, rw = Math.floor(i / cols);
    const x = 300 - ((cols - 1) * px) / 2 + c * px, y = by + 11 + py / 2 + rw * py + 0, on = i < lit;
    pegs += on
      ? `<circle cx="${num(x)}" cy="${num(y)}" r="${num(pr * 2)}" fill="${K.rad([[0, "halo", 1], [1, "halo", 0]])}" class="h-halo"/><circle cx="${num(x)}" cy="${num(y)}" r="${num(pr)}" fill="${K.rad([[0, "lit"], [0.7, "lit"], [1, "lit-edge"]], 'cx="0.5" cy="0.4" r="0.7"')}" class="hk-lit-edge" stroke-width="2.4"/>`
      : `<circle cx="${num(x)}" cy="${num(y)}" r="${num(pr)}" class="hf-unlit hk-unlit-edge" stroke-width="3"/>`;
  }
  const rail = `<rect x="${num(bx)}" y="${by}" width="${num(bw)}" height="${bh}" rx="20" class="h-cast" filter="${K.blur(9)}" transform="translate(0 10)"/>
  <rect x="${num(bx)}" y="${by}" width="${num(bw)}" height="${bh}" rx="20" fill="${K.lin([[0, "m-hi"], [0.45, "m-mid"], [1, "m-lo"]])}"/><rect x="${num(bx)}" y="${by}" width="${num(bw)}" height="${bh}" rx="20" class="h-bezel" fill="none" stroke-width="2"/>
  <rect x="${num(bx + 9)}" y="${by + 9}" width="${num(bw - 18)}" height="${bh - 18}" rx="13" class="hf-ring"/>${pegs}`;
  const body = `<g transform="${G}">${frame}${scene}${rail}</g>`;
  const missArt = `<g transform="${G}"><path d="${inner}" class="h-miss"/><rect x="${num(bx + 9)}" y="${by + 9}" width="${num(bw - 18)}" height="${bh - 18}" rx="13" class="h-miss"/></g>`;
  const word = r.value === 0 ? "none resolved yet" : r.value === r.of ? "all resolved" : "resolved so far";
  return { body, missArt, word };
}

export const hindcast: HeroSpec = {
  handle: "hindcast", name: "Hindcast", office: "the Greenseer", caption: "Forecasts resolved", label: "FORECASTS",
  means: "One peg on the board for each forecast. A peg lights when its forecast has resolved, and not before.",
  cap: 24, dflt: 15, draw,
};
