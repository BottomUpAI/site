// EVENHAND (the Hand): a balance with its beam level, beside a bank of pips. The pips are the count: 21 of them (three a day,
// a rolling week), one lit for each question that reached him this week; a count past 21 adds rows. The balance counts nothing.
import { type HeroSpec, type Kit, type Reading, num } from "./common";

/** the council puts at most three questions a day to him: a rolling week holds 21 */
export const WEEK = 21;

function draw(K: Kit, r: Reading) {
  const by = 168, hl = 122, hr = 478, py = 372, pw = 88;
  const mg = K.lin([[0, "m-hi"], [0.5, "m-mid"], [1, "m-lo"]]);
  const gold = K.lin([[0, "gold-hi"], [0.5, "gold-mid"], [1, "gold-lo"]]);
  const pan = (hx: number) => {
    const bowl = `M${hx - pw} ${py}H${hx + pw}Q${hx + pw - 12} ${py + 30} ${hx} ${py + 32}Q${hx - pw + 12} ${py + 30} ${hx - pw} ${py}Z`;
    return `<path d="M${hx} ${by}L${hx - pw + 6} ${py}M${hx} ${by}L${hx + pw - 6} ${py}" class="hk-m-mid" stroke-width="3.5" fill="none"/>
      <path d="${bowl}" transform="translate(0 8)" class="h-cast" filter="${K.blur(3)}"/>
      <path d="${bowl}" fill="${mg}" class="h-bezel" stroke-width="2.2" stroke-linejoin="round"/>`;
  };
  // the balance, level, on the left of the plate: it is the object, and counts nothing
  const scale = `<g transform="translate(8 86) scale(.64)">
    <ellipse cx="300" cy="506" rx="124" ry="14" class="h-cast" filter="${K.blur(3)}"/>
    <path d="M176 504Q176 478 220 476H380Q424 478 424 504Z" fill="${mg}" class="h-bezel" stroke-width="2.2"/>
    <rect x="282" y="${by}" width="36" height="${476 - by}" rx="6" fill="${K.lin([[0, "m-mid"], [0.4, "m-hi"], [1, "m-lo"]], 'x1="0" y1="0" x2="1" y2="0"')}" class="h-bezel" stroke-width="2"/>
    ${pan(hl)}${pan(hr)}
    <rect x="64" y="${by - 9}" width="472" height="18" rx="9" class="h-cast" filter="${K.blur(3)}" transform="translate(0 10)"/>
    <rect x="64" y="${by - 9}" width="472" height="18" rx="9" fill="${mg}" class="h-bezel" stroke-width="2"/>
    <circle cx="${hl}" cy="${by}" r="8" fill="${gold}" class="hk-gold-lo" stroke-width="1.5"/><circle cx="${hr}" cy="${by}" r="8" fill="${gold}" class="hk-gold-lo" stroke-width="1.5"/>
    <circle cx="300" cy="${by}" r="24" fill="${gold}" class="hk-gold-lo" stroke-width="2.5"/><circle cx="300" cy="${by}" r="9" class="hf-ring"/></g>`;
  // the bank of pips: one for each question, three to a row (the council's budget is three a day), a week to the bank (21)
  // a count past 21 adds rows, so the picture always holds the count it names
  const value = r.value ?? 0, n = Math.max(WEEK, value), rows = Math.ceil(n / 3);
  const tx = 392, ty = 78, tw = 148, th = 444, pad = 16;
  const rp = (th - pad * 2) / rows, cp = (tw - pad * 2) / 3, rad = Math.min(15, rp * 0.36, cp * 0.36);
  const hatch = r.missing ? K.hatch() : "none";
  let pips = "", rules = "";
  for (let i = 0; i < n; i++) {
    const x = tx + pad + cp * (i % 3 + 0.5), y = ty + pad + rp * (Math.floor(i / 3) + 0.5), on = i < value;
    pips += on
      ? `<circle cx="${num(x)}" cy="${num(y)}" r="${num(rad)}" fill="${gold}" class="hk-gold-hi" stroke-width="${num(Math.max(1.5, rad / 5))}"/>`
      : `<circle cx="${num(x)}" cy="${num(y)}" r="${num(rad)}" fill="${hatch}" class="hk-paint-b" stroke-width="${num(Math.max(1.5, rad / 6))}"/>`;
  }
  for (let d = 1; d < Math.min(rows, WEEK / 3); d++) rules += `<path d="M${tx + 10} ${num(ty + pad + rp * d)}H${tx + tw - 10}" class="hk-paint-b" stroke-width="1.5" opacity=".28"/>`;
  const bank = `<rect x="${tx}" y="${ty + 10}" width="${tw}" height="${th}" rx="14" class="h-cast" filter="${K.blur(4)}"/><rect x="${tx}" y="${ty}" width="${tw}" height="${th}" rx="14" fill="${K.lin([[0, "paint-a"], [1, "paint-a"]])}" class="h-bezel" stroke-width="2.5"/>${rules}${pips}`;
  const body = `<g>${scale}${bank}</g>`;
  const word = value === 0 ? "none reached him" : "reached him";
  return { body, word };
}

export const evenhand: HeroSpec = {
  handle: "evenhand", name: "Evenhand", office: "the Hand", caption: "Questions that reached him this week", label: "QUESTIONS",
  means: "A balance with its beam level, and beside it a bank of 21 pips, three to a row, a week's worth. A lit pip is a question that reached him this week.",
  cap: 100, dflt: 21, said: (n) => `${n} reached him this week`, over: 100, saidOver: (n) => `More than ${n} reached him this week`, draw,
};
