// STET (the reporter of The Fog Bell): a newspaper office at night. The proof is pinned up under the lamp; each ruled line is a
// quotation: solid when it has been found word for word in its source, a dashed outline when it has not. The bell stands in the window.
import { type HeroSpec, type Kit, type Reading, num, units } from "./common";

function draw(K: Kit, r: Reading) {
  const { n, lit } = units(r, 10, 14);
  const sp = Math.min(20, 250 / Math.max(1, n - 1)), y0 = 176, widths = [0.96, 0.8, 0.9, 0.72, 0.94, 0.84, 0.76, 0.92, 0.82, 0.88, 0.74, 0.94, 0.8, 0.86];
  let rows = "";
  for (let i = 0; i < n; i++) {
    const y = y0 + i * sp, w = 200 * widths[i % widths.length]!;
    rows += i < lit
      ? `<rect x="312" y="${num(y - 5)}" width="${num(w)}" height="10" rx="5" class="hf-carve"/>`
      : `<rect x="313.5" y="${num(y - 3.5)}" width="${num(w - 3)}" height="7" rx="3.5" class="h-unchecked"/>`;
  }
  const paper = K.lin([[0, "sky-top"], [1, "sky-bot"]], 'x1="0.1" y1="0" x2="0.4" y2="1"');
  const night = K.lin([[0, "f-hi"], [1, "f-lo"]]);
  const fog = K.lin([[0, "hatch", 0], [0.55, "hatch", 0.55], [1, "hatch", 0.2]]);
  const wood = K.lin([[0, "o-hi"], [0.4, "o-mid"], [1, "o-lo"]]);
  const brass = K.lin([[0, "a-hi"], [0.5, "a-mid"], [1, "a-lo"]]);
  const halo = K.rad([[0, "halo", 1], [1, "halo", 0]]);
  const glow = K.rad([[0, "lit"], [0.7, "lit"], [1, "lit-edge"]], 'cx="0.5" cy="0.6" r="0.7"');
  const body = `<rect x="64" y="78" width="190" height="300" rx="4" class="hf-m-lo"/>
<rect x="76" y="90" width="166" height="276" fill="${night}"/>
<path d="M118 252V152h82v100M118 152l41-26 41 26" class="hk-a-edge" fill="none" stroke-width="6" stroke-linejoin="round"/>
<path d="M159 140v22" class="hk-a-edge" stroke-width="4"/><path d="M136 214c0-26 10-44 23-44s23 18 23 44Zm-8 0h62v10h-62Z" fill="${brass}" class="hk-a-edge" stroke-width="3" stroke-linejoin="round"/><circle cx="159" cy="232" r="5" class="hf-a-edge"/>
<rect x="76" y="236" width="166" height="130" fill="${fog}"/>
<path d="M159 90v276M76 228h166" class="hk-m-lo" fill="none" stroke-width="7"/>
<rect x="76" y="90" width="166" height="276" fill="none" class="hk-m-mid" stroke-width="3"/>
<rect x="56" y="372" width="206" height="14" rx="3" fill="${wood}" class="hk-o-edge" stroke-width="2.5"/>
<rect x="292" y="104" width="240" height="352" rx="3" class="h-cast" filter="${K.blur(8)}" transform="translate(0 10)"/>
<rect x="292" y="104" width="240" height="352" rx="3" fill="${paper}" class="hk-o-lo" stroke-width="2"/>
<rect x="312" y="124" width="200" height="16" rx="2" class="hf-m-lo"/><path d="M312 148H512" class="hk-m-lo" fill="none" stroke-width="2.5"/>
<circle cx="304" cy="116" r="5" fill="${brass}" class="hk-a-edge" stroke-width="2"/><circle cx="520" cy="116" r="5" fill="${brass}" class="hk-a-edge" stroke-width="2"/>
${rows}
<circle cx="478" cy="430" r="150" fill="${halo}" class="h-halo"/>
<path d="M40 500h520l20 70H20Z" fill="${wood}" class="hk-o-edge" stroke-width="3"/>
<rect x="90" y="470" width="30" height="30" rx="5" class="hf-m-lo"/><path d="M96 470l4-10h10l4 10" class="hk-m-mid" fill="none" stroke-width="3"/>
<path d="M130 492l70-26" class="hk-a-edge" stroke-width="4" stroke-linecap="round"/>
<rect x="224" y="486" width="96" height="14" rx="2" fill="${paper}" class="hk-o-lo" stroke-width="1.5"/><rect x="232" y="472" width="88" height="14" rx="2" fill="${paper}" class="hk-o-lo" stroke-width="1.5"/>
<path d="M478 500v-30M478 470l-22-34" class="hk-a-edge" fill="none" stroke-width="5" stroke-linecap="round"/>
<path d="M430 430l30-22 30 22Z" fill="${brass}" class="hk-a-edge" stroke-width="2.5"/>
<ellipse cx="460" cy="436" rx="14" ry="8" fill="${glow}"/>`;
  const left = (r.of ?? 0) - (r.value ?? 0);
  const word = left === 0 ? "all quotes checked" : r.value === 0 ? "none checked yet" : `${left} not yet checked`;
  return { body, word };
}

export const stet: HeroSpec = {
  handle: "stet", name: "Stet", office: "the newsroom", caption: "Quotations checked", label: "QUOTES",
  means: "Each ruled line on the proof is a quotation. A solid line has been found word for word in its source; a dashed outline has not.",
  cap: 14, dflt: 10, draw,
};
