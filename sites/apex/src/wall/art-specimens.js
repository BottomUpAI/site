// art-specimens.js: the small objects in the research case (render.js `caseSection`), one for each kind of question a study
// asked. Every study hangs the object its file names (`specimen:` in src/content/research/<study>.yaml); a study that names
// none, or one drawn nowhere, gets the object of its chart's kind (spec-intervals, spec-estimates, spec-strip), and failing
// that the sealed folio (spec-generic): so a study added by one file always has a drawing. A drawing is an ART entry:
//   ART['spec-<name>'] = { view: [120, 84], frame: false, plate: false, label(t), draw(t, X) -> svg string }
// It lies on the case's dark blue lining, lit from below by the case's lamp: paper, brass and ink read on it; it takes its
// counts from t.facts (rows, runs, n: what the study counted), never a number of its own that the study does not have.
// Other objects: art-specimens-a.js, art-specimens-b.js (same contract). `label(t)` is what a screen reader hears after the title.
import { PAL, ART, rng, shared } from './core.js';

export const f = (n) => Math.round(n * 100) / 100;
export const VIEW = [120, 84];
export const lin = (id, stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('')}</linearGradient>`;
/** One brass gradient and one paper gradient for every specimen (the sprite holds them once). */
export const brass = () => shared('sp-brass', (id) => lin(id, [[0, PAL.brassHi], [.5, PAL.brass], [1, PAL.brassLo]]));
export const paper = () => shared('sp-paper', (id) => `<radialGradient id="${id}" cx=".3" cy=".2" r="1"><stop offset="0" stop-color="#f7eed6"/><stop offset=".65" stop-color="${PAL.paper}"/><stop offset="1" stop-color="#d4c094"/></radialGradient>`);
/** A soft shadow under an object, thrown down and right (the lamp is low and in front). */
export const shadow = (d, dx = 1.6, dy = 2) => `<path d="${d}" fill="${PAL.ink}" opacity=".45" transform="translate(${dx} ${dy})"/>`;
/** A sheet of paper at (x, y), w by h, turned by rot about its middle: shadow, paper, ink edge. */
export const sheet = (x, y, w, h, rot = 0, extra = '') => {
  const d = `M${x} ${y}h${w}v${h}h${-w}Z`, tr = rot ? ` transform="rotate(${rot} ${f(x + w / 2)} ${f(y + h / 2)})"` : '';
  return `<g${tr}>${shadow(d)}<path d="${d}" fill="url(#${paper()})" stroke="${PAL.ink}" stroke-width=".8"/>${extra}</g>`;
};
/** A brass pin. */
export const pin = (x, y, r = 1.8) => `<circle cx="${f(x + .6)}" cy="${f(y + .8)}" r="${r}" fill="${PAL.ink}" opacity=".4"/><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${brass()})" stroke="${PAL.ink}" stroke-width=".5"/>`;
const clampN = (v, a, b) => Math.max(a, Math.min(b, Math.round(Number(v) || a)));
const sayN = (t, k, one, many) => { const n = Number(t.facts && t.facts[k]); return n ? `${n} ${n === 1 ? one : many}` : ''; };

// ---- the object of a chart's kind: the study's own chart, as a small card (rows from facts.rows)
ART['spec-intervals'] = { view: VIEW, frame: false, plate: false,
  label: (t) => `a card of ruled bars with whiskers, one for each of the study's ${sayN(t, 'rows', 'row', 'rows') || 'rows'}, each a count with its range`,
  draw(t) {
    const r = rng(t.id), n = clampN(t.facts && t.facts.rows, 2, 7), x0 = 24, x1 = 104, y0 = 16, step = Math.min(8.5, 52 / n);
    let bars = '', rules = '';
    for (let i = 0; i < n; i++) { const y = y0 + i * step + step / 2, a = x0 + 4 + r() * 34, b = a + 8 + r() * 26;
      rules += `M${x0 - 4} ${f(y + step / 2)}H${x1 + 4}`;
      bars += `<path d="M${f(a)} ${f(y)}H${f(b)}M${f(a)} ${f(y - 2)}V${f(y + 2)}M${f(b)} ${f(y - 2)}V${f(y + 2)}" stroke="${PAL.navy}" stroke-width="1" fill="none"/><circle cx="${f((a + b) / 2)}" cy="${f(y)}" r="1.9" fill="${PAL.ink}"/>`; }
    return sheet(14, 8, 92, 68, -2.5, `<path d="M${x0 - 6} 10V72" stroke="${PAL.oxblood}" stroke-width=".7" opacity=".8"/><path d="${rules}" stroke="${PAL.sepia}" stroke-width=".35" opacity=".6"/>${bars}`) + pin(60, 11);
  } };
