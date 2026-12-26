// art-specimens-a.js: the research case's small objects patch, hedge, menu, twins (contract: art-specimens.js).
// (the figure beside the hedge word is the study's own example, "it failed 412 times")
import { PAL, ART, rng, shared, letters } from './core.js';
import { f, VIEW, lin, brass, paper, shadow, pin } from './art-specimens.js';

const hatch = () => shared('sp-hatch', (id) => `<pattern id="${id}" width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(-40)"><path d="M0 0V2.4" stroke="${PAL.ink}" stroke-width=".5" opacity=".55"/></pattern>`);
const ochre = () => shared('sp-ochre', (id) => lin(id, [[0, '#e3b95a'], [.6, PAL.ochre], [1, '#8f6a22']]));
const INK = PAL.ink, J = (r, a) => (r() - .5) * a;
const pts = (a) => 'M' + a.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const stitches = (x1, y1, x2, y2, n, len, r, w = 1) => { let d = ''; for (let i = 0; i < n; i++) { const a = (i + .1) / n, b = a + len / n; d += `M${f(x1 + (x2 - x1) * a + J(r, .4))} ${f(y1 + (y2 - y1) * a + J(r, .4))}L${f(x1 + (x2 - x1) * b)} ${f(y1 + (y2 - y1) * b)}`; } return `<path d="${d}" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" fill="none"/>`; };

// ---- patch: a swatch of worn cloth, a square patch sewn over its hole in ink stitches, and the second round's oxblood stitches going back across the patch
ART['spec-patch'] = { view: VIEW, frame: false, plate: false,
  label: () => 'a swatch of worn cloth with a square patch sewn over a mend, and a second row of red stitches going back over the patch',
  draw(t) {
    const r = rng(t.id), h = hatch(), o = ochre();
    const cloth = pts([[12, 14], [40, 11], [70, 14], [106, 10], [110, 40], [107, 72], [76, 75], [44, 72], [10, 74], [13, 44]].map(([x, y]) => [x + J(r, 3), y + J(r, 3)]));
    const px = 36, py = 22, pw = 50, ph = 40, tr = `rotate(-4 60 42)`;
    let frayed = ''; for (let i = 0; i < 9; i++) frayed += `M${f(14 + i * 10)} 75.5l${f(J(r, 3))} ${f(2 + r() * 2)}`;
    let warp = ''; for (let i = 0; i < 12; i++) warp += `M${f(14 + i * 8)} 12V74`;
    let cross = ''; for (let i = 0; i < 6; i++) { const x = px + 6 + i * 7.6; cross += `M${f(x)} ${py - 3}l${f(5 + J(r, 1))} ${f(ph + 6)}`; }
    return shadow(cloth) + `<path d="${cloth}" fill="url(#${paper()})" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>`
      + `<path d="${warp}" stroke="${PAL.sepia}" stroke-width=".3" opacity=".4"/><path d="${cloth}" fill="url(#${h})" opacity=".35"/>`
      + `<path d="${frayed}" stroke="${INK}" stroke-width=".6"/>`
      + `<g transform="${tr}"><path d="M${px + 1.6} ${py + 2}h${pw}v${ph}h${-pw}Z" fill="${INK}" opacity=".4"/><path d="M${px} ${py}h${pw}v${ph}h${-pw}Z" fill="url(#${o})" stroke="${INK}" stroke-width="1.3"/>`
      + `<path d="M${px} ${py + ph}h${pw}v${-ph}" fill="none" stroke="#f3d68c" stroke-width=".8" opacity=".8" transform="translate(.7 .7)"/><path d="M${px} ${py}h${pw}v${ph}h${-pw}Z" fill="url(#${h})" opacity=".4"/>`
      + stitches(px + 3, py + 3, px + pw - 3, py + 3, 10, .55, r) + stitches(px + 3, py + ph - 3, px + pw - 3, py + ph - 3, 10, .55, r)
      + stitches(px + 3, py + 3, px + 3, py + ph - 3, 8, .55, r) + stitches(px + pw - 3, py + 3, px + pw - 3, py + ph - 3, 8, .55, r)
      + `<path d="${cross}" stroke="${PAL.oxblood}" stroke-width="1.7" stroke-linecap="round" stroke-dasharray="4 2.6" fill="none"/></g>`;
  } };

