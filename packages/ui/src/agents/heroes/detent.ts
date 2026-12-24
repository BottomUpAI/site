// DETENT (the Citadel): a bronze gear whose pawl rests in a notch. One window between the spokes for each step of the
// weekly loop; lit when that step is done, numbered round the rim.
import { type HeroSpec, type Kit, type Reading, P, num, plural, pol, units } from "./common";

function draw(K: Kit, r: Reading) {
  const { n, lit } = units(r, 5, 12);
  const cx = 300, cy = 312, Ro = 208, Rr = 187, T = 30;
  let d = "";
  for (let i = 0; i < T; i++) {
    const a = -84 + i * (360 / T);
    const p: [number, number][] = [[a - 4.4, Rr], [a - 2.3, Ro], [a + 2.3, Ro], [a + 4.4, Rr]];
    d += p.map(([deg, rad], k) => `${i === 0 && k === 0 ? "M" : "L"}${P(...pol(cx, cy, rad, deg))}`).join("");
    const [gx, gy] = pol(cx, cy, Rr - 5, a + 6);
    d += `Q${P(gx, gy)} ${P(...pol(cx, cy, Rr, a + 7.6))}`;
  }
  d += "Z";
  const win = (k: number) => {
    const mid = -90 + (360 / n) * (k + 0.5), half = 360 / n / 2, ri = 66, ro = 156, hw = 19;
    const di = (Math.asin(hw / ri) * 180) / Math.PI, dO = (Math.asin(hw / ro) * 180) / Math.PI;
    const a0 = mid - half, a1 = mid + half;
    const pa = pol(cx, cy, ri, a0 + di), pb = pol(cx, cy, ri, a1 - di), pc = pol(cx, cy, ro, a1 - dO), pd = pol(cx, cy, ro, a0 + dO);
    return `M${P(...pa)}A${ri} ${ri} 0 0 1 ${P(...pb)}L${P(...pc)}A${ro} ${ro} 0 0 0 ${P(...pd)}Z`;
  };
  const gear = K.lin([[0, "o-hi"], [0.5, "o-mid"], [1, "o-lo"]], 'x1="0.1" y1="0" x2="0.9" y2="1"');
  const hub = K.rad([[0, "a-hi"], [1, "a-lo"]], 'cx="0.38" cy="0.32" r="0.8"');
  const voidG = K.lin([[0, "f-hi"], [1, "f-lo"]]);
  const litG = K.rad([[0, "lit"], [0.6, "lit"], [1, "lit-edge"]], 'cx="0.5" cy="0.5" r="0.75"');
  const arm = K.lin([[0, "steel-hi"], [1, "steel-lo"]]);
  const pearl = K.rad([[0, "steel-hi"], [0.55, "steel-hi"], [1, "steel-lo"]], 'cx="0.35" cy="0.3" r="0.75"');
  const block = K.lin([[0, "a-hi"], [1, "a-lo"]]);
  let wins = "", labels = "";
  for (let k = 0; k < n; k++) {
    const on = k < lit, mid = -90 + (360 / n) * (k + 0.5), wd = win(k), [lx, ly] = pol(cx, cy, 236, mid);
    wins += `${on ? `<path d="${wd}" class="hf-halo h-halo" filter="${K.blur(3)}"/>` : ""}<path d="${wd}" fill="${on ? litG : voidG}" class="${on ? "hk-lit-edge" : "hk-o-edge"}" stroke-width="3.5" stroke-linejoin="round"/>`;
    labels += `<text x="${num(lx)}" y="${num(ly + 8)}" text-anchor="middle" class="h-count">${k + 1}</text>`;
  }
  const G = `translate(300 300) scale(.95) translate(-${cx} -${cy})`;
  const body = `<g transform="${G}">
<path d="${d}" class="h-cast" filter="${K.blur(9)}" transform="translate(0 12)"/>
<path d="${d}" fill="${gear}" class="hk-o-edge" stroke-width="3" stroke-linejoin="round"/>
${wins}
<circle cx="${cx}" cy="${cy}" r="62" fill="${hub}" class="hk-o-edge" stroke-width="3.5"/><circle cx="${cx}" cy="${cy}" r="30" class="hf-f-hi"/>
${labels}
<path d="M${cx - 118} 66C${cx - 84} 56 ${cx - 40} 62 ${cx - 6} 92" fill="none" class="hk-steel-lo" stroke-width="15" stroke-linecap="round"/><path d="M${cx - 118} 64C${cx - 84} 54 ${cx - 40} 60 ${cx - 6} 90" fill="none" stroke="${arm}" stroke-width="10" stroke-linecap="round"/>
<rect x="${cx - 168}" y="34" width="62" height="62" rx="8" fill="${block}" class="hk-a-edge" stroke-width="3"/>
<circle cx="${cx}" cy="${cy - Rr - 8}" r="12" fill="${pearl}" class="hk-steel-lo" stroke-width="2"/></g>`;
  const missArt = `<g transform="${G}"><circle cx="${cx}" cy="${cy}" r="${Ro}" class="h-miss"/><circle cx="${cx}" cy="${cy}" r="62" class="h-miss"/></g>`;
  const left = (r.of ?? 0) - (r.value ?? 0);
  const word = left === 0 ? "all steps done" : r.value === 0 ? "none done yet" : `${left} ${plural(left, "step", "steps")} to go`;
  return { body, missArt, word };
}

export const detent: HeroSpec = {
  handle: "detent", name: "Detent", office: "the Citadel", caption: "Weekly loop", label: "WEEKLY LOOP",
  means: "One window in the gear for each step of the weekly loop. A lit window is a step that is done; the pawl rests in its notch until the next step is ready.",
  cap: 12, dflt: 5, draw,
};
