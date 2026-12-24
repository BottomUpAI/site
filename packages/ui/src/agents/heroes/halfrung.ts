// HALFRUNG (the Grand Maester): a ladder with a half rung fitted in each wide gap. One gap for each change; its half
// rung is lit and fitted when that change's readout is in, and a dashed outline until then.
import { type HeroSpec, type Kit, type Reading, num, units } from "./common";

function draw(K: Kit, r: Reading) {
  const { n, lit } = units(r, 3, 10);
  const yT = 44, yB = 548, cx = 300;
  const oh = (y: number) => 92 + ((y - yT) / (yB - yT)) * 40, sw = (y: number) => 15 + ((y - yT) / (yB - yT)) * 9;
  const iL = (y: number) => cx - oh(y) + sw(y), iR = (y: number) => cx + oh(y) - sw(y);
  const rungs0 = 500, rungsTop = 98, pitch = (rungs0 - rungsTop) / n;
  const fullY = (k: number) => rungs0 - k * pitch, halfY = (k: number) => rungs0 - (k + 0.5) * pitch;
  const G = "translate(300 300) scale(.9) translate(-300 -296)";
  const stile = (side: "L" | "R") => {
    const s = side === "L" ? -1 : 1, xo = (y: number) => cx + s * oh(y), xi = (y: number) => cx + s * (oh(y) - sw(y));
    return `M${num(xo(yT))} ${yT}L${num(xi(yT))} ${yT}L${num(xi(yB))} ${yB}L${num(xo(yB))} ${yB}Z`;
  };
  const rungGrad = K.lin([[0, "m-hi"], [0.5, "m-mid"], [1, "m-lo"]]);
  const litGrad = K.lin([[0, "lit"], [0.55, "lit"], [1, "lit-edge"]]);
  const stileGrad = K.lin([[0, "m-mid"], [0.35, "m-hi"], [0.7, "m-mid"], [1, "m-lo"]], 'x1="0" y1="0" x2="1" y2="0"');
  let rungs = "", rungsMiss = "", halves = "", ghosts = "";
  for (let k = 0; k <= n; k++) {
    const y = fullY(k), a = iL(y) - 4, b = iR(y) + 4;
    const rect = `x="${num(a)}" y="${num(y - 10)}" width="${num(b - a)}" height="20" rx="5"`;
    rungsMiss += `<rect ${rect} class="h-miss"/>`;
    rungs += `<rect ${rect} class="h-cast" transform="translate(0 7)" filter="${K.blur(3)}"/><rect ${rect} fill="${rungGrad}" class="hk-m-lo" stroke-width="2"/>`;
  }
  for (let k = 0; k < n; k++) {
    const y = halfY(k), a = iL(y) - 3, b = iR(y) + 3, on = k < lit;
    const rect = `x="${num(a)}" y="${num(y - 13)}" width="${num(b - a)}" height="26" rx="9"`;
    if (on) halves += `<rect ${rect} class="hf-halo h-halo" filter="${K.blur(9)}"/><rect ${rect} fill="${litGrad}" class="hk-now" stroke-width="2.5"/>`;
    else ghosts += `<rect ${rect} class="hk-svg-ink" fill="none" stroke-width="3.2" stroke-dasharray="10 7"/>`;
  }
  const body = `<g transform="${G}"><path d="${stile("L")}" class="h-cast" filter="${K.blur(9)}" transform="translate(6 10)"/><path d="${stile("R")}" class="h-cast" filter="${K.blur(9)}" transform="translate(6 10)"/><path d="${stile("L")}" fill="${stileGrad}" class="hk-m-lo" stroke-width="2.5" stroke-linejoin="round"/><path d="${stile("R")}" fill="${stileGrad}" class="hk-m-lo" stroke-width="2.5" stroke-linejoin="round"/>${rungs}${ghosts}${halves}</g>`;
  const missArt = `<g transform="${G}"><path d="${stile("L")}" class="h-miss"/><path d="${stile("R")}" class="h-miss"/>${rungsMiss}</g>`;
  const word = r.value === 0 ? "none in yet" : r.value === r.of ? "all in" : "in so far";
  return { body, missArt, word };
}

export const halfrung: HeroSpec = {
  handle: "halfrung", name: "Halfrung", office: "the Grand Maester", caption: "Readouts in", label: "READOUTS",
  means: "A half rung is fitted in each wide gap of the ladder, one for each change. A lit half rung is a change whose readout is in; a dashed outline is one still to come.",
  cap: 10, dflt: 3, draw,
};
