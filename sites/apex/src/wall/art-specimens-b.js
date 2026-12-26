// art-specimens-b.js: the research case's small objects report, hidden, gate, wait, tide (contract: art-specimens.js).
import { PAL, ART, rng, uid, shared, letters } from './core.js';
import { f, sheet, pin, shadow, brass, paper } from './art-specimens.js';

const V = [120, 84], K = PAL.ink;
// one ink-hatch pattern for all five
const hatch = () => shared('spb-h', (id) => `<pattern id="${id}" width="2.2" height="2.2" patternUnits="userSpaceOnUse" patternTransform="rotate(40)"><path d="M0 0V2.2" stroke="${K}" stroke-width=".6" opacity=".55"/></pattern>`);
const H = (d, o = 1) => `<path d="${d}" fill="url(#${hatch()})" opacity="${o}"/>`;
const lit = (d) => `<path d="${d}" stroke="#fbf3da" stroke-width=".6" fill="none" opacity=".8"/>`;
const jig = (r, n = .6) => (r() - .5) * n;
const mk = (label, draw) => ({ view: V, frame: false, plate: false, label, draw });

// ---- report: a ledger leaf and a slip, two records of one event
ART['spec-report'] = mk(() => 'a log book page with a ruled entry crossed in red, laid beside a slip with a tick: two records of one event',
  (t) => {
    const r = rng(t.id); let rules = '';
    for (let i = 0; i < 6; i++) rules += `M16 ${f(20 + i * 8 + jig(r))}H${f(62 + jig(r))}`;
    const led = sheet(10, 10, 56, 62, -1.5, `<path d="${rules}" stroke="${PAL.sepia}" stroke-width=".4"/><path d="M16 10V72" stroke="${PAL.oxblood}" stroke-width=".6"/>`
      + `<path d="M20 36.5H58" stroke="${K}" stroke-width="1.6" stroke-linecap="round"/><path d="M50 30.5l8 12M58 30.5l-8 12" stroke="${PAL.oxblood}" stroke-width="2.2" stroke-linecap="round"/>`
      + `<path d="M20 20.5H44M20 28.5H38M20 44.5H48M20 52.5H40" stroke="${K}" stroke-width=".8" opacity=".7"/>` + H('M10 66h56v6h-56Z', .6));
    const book = `<path d="M8 12h2v62h-2Z" fill="${PAL.navy}" stroke="${K}" stroke-width=".8"/>`;
    const slip = sheet(76, 20, 32, 42, 3, `<path d="M81 30H103M81 38H98" stroke="${K}" stroke-width=".8" opacity=".7"/><path d="M82 51l5 6 12-14" stroke="${PAL.navy}" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` + H('M76 56h32v6h-32Z', .5));
    return book + led + slip + pin(92, 22);
  });