// ---- hedge: three paper strips, each shorter than the last; the word lettered on the first, a rubbed place on the second, nothing on the third; the figure stays on all three
ART['spec-hedge'] = { view: VIEW, frame: false, plate: false,
  label: () => 'three paper strips, each shorter than the one above: the first carries the word probably and a figure, the second only a smudge where the word was, the third only the figure',
  draw(t) {
    const r = rng(t.id), h = hatch(); let s = '';
    const strip = (x, y, w, hh, rot, body) => { const d = pts([[x, y + J(r, 1)], [x + w, y + J(r, 1)], [x + w + J(r, 1.4), y + hh], [x, y + hh + J(r, 1)]]);
      return `<g transform="rotate(${rot} ${f(x + w / 2)} ${f(y + hh / 2)})">${shadow(d)}<path d="${d}" fill="url(#${paper()})" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/><path d="M${x} ${y + hh}h${w}" stroke="${PAL.brassHi}" stroke-width=".8" opacity=".8"/>${body}</g>`; };
    const fig = (x, y, sz) => letters('412', 'sign', sz * .85, { x, y, anchor: 'end', fill: INK });
    const lines = (x, y, w, n) => { let d = ''; for (let i = 0; i < n; i++) d += `M${x} ${f(y + i * 3.4)}h${f(w * (i === n - 1 ? .5 : .9 + J(r, .2)))}`; return `<path d="${d}" stroke="${PAL.sepia}" stroke-width=".9" stroke-linecap="round" opacity=".7"/>`; };
    s += strip(8, 6, 104, 26, -1.2, letters('probably', 'ital', 12, { x: 14, y: 22, fill: PAL.oxblood }) + lines(14, 27, 60, 1) + fig(104, 25, 15));
    s += strip(18, 38, 76, 20, 1.4, `<ellipse cx="34" cy="48" rx="13" ry="3.6" fill="url(#${h})" opacity=".8"/><ellipse cx="34" cy="48" rx="13" ry="3.6" fill="${PAL.sepia}" opacity=".12"/>` + lines(26, 54, 36, 1) + fig(88, 54, 13));
    s += strip(30, 64, 50, 14, -.8, fig(75, 75, 10) + `<path d="M36 72h22" stroke="${PAL.sepia}" stroke-width=".9" stroke-linecap="round" opacity=".7"/>`);
    return s + pin(11, 9, 1.6);
  } };

