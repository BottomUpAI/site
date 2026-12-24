// EVENHAND (the Hand): a balance with its beam level. The weights on the left pan are the count: solid when a question has
// reached him, dashed when it has not. The one gold coin on the right pan is only the other side of the scale.
import { type HeroSpec, type Kit, type Reading, num, units } from "./common";

function draw(K: Kit, r: Reading) {
  const { n, lit } = units(r, 3, 8);
  const by = 168, hl = 122, hr = 478, py = 372, pw = 88;
  const mg = K.lin([[0, "m-hi"], [0.5, "m-mid"], [1, "m-lo"]]);
  const gold = K.lin([[0, "gold-hi"], [0.5, "gold-mid"], [1, "gold-lo"]]);
  const pan = (hx: number) => {
    const bowl = `M${hx - pw} ${py}H${hx + pw}Q${hx + pw - 12} ${py + 30} ${hx} ${py + 32}Q${hx - pw + 12} ${py + 30} ${hx - pw} ${py}Z`;
    return `<path d="M${hx} ${by}L${hx - pw + 6} ${py}M${hx} ${by}L${hx + pw - 6} ${py}" class="hk-m-mid" stroke-width="3.5" fill="none"/>
      <path d="${bowl}" transform="translate(0 8)" class="h-cast" filter="${K.blur(3)}"/>
      <path d="${bowl}" fill="${mg}" class="h-bezel" stroke-width="2.2" stroke-linejoin="round"/>`;
  };
  const slot = (pw * 2 - 14) / n, ww = Math.min(58, slot - 6), h = ww * 1.4;
  const wGrad = K.lin([[0, "h2o-hi"], [0.5, "h2o-mid"], [1, "h2o-lo"]], 'x1="0.2" y1="0" x2="0.8" y2="1"');
  let weights = "";
  for (let i = 0; i < n; i++) {
    const x = hl - pw + 7 + i * slot + (slot - ww) / 2, on = i < lit, yb = py;
    const d = `M${num(x + ww * 0.14)} ${num(yb - h)}H${num(x + ww * 0.86)}L${num(x + ww)} ${yb}H${num(x)}Z`;
    const loop = `<circle cx="${num(x + ww / 2)}" cy="${num(yb - h - ww * 0.14)}" r="${num(ww * 0.16)}" fill="none" class="${on ? "hk-ring" : "hk-svg-ink"}" stroke-width="${on ? 3.5 : 2.6}"${on ? "" : ' stroke-dasharray="5 4"'}/>`;
    weights += on
      ? `<path d="${d}" fill="${wGrad}" class="hk-ring" stroke-width="3.5" stroke-linejoin="round"/>${loop}`
      : `<path d="${d}" class="hk-svg-ink" fill="none" stroke-width="3" stroke-dasharray="9 6" stroke-linejoin="round"/>${loop}`;
  }
  const coin = `<circle cx="${hr}" cy="${py - 24}" r="26" class="h-cast" filter="${K.blur(3)}" transform="translate(0 6)"/><circle cx="${hr}" cy="${py - 24}" r="26" fill="${gold}" class="hk-gold-lo" stroke-width="2.5"/>`;
  const body = `<g>
    <ellipse cx="300" cy="506" rx="124" ry="14" class="h-cast" filter="${K.blur(3)}"/>
    <path d="M176 504Q176 478 220 476H380Q424 478 424 504Z" fill="${mg}" class="h-bezel" stroke-width="2.2"/>
    <rect x="282" y="${by}" width="36" height="${476 - by}" rx="6" fill="${K.lin([[0, "m-mid"], [0.4, "m-hi"], [1, "m-lo"]], 'x1="0" y1="0" x2="1" y2="0"')}" class="h-bezel" stroke-width="2"/>
    ${pan(hl)}${pan(hr)}${weights}${coin}
    <rect x="64" y="${by - 9}" width="472" height="18" rx="9" class="h-cast" filter="${K.blur(3)}" transform="translate(0 10)"/>
    <rect x="64" y="${by - 9}" width="472" height="18" rx="9" fill="${mg}" class="h-bezel" stroke-width="2"/>
    <circle cx="${hl}" cy="${by}" r="8" fill="${gold}" class="hk-gold-lo" stroke-width="1.5"/><circle cx="${hr}" cy="${by}" r="8" fill="${gold}" class="hk-gold-lo" stroke-width="1.5"/>
    <circle cx="300" cy="${by}" r="24" fill="${gold}" class="hk-gold-lo" stroke-width="2.5"/><circle cx="300" cy="${by}" r="9" class="hf-ring"/></g>`;
  const missArt = `<g><path d="M64 ${by - 9}H536V${by + 9}H64Z" class="h-miss"/><path d="M${hl - pw} ${py}H${hl + pw}V${py + 30}H${hl - pw}Z" class="h-miss"/><path d="M${hr - pw} ${py}H${hr + pw}V${py + 30}H${hr - pw}Z" class="h-miss"/></g>`;
  const word = r.value === 0 ? "none reached him · needs his yes" : "reached him · needs his yes";
  return { body, missArt, word };
}

export const evenhand: HeroSpec = {
  handle: "evenhand", name: "Evenhand", office: "the Hand", caption: "Questions that reached him this week", label: "QUESTIONS",
  means: "A balance with its beam level. Each weight on the left pan is a question that has reached him this week: solid when it has, dashed when it has not.",
  cap: 8, dflt: 3, draw,
};