// ---- hidden: a letter folded over its one line, a clip on it
ART['spec-hidden'] = mk(() => 'a letter with one line of writing half covered by a folded flap, held by a brass paper clip',
  (t) => {
    const r = rng(t.id); let ln = '';
    for (let i = 0; i < 4; i++) ln += `M30 ${f(18 + i * 5.5)}H${f(88 - r() * 14)}`;
    const body = sheet(22, 8, 76, 68, -2, `<path d="${ln}" stroke="${K}" stroke-width=".9" opacity=".6"/>`
      + `<path d="M30 46H80" stroke="${PAL.oxblood}" stroke-width="1.8" stroke-linecap="round"/><path d="M30 50.5H64" stroke="${PAL.oxblood}" stroke-width="1.8" stroke-linecap="round"/>`);
    const d = 'M20 49L100 45L98 78L22 78Z';
    const flap = `<g transform="rotate(-2 60 42)">${shadow(d, 1, -1.5)}<path d="${d}" fill="#dfcd9f" stroke="${K}" stroke-width=".9"/>${H('M22 60L98 57V78L22 78Z', .55)}${lit('M20.5 49L100 45')}<path d="M24 66H90" stroke="${PAL.sepia}" stroke-width=".4" opacity=".6"/></g>`;
    const clip = `<path d="M84 4V30Q84 34 88 34Q92 34 92 30V9Q92 5 88 5Q85 5 85 9V26" stroke="${K}" stroke-width="3.4" fill="none" stroke-linecap="round" transform="translate(.8 1)" opacity=".4"/><path d="M84 4V30Q84 34 88 34Q92 34 92 30V9Q92 5 88 5Q85 5 85 9V26" stroke="${K}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M84 4V30Q84 34 88 34Q92 34 92 30V9Q92 5 88 5Q85 5 85 9V26" stroke="url(#${brass()})" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;
    return body + flap + clip;
  });

// ---- gate: a railway semaphore, arm half raised, lamp of two lenses (one lit)
ART['spec-gate'] = mk(() => 'a railway signal post with its arm half raised and a lamp of two lenses, one lit amber and one dark',
  () => {
    const post = 'M54 18H62V74H54Z', lamp = 'M70 22H100V58H70Z';
    return `<path d="M20 74H104" stroke="${K}" stroke-width="1.6" stroke-linecap="round"/>` + shadow('M44 74H72V70H44Z')
      + `<path d="M44 74L48 66H68L72 74Z" fill="${PAL.sepia}" stroke="${K}" stroke-width=".9"/>`
      + shadow(post) + `<path d="${post}" fill="${PAL.oak}" stroke="${K}" stroke-width="1"/><path d="M55 19V73" stroke="${PAL.brassHi}" stroke-width=".5" opacity=".6"/>` + H('M58 18H62V74H58Z', .7)
      + `<g transform="rotate(-32 58 30)">${shadow('M8 25H58V35H8Z')}<path d="M8 25H58V35H8Z" fill="${PAL.oxblood}" stroke="${K}" stroke-width="1"/><path d="M14 25V35M20 25V35" stroke="${PAL.paper}" stroke-width="2.4"/>${H('M8 31H58V35H8Z', .7)}${lit('M9 25.5H57')}</g>`
      + `<circle cx="58" cy="30" r="3.6" fill="url(#${brass()})" stroke="${K}" stroke-width=".8"/>`
      + shadow(lamp) + `<path d="${lamp}" fill="${PAL.sepia}" stroke="${K}" stroke-width="1"/><path d="M70 22H100" stroke="${PAL.brassHi}" stroke-width=".6" opacity=".7"/>`
      + `<circle cx="85" cy="32" r="7.5" fill="${PAL.lamp}" stroke="${K}" stroke-width="1"/><circle cx="85" cy="32" r="12" fill="${PAL.lamp}" opacity=".18"/><path d="M80 30Q85 25 90 29" stroke="#fff6dc" stroke-width="1" fill="none"/>`
      + `<circle cx="85" cy="49" r="7.5" fill="${PAL.night}" stroke="${K}" stroke-width="1"/>` + H('M78 52A7.5 7.5 0 0 0 92 52Z', .8) + `<path d="M80 47Q83 44 86 45" stroke="${PAL.slate}" stroke-width=".7" fill="none"/>`
      + `<path d="M62 40H70M62 56H70" stroke="${K}" stroke-width="1.6"/>`;
  });

// ---- wait: tickets in a line to a window, two tags one heavier
ART['spec-wait'] = mk(() => 'four numbered tickets in a line to a brass-barred window, and two hanging tags, one of them heavier',
  () => {
    let tk = '';
    for (let i = 0; i < 4; i++) {
      const x = 8 + i * 15, y = 54 - i * 1.2, rot = [-4, 3, -2, 2][i];
      tk += sheet(x, y, 16, 20, rot, letters(String(i + 1), 'sign', 11, { x: x + 8, y: y + 15, anchor: 'middle', fill: i ? K : PAL.oxblood }) + `<path d="M${x} ${y + 3}h16" stroke="${PAL.sepia}" stroke-width=".4"/>`);
    }
    const win = `${shadow('M76 40H112V78H76Z')}<path d="M76 40H112V78H76Z" fill="${PAL.navy}" stroke="${K}" stroke-width="1"/><path d="M80 46H108V74H80Z" fill="${PAL.night}" stroke="url(#${brass()})" stroke-width="2"/><path d="M86 46V74M92 46V74M98 46V74M104 46V74" stroke="${PAL.brass}" stroke-width="1"/>${H('M80 62H108V74H80Z', .8)}<path d="M72 74H116" stroke="${K}" stroke-width="2"/>`;
    const tag = (x, y, w, h, word, heavy) => `<path d="M${x + w / 2} 0V${y}" stroke="${PAL.sepia}" stroke-width=".7"/>` + sheet(x, y, w, h, 0, letters(word, 'sign', 9.5, { x: x + w / 2, y: y + h / 2 + 3.4, anchor: 'middle', maxW: w - 4, fill: heavy ? PAL.paper : K }) + `<circle cx="${x + w / 2}" cy="${y + 3}" r="1" fill="${K}"/>`)
      .replace(/fill="url\(#[^"]+\)" stroke/, heavy ? `fill="${PAL.oxblood}" stroke` : '$&');
    return win + tk + tag(8, 6, 22, 14, 'now', 0) + tag(38, 6, 28, 22, 'week', 1);
  });

// ---- tide: a staff with foot marks, water above the forecast line
ART['spec-tide'] = mk(() => 'a tide staff marked in feet, with a dotted line for the forecast and the water standing above it',
  () => {
    let tk = '';
    for (let i = 0; i < 14; i++) tk += `M${i % 2 ? 36 : 32} ${f(10 + i * 4.8)}H44`;
    const water = 'M52 28Q64 25 76 28T104 28V78H52Z';
    return shadow('M24 6H44V78H24Z') + `<path d="M24 6H44V78H24Z" fill="${PAL.paper}" stroke="${K}" stroke-width="1"/><path d="${tk}" stroke="${K}" stroke-width="1"/><path d="M24 6V78" stroke="${PAL.oxblood}" stroke-width="3"/>`
      + `<path d="M44 28Q48 27 52 28V78H44Z" fill="${PAL.slate}" opacity=".7"/>`
      + `<path d="${water}" fill="${PAL.blueGrey}" stroke="${K}" stroke-width="1"/>${H(water, .8)}<path d="M52 28Q64 25 76 28T104 28" stroke="#cfe0e8" stroke-width=".9" fill="none"/>`
      + `<path d="M24 28H44" stroke="${K}" stroke-width="1.4"/><path d="M46 44H108" stroke="${PAL.parchment}" stroke-width="1.6" stroke-dasharray="1.2 3" stroke-linecap="round"/>`
      + `<path d="M24 44H44" stroke="${K}" stroke-width="1.4"/><path d="M82 28V44M79 31l3-3 3 3M79 41l3 3 3-3" stroke="${PAL.oxblood}" stroke-width="1.2" fill="none" stroke-linecap="round"/>`
      + `<rect x="20" y="76" width="28" height="4" fill="url(#${brass()})" stroke="${K}" stroke-width=".8"/>`;
  });