// ---- menu: a bill-of-fare card of four identical ruled entries, a brass pointing finger at the first
ART['spec-menu'] = { view: VIEW, frame: false, plate: false,
  label: () => 'a bill-of-fare card of four identical ruled entries, with a brass pointing finger at the first',
  draw(t) {
    const r = rng(t.id), h = hatch(); const x = 40, y = 4, w = 66, hh = 76, tr = `rotate(1.6 ${x + w / 2} 42)`;
    let e = '';
    for (let i = 0; i < 4; i++) { const yy = 27 + i * 12.5;
      e += `<circle cx="${x + 8}" cy="${yy}" r="1.6" fill="${INK}"/><path d="M${x + 14} ${yy - 1.6}h26M${x + 14} ${yy + 2.4}h17" stroke="${INK}" stroke-width="1.5" stroke-linecap="round"/><path d="M${x + 44} ${yy + 2.4}h6" stroke="${PAL.sepia}" stroke-width="1" stroke-dasharray=".1 2" stroke-linecap="round"/><rect x="${x + 52}" y="${yy - 3}" width="7" height="6" fill="none" stroke="${INK}" stroke-width=".9"/>`
        + `<path d="M${x + 5} ${yy + 6.2}H${x + w - 5}" stroke="${PAL.sepia}" stroke-width=".4" opacity=".7"/>`; }
    return `<g transform="${tr}">${shadow(`M${x} ${y}h${w}v${hh}h${-w}Z`)}<path d="M${x} ${y}h${w}v${hh}h${-w}Z" fill="url(#${paper()})" stroke="${INK}" stroke-width="1.3"/><path d="M${x} ${y}h${w}v${hh}h${-w}Z" fill="url(#${h})" opacity=".18"/>`
      + `<rect x="${x + 3}" y="${y + 3}" width="${w - 6}" height="${hh - 6}" fill="none" stroke="${PAL.sepia}" stroke-width=".7"/><rect x="${x + 4.8}" y="${y + 4.8}" width="${w - 9.6}" height="${hh - 9.6}" fill="none" stroke="${PAL.sepia}" stroke-width=".3"/>`
      + `<path d="M${x + 16} 15h${w - 32}" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/><path d="M${x + 24} 19h${w - 48}" stroke="${PAL.oxblood}" stroke-width="1" stroke-linecap="round"/>${e}</g>`
      // the finger: a cuff, a brass hand, and a pointing forefinger, touching the first entry
      + `<g transform="translate(3.5 .5)"><path d="M6 29h5v14h-5Z" fill="${PAL.oxblood}" stroke="${INK}" stroke-width=".9"/><path d="M12 31h14c2-3 5-3 7-2l5 5.2c1 1.4-.2 3-1.6 2.6L33 37.2c-1 3-3 5-6 5H12Z" fill="url(#${brass()})" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/><path d="M14 40q8 1 14-2" stroke="${INK}" stroke-width=".5" opacity=".6" fill="none"/><path d="M15 33h9" stroke="${PAL.brassHi}" stroke-width=".7"/></g>`;
  } };

// ---- twins: two identical brass tags on two hooks of one rail, alike in all but where they hang
ART['spec-twins'] = { view: VIEW, frame: false, plate: false,
  label: () => 'two identical brass tags hanging on two hooks of one rail, alike in every way but their places',
  draw(t) {
    const r = rng(t.id), h = hatch(); const tag = (cx) => {
      const d = `M${cx - 11} 44h22v26q0 4-4 4h-14q-4 0-4-4Z`, top = `M${cx - 11} 44q0-8 11-8t11 8Z`;
      return `<path d="M${cx} 30V24" stroke="${PAL.oxblood}" stroke-width="2" stroke-linecap="round"/>` + shadow(`${d}${top}`, 1.8, 2.2)
        + `<path d="M${cx} 31Q${cx - 5} 33 ${cx - 6} 40M${cx} 31Q${cx + 5} 33 ${cx + 6} 40" stroke="${PAL.oxblood}" stroke-width="1.6" fill="none"/>`
        + `<path d="${d}${top}" fill="url(#${brass()})" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/><path d="${d}${top}" fill="url(#${h})" opacity=".3"/>`
        + `<circle cx="${cx}" cy="42" r="2.6" fill="${PAL.night}" stroke="${INK}" stroke-width=".8"/><rect x="${cx - 7}" y="51" width="14" height="14" rx="2" fill="none" stroke="${INK}" stroke-width=".9" opacity=".8"/><path d="M${cx - 4} 58h8" stroke="${INK}" stroke-width="1.3"/><path d="M${cx - 9.5} 46v26" stroke="${PAL.brassHi}" stroke-width=".9" opacity=".8"/>`; };
    const hook = (cx) => `<path d="M${cx} 12V22q0 4 4 4t4-4" stroke="${INK}" stroke-width="3.4" fill="none" stroke-linecap="round"/><path d="M${cx} 12V22q0 4 4 4t4-4" stroke="url(#${brass()})" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
    return `${shadow('M6 8h108v9H6Z')}<path d="M6 8h108v9H6Z" fill="#5a3d22" stroke="${INK}" stroke-width="1.3"/><path d="M6 8h108v9H6Z" fill="url(#${h})" opacity=".5"/><path d="M7 16.2h106" stroke="#a87a4a" stroke-width=".7"/>`
      + hook(30 - 4) + hook(86 - 4) + tag(30) + tag(86);
  } };
