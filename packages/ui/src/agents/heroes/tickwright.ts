// TICKWRIGHT (on call): a clock face at night with twelve ticks, one for each scheduled job, lit when the job ran well on
// its last turn. Below the hands, one pipe across the face with one hairline crack: only the setting, never the reading.
import { type HeroSpec, type Kit, type Reading, P, num, plural, pol, units } from "./common";

function draw(K: Kit, r: Reading) {
  const { n, lit } = units(r, 12, 12);
  const cx = 300, cy = 290, R = 262;
  let major = "", glows = "";
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 360 - 90, on = i < lit;
    const [x0, y0] = pol(cx, cy, 176, a), [x1, y1] = pol(cx, cy, 232, a);
    const ln = `x1="${num(x0)}" y1="${num(y0)}" x2="${num(x1)}" y2="${num(y1)}"`;
    if (on) glows += `<line ${ln} class="hk-halo" stroke-width="18" stroke-linecap="round"/>`;
    major += `<line ${ln} class="${on ? "hk-lit-edge" : "hk-unlit-edge"}" stroke-width="${on ? 11 : 8}" stroke-linecap="round"/>${on ? "" : `<line ${ln} class="hk-sky-bot" stroke-width="4" stroke-linecap="round"/>`}`;
  }
  // one hand, to the first tick that is not lit
  const ha = (lit / n) * 360 - 90;
  const [hx, hy] = pol(cx, cy, 150, ha), [tx, ty] = pol(cx, cy, -34, ha), [b1x, b1y] = pol(cx, cy, 11, ha + 90), [b2x, b2y] = pol(cx, cy, 11, ha - 90);
  const handPath = `M${P(b1x, b1y)}L${P(hx, hy)}L${P(b2x, b2y)}L${P(tx, ty)}Z`;
  const hand = `<path d="${handPath}" class="h-cast" transform="translate(4 8)"/><path d="${handPath}" class="hf-needle"/><circle cx="${cx}" cy="${cy}" r="14" fill="${K.rad([[0, "a-hi"], [1, "a-lo"]], 'cx="0.35" cy="0.3" r="0.8"')}" class="hk-o-edge" stroke-width="3"/>`;
  // the pipe lies inside the ring of ticks, below the middle: 148 to 452 across, 336 to 380 down
  const px0 = 148, px1 = 452, py0 = 338, py1 = 382, mx = 300;
  const pipe = K.lin([[0, "o-hi"], [0.35, "o-mid"], [1, "o-lo"]]);
  const band = K.lin([[0, "a-hi"], [0.5, "a-mid"], [1, "a-lo"]], 'x1="0" y1="0" x2="1" y2="0"');
  const glass = K.clip(`<circle cx="${cx}" cy="${cy}" r="${R - 20}"/>`);
  const body = `<g transform="translate(300 300) scale(.94) translate(-${cx} -${cy})">
<circle cx="${cx}" cy="${cy + 10}" r="${R}" class="h-cast" filter="${K.blur(9)}"/>
<circle cx="${cx}" cy="${cy}" r="${R}" fill="${K.lin([[0, "m-hi"], [0.45, "m-mid"], [1, "m-lo"]], 'x1="0.2" y1="0" x2="0.8" y2="1"')}" class="h-bezel" stroke-width="3"/>
<circle cx="${cx}" cy="${cy}" r="${R - 20}" fill="${K.rad([[0, "sky-top"], [1, "sky-bot"]], 'cx="0.5" cy="0.42" r="0.62"')}"/>
<g clip-path="${glass}">
 <g class="h-halo" filter="${K.blur(3)}">${glows}</g>${major}
 <rect x="${px0}" y="${py0 + 8}" width="${px1 - px0}" height="${py1 - py0}" class="h-cast" filter="${K.blur(3)}"/>
 <rect x="${px0}" y="${py0}" width="${px1 - px0}" height="${py1 - py0}" rx="4" fill="${pipe}" class="hk-o-edge" stroke-width="2"/>
 <path d="M${mx} ${py0}L${mx - 8} ${py0 + 11}L${mx + 7} ${py0 + 22}L${mx - 6} ${py0 + 33}L${mx} ${py1}" fill="none" class="hk-f-lo" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>
 <rect x="${mx - 38}" y="${py0 - 7}" width="14" height="${py1 - py0 + 14}" rx="4" fill="${band}" class="hk-a-edge" stroke-width="2.5"/><rect x="${mx + 24}" y="${py0 - 7}" width="14" height="${py1 - py0 + 14}" rx="4" fill="${band}" class="hk-a-edge" stroke-width="2.5"/>
 ${hand}
</g>
<circle cx="${cx}" cy="${cy}" r="${R - 20}" fill="none" class="hk-m-lo" stroke-width="3"/>
</g>`;
  const missArt = `<g transform="translate(300 300) scale(.94) translate(-${cx} -${cy})"><circle cx="${cx}" cy="${cy}" r="${R - 20}" class="h-miss"/><rect x="${px0}" y="${py0}" width="${px1 - px0}" height="${py1 - py0}" class="h-miss"/></g>`;
  const off = (r.of ?? 0) - (r.value ?? 0);
  const word = off === 0 ? "all well" : r.value === 0 ? "none well" : `${off} ${plural(off, "job", "jobs")} off`;
  return { body, missArt, word };
}

export const tickwright: HeroSpec = {
  handle: "tickwright", name: "Tickwright", office: "on call", caption: "Jobs well", label: "JOBS WELL",
  means: "One tick round the dial for each scheduled job. A lit tick is a job that ran well on its last turn. The pipe and its crack are only the setting.",
  cap: 12, dflt: 12, draw,
};
