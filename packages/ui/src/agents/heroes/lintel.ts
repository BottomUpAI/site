// LINTEL (the Castellan): a stone lintel over a dark doorway. One roundel in the beam for each backup;
// lit when that backup finished and was checked within its day. The doorway fills with light as roundels light.
import { type HeroSpec, type Kit, type Reading, num, plural, units } from "./common";

function draw(K: Kit, r: Reading) {
  const { n, lit } = units(r, 6, 12);
  const bx0 = 70, bx1 = 530, by0 = 190, by1 = 290, cy = (by0 + by1) / 2;
  const dx0 = 222, dx1 = 378, dy1 = 520, jw = 72;
  const step = (bx1 - bx0 - 30) / n;
  const rr = Math.min(34, step * 0.4);
  const beam = K.lin([[0, "o-hi"], [0.5, "o-mid"], [1, "o-lo"]], 'x1="0.1" y1="0" x2="0.4" y2="1"');
  const jamb = K.lin([[0, "a-hi"], [0.6, "a-mid"], [1, "a-lo"]], 'x1="0" y1="0" x2="1" y2="0"');
  const door = K.lin([[0, "f-hi"], [1, "f-lo"]]);
  const under = K.lin([[0, "f-lo", 0.6], [1, "f-lo", 0]]);
  const spill = K.lin([[0, "halo", 0.55], [1, "halo", 0]]);
  const litG = K.rad([[0, "lit"], [0.6, "lit"], [1, "lit-edge"]], 'cx="0.4" cy="0.4" r="0.7"');
  const haloG = K.rad([[0, "halo", 1], [1, "halo", 0]]);
  let round = "", glows = "";
  for (let i = 0; i < n; i++) {
    const cx = bx0 + 15 + (i + 0.5) * step;
    const on = i < lit;
    if (on) glows += `<circle cx="${num(cx)}" cy="${cy}" r="${num(rr * 2)}" fill="${haloG}" class="h-halo"/>`;
    round += `<circle cx="${num(cx)}" cy="${cy}" r="${num(rr + 7)}" class="hf-o-lo hf-dim"/>`
      + (on
        ? `<circle cx="${num(cx)}" cy="${cy}" r="${num(rr)}" fill="${litG}" class="hk-lit-edge" stroke-width="3.5"/><circle cx="${num(cx)}" cy="${cy}" r="${num(rr * 0.3)}" class="hf-o-edge"/>`
        : `<circle cx="${num(cx)}" cy="${cy}" r="${num(rr)}" class="hf-unlit hk-unlit-edge" stroke-width="3"/>`);
  }
  const jambRect = (x: number) => `<rect x="${x}" y="${by1}" width="${jw}" height="${dy1 - by1}" fill="${jamb}" class="hk-a-edge" stroke-width="3"/>`;
  const doorRect = `<rect x="${dx0}" y="${by1}" width="${dx1 - dx0}" height="${dy1 - by1}"`;
  const body = `<g>
<rect x="${dx0 - jw}" y="${by0}" width="${dx1 - dx0 + 2 * jw}" height="${dy1 + 30 - by0}" class="h-cast" filter="${K.blur(9)}" transform="translate(0 10)"/>
<rect x="${bx0 + 20}" y="${by0 - 24}" width="${bx1 - bx0 - 40}" height="30" rx="6" fill="${beam}" class="hk-o-edge" stroke-width="3"/>
${jambRect(dx0 - jw)}${jambRect(dx1)}
${doorRect} fill="${door}"/>
${lit ? `${doorRect} fill="${spill}" opacity="${num(0.25 + 0.6 * (lit / n))}" class="h-halo"/>` : ""}
${doorRect.replace(`height="${dy1 - by1}"`, 'height="40"')} fill="${under}"/>
<rect x="${dx0 - jw - 12}" y="${dy1}" width="${dx1 - dx0 + 2 * jw + 24}" height="30" rx="6" fill="${beam}" class="hk-o-edge" stroke-width="3"/>
<rect x="${bx0}" y="${by0 + 8}" width="${bx1 - bx0}" height="${by1 - by0}" rx="8" class="h-cast" filter="${K.blur(3)}"/>
<rect x="${bx0}" y="${by0}" width="${bx1 - bx0}" height="${by1 - by0}" rx="8" fill="${beam}" class="hk-o-edge" stroke-width="3"/>
${glows}${round}</g>`;
  const missArt = `<g><rect x="${bx0}" y="${by0}" width="${bx1 - bx0}" height="${by1 - by0}" rx="8" class="h-miss"/><rect x="${dx0}" y="${by1}" width="${dx1 - dx0}" height="${dy1 - by1}" class="h-miss"/></g>`;
  const word = r.value === r.of ? "all fresh" : r.value === 0 ? "none fresh" : `${(r.of ?? 0) - (r.value ?? 0)} ${plural((r.of ?? 0) - (r.value ?? 0), "backup", "backups")} stale`;
  return { body, missArt, word };
}

export const lintel: HeroSpec = {
  handle: "lintel", name: "Lintel", office: "the Castellan", caption: "Backups fresh", label: "BACKUPS",
  means: "One roundel in the beam for each backup. A lit roundel is a backup that finished and was checked within its day.",
  cap: 12, dflt: 6, draw,
};