ART['spec-estimates'] = { view: VIEW, frame: false, plate: false,
  label: (t) => `a brass rule with a dot and a bracket on it for each of the study's ${sayN(t, 'rows', 'row', 'rows') || 'rows'}: an estimate and how far it could be out`,
  draw(t) {
    const r = rng(t.id), n = clampN(t.facts && t.facts.rows, 1, 6), x0 = 18, x1 = 102; let o = '';
    for (let i = 0; i < n; i++) { const y = 20 + i * (44 / Math.max(n, 2)), a = x0 + 6 + r() * 40, b = a + 10 + r() * 30, v = a + (b - a) * (.3 + r() * .4);
      o += `<path d="M${f(a)} ${f(y)}H${f(b)}M${f(a)} ${f(y - 2.4)}V${f(y + 2.4)}M${f(b)} ${f(y - 2.4)}V${f(y + 2.4)}" stroke="${PAL.parchment}" stroke-width="1.1" fill="none"/><circle cx="${f(v)}" cy="${f(y)}" r="2.2" fill="${PAL.lamp}" stroke="${PAL.ink}" stroke-width=".6"/>`; }
    let tk = ''; for (let i = 0; i <= 10; i++) tk += `M${f(x0 + i * (x1 - x0) / 10)} 68v${i % 5 ? 2.6 : 4.4}`;
    return `${shadow('M12 62h96v14h-96Z')}<path d="M12 62h96v14h-96Z" fill="url(#${brass()})" stroke="${PAL.ink}" stroke-width=".9"/><path d="${tk}" stroke="${PAL.ink}" stroke-width=".7"/>`
      + `<path d="M${x0} 12V62M${x1} 12V62" stroke="${PAL.parchment}" stroke-width=".5" stroke-dasharray="1.6 2.4" opacity=".55"/>${o}`;
  } };
ART['spec-strip'] = { view: VIEW, frame: false, plate: false,
  label: (t) => `${sayN(t, 'runs', 'run', 'runs') || 'The runs'}, each a ruled mark on a long paper strip, in ${sayN(t, 'rows', 'group', 'groups') || 'groups'}`,
  draw(t) {
    const r = rng(t.id), g = clampN(t.facts && t.facts.rows, 1, 4); let o = '';
    for (let i = 0; i < g; i++) { const y = 18 + i * (50 / g), w = 8 + Math.floor(r() * 4); let d = '';
      for (let k = 0; k < 22; k++) { const x = 20 + k * 3.6 + (r() - .5) * .8, h = 3 + r() * 9; d += `M${f(x)} ${f(y + 10)}v${f(-h)}`; }
      o += `<path d="${d}" stroke="${PAL.ink}" stroke-width="1" stroke-linecap="round"/><path d="M18 ${y + 10.8}H102" stroke="${PAL.sepia}" stroke-width=".5"/>`; void w; }
    return sheet(10, 10, 100, 64, 1.8, o) + pin(15, 14);
  } };
// ---- the folio: a study that names no object and has no chart the wall knows: a folded paper, tied with tape, sealed
ART['spec-generic'] = { view: VIEW, frame: false, plate: false, label: () => 'a folded paper tied with navy tape and sealed with red wax',
  draw() {
    return sheet(22, 12, 76, 60, -3, `<path d="M22 42H98" stroke="${PAL.sepia}" stroke-width=".5" opacity=".6"/><rect x="55" y="12" width="9" height="60" fill="${PAL.navy}" stroke="${PAL.ink}" stroke-width=".6"/>`)
      + `<circle cx="60" cy="43" r="7.5" fill="${PAL.oxblood}" stroke="${PAL.ink}" stroke-width=".8"/><circle cx="60" cy="43" r="4.6" fill="none" stroke="#4f1914" stroke-width=".8"/>`;
  } };
// ---- the last compartment, when the case holds more studies than it shows: cards of an index, fanned
ART['spec-more'] = { view: VIEW, frame: false, plate: false, label: () => 'a fan of index cards',
  draw(t) {
    const n = clampN(t.facts && t.facts.more, 2, 5); let o = '';
    for (let i = 0; i < n; i++) o += sheet(30, 14, 56, 54, (i - (n - 1) / 2) * 7, `<path d="M36 28H80M36 36H80" stroke="${PAL.sepia}" stroke-width=".4" opacity=".6"/>`);
    return o + `<path d="M26 72Q58 80 92 72" stroke="url(#${brass()})" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  } };
