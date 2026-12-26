// art-games.js: the four games, each its own idea in small, in a painted frame (L tier, view 340x200). (copied from the wall prototype; site: ES module, changes marked `site:`, see docs/builds-wall.md)
import { PAL, ART, hash, rng, uid, esc, r1, madeBy, named, joinS, labelFor, letters, measure, shared } from './core.js';
(() => {
  const P = PAL, D2R = Math.PI / 180, n360 = (x) => ((x % 360) + 360) % 360, f = (n) => Math.round(n * 10) / 10;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const pth = (d, fill = 'none', stroke = P.ink, sw = 1, x = '') => `<path d="${d}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}"` : ''}${x ? ' ' + x : ''}/>`;
  const dOf = (s) => (s.match(/ d="([^"]*)"/) || [, ''])[1];
  const circ = (x, y, r) => `M${f(x - r)},${f(y)}a${r},${r} 0 1,0 ${f(2 * r)},0a${r},${r} 0 1,0 ${f(-2 * r)},0Z`;
  const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];

  // shared defs for one picture: hatching (shade falls to the lower right: the lamp is upper left), brass, oak, paper grain
  // site: the four pictures' kit is the same for each, so it is drawn once in the page's sprite (core.js `shared`), not once a picture
  function kit(X) {
    const S = (k, make) => shared(k, make);
    const id = {
      h: S('gh', (i) => `<pattern id="${i}" width="2.2" height="2.2" patternUnits="userSpaceOnUse" patternTransform="rotate(-40)"><path d="M0 0V2.2" stroke="${P.ink}" stroke-width=".55"/></pattern>`),
      h2: S('gh2', (i) => `<pattern id="${i}" width="1.4" height="1.4" patternUnits="userSpaceOnUse" patternTransform="rotate(-40)"><path d="M0 0V1.4" stroke="${P.ink}" stroke-width=".55"/></pattern>`),
      bv: S('bv', (i) => `<linearGradient id="${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.brassHi}"/><stop offset=".45" stop-color="${P.brass}"/><stop offset="1" stop-color="${P.brassLo}"/></linearGradient>`),
      bh: S('bh', (i) => `<linearGradient id="${i}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${P.brassHi}"/><stop offset=".45" stop-color="${P.brass}"/><stop offset="1" stop-color="${P.brassLo}"/></linearGradient>`),
      bd: S('bd', (i) => `<linearGradient id="${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${P.brassHi}"/><stop offset=".5" stop-color="${P.brass}"/><stop offset="1" stop-color="${P.brassLo}"/></linearGradient>`),
      oak: S('oak', (i) => `<linearGradient id="${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#77532f"/><stop offset=".55" stop-color="#4c331d"/><stop offset="1" stop-color="#2c1d11"/></linearGradient>`),
      gr: S('gr', (i) => speckTile(i)),
    };
    id.defs = '';
    return id;
  }
  // paper grain as a still tile of specks: a turbulence filter under a moving part is recomputed every frame
  const speckTile = (id, S = 40) => { const r = rng('specks'), d = ['', '']; for (let i = 0; i < 900; i++) { const x = f(r() * S), y = f(r() * S), z = f(.25 + r() * .4); d[i % 2] += `M${x},${y}h${z}v${z}h${-z}Z`; }
    return `<pattern id="${id}" width="${S}" height="${S}" patternUnits="userSpaceOnUse">${pth(d[0], '#4d3a1f', '', 0, 'opacity=".55"')}${pth(d[1], '#5a4426', '', 0, 'opacity=".35"')}</pattern>`; };
  // a moving L picture: the shell's drop-shadow on the whole thing would be re-blurred every frame, so the same shadow is cast once
  // from a still box behind the (rectangular) frame, and the picture gets a layer of its own
  const stillShadow = (svg, a) => { const fr = svg.parentNode; svg.style.willChange = 'transform';
    if (!a || !fr || !fr.classList || !fr.classList.contains('fr') || fr.classList.contains('bare') || fr.querySelector('.stillsh')) return;
    const sh = document.createElement('span'); sh.className = 'stillsh'; sh.setAttribute('aria-hidden', 'true');
    sh.style.cssText = 'position:absolute;inset:0;box-shadow:0 14px 14px rgba(0,0,0,.5);pointer-events:none'; fr.prepend(sh); a.style.filter = 'none'; };
  // slow ambient motion is written to the picture 24 times a second (a film's rate): each write re-lays the page's layers, and a drift of a
  // few units a second looks the same at 24 as at 60 (on a mid phone this is the difference between a smooth wall and a halting one)
  const tick24 = (X, svg, fn) => { let acc = 0, slot = -1; X.tick(svg, (dt, t) => { acc += dt; const k = Math.floor(t * 24); if (k === slot) return; slot = k; fn(acc, t); acc = 0; }); };   // every picture writes on the same frames (the shared clock's t), so the frames between stay idle
  // the screen-reader words, kept true: the shell writes them once at load
  const relabel = (a, t, words) => { if (!a) return; const v = labelFor(t, words); /* site: the whole label, as the page's (core.js labelFor) */ if (a.getAttribute('aria-label') !== v) a.setAttribute('aria-label', v); };
  const grain = (n, x0, x1, y0, y1, col, op, seed) => { const r = rng(seed); let d = ''; for (let i = 0; i < n; i++) { const y = y0 + r() * (y1 - y0), x = x0 + r() * (x1 - x0), w = 10 + r() * 40; d += `M${f(x)},${f(y)}q${f(w / 2)},${f(r() * 2 - 1)} ${f(w)},0`; } return pth(d, 'none', col, .5, `opacity="${op}"`); };

  // ================= the sky: low-precision ephemeris =================
  // Moon: the short series of the Astronomical Almanac (about 0.3 deg). Sun and planets: JPL "Approximate Positions of the Planets",
  // Keplerian elements for 1800-2050 (J2000 ecliptic), turned to the ecliptic of date by general precession.
  const T_ = (ms) => (ms / 864e5 + 2440587.5 - 2451545) / 36525;
  const moonLon = (ms) => { const T = T_(ms), s = (a, b) => Math.sin(D2R * (a + b * T));
    return n360(218.32 + 481267.881 * T + 6.29 * s(134.9, 477198.85) - 1.27 * s(259.2, -413335.38) + 0.66 * s(235.7, 890534.23) + 0.21 * s(269.9, 954397.70) - 0.19 * s(357.5, 35999.05) - 0.11 * s(186.6, 966404.05)); };
  const EL = { me: [0.38709927, 0.00000037, 0.20563593, 0.00001906, 7.00497902, -0.00594749, 252.25032350, 149472.67411175, 77.45779628, 0.16047689, 48.33076593, -0.12534081],
    ve: [0.72333566, 0.00000390, 0.00677672, -0.00004107, 3.39467605, -0.00078890, 181.97909950, 58517.81538729, 131.60246718, 0.00268329, 76.67984255, -0.27769418],
    em: [1.00000261, 0.00000562, 0.01671123, -0.00004392, -0.00001531, -0.01294668, 100.46457166, 35999.37244981, 102.93768193, 0.32327364, 0, 0],
    ma: [1.52371034, 0.00001847, 0.09339410, 0.00007882, 1.84969142, -0.00813131, -4.55343205, 19140.30268499, -23.94362959, 0.44441088, 49.55953891, -0.29257343],
    ju: [5.20288700, -0.00011607, 0.04838624, -0.00013253, 1.30439695, -0.00183714, 34.39644051, 3034.74612775, 14.72847983, 0.21252668, 100.47390909, 0.20469106],
    sa: [9.53667594, -0.00125060, 0.05386179, -0.00050991, 2.48599187, 0.00193609, 49.95424423, 1222.49362201, 92.59887831, -0.41897216, 113.66242448, -0.28867794] };
  const helio = (k, T) => { const p = EL[k], a = p[0] + p[1] * T, e = p[2] + p[3] * T, I = (p[4] + p[5] * T) * D2R, L = p[6] + p[7] * T, w = p[8] + p[9] * T, O = p[10] + p[11] * T;
    const M = (n360(L - w + 180) - 180) * D2R; let E = M + e * Math.sin(M); for (let i = 0; i < 6; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E), om = (w - O) * D2R, Or = O * D2R, co = Math.cos(om), so = Math.sin(om), cO = Math.cos(Or), sO = Math.sin(Or), cI = Math.cos(I);
    return [(co * cO - so * sO * cI) * x + (-so * cO - co * sO * cI) * y, (co * sO + so * cO * cI) * x + (-so * sO + co * cO * cI) * y]; };
  const geoLon = (k, ms) => { const T = T_(ms), E = helio('em', T), pr = 1.39697 * T; if (k === 'su') return n360(Math.atan2(-E[1], -E[0]) / D2R + pr);
    const Q = helio(k, T); return n360(Math.atan2(Q[1] - E[1], Q[0] - E[0]) / D2R + pr); };
  const sign = (lon) => Math.floor(n360(lon) / 30);

  // the roll: one column a day (local noon), twelve lanes, one per sign; the Moon every day, Mercury every 2nd, Venus every 3rd, Mars every 5th; the Sun a long slot
  const SK = { dayW: 12, Rx: 113, x0: 62, x1: 262, ly0: 54, lh: 7, from: -9, to: 64 };
  const laneY = (s) => SK.ly0 + SK.lh * (s + .5);
  function skyRoll(now) {
    const t = new Date(now), days = [];
    for (let d = SK.from; d <= SK.to; d++) {
      const dt = new Date(t.getFullYear(), t.getMonth(), t.getDate() + d, 12), ms = dt.getTime(), dn = Math.round(ms / 864e5);
      const o = { d, day: dt.getDate(), mo: sign(moonLon(ms)), su: sign(geoLon('su', ms)), b: [] };
      if (dn % 2 === 0) o.b.push(['me', sign(geoLon('me', ms))]); if (dn % 3 === 0) o.b.push(['ve', sign(geoLon('ve', ms))]); if (dn % 5 === 0) o.b.push(['ma', sign(geoLon('ma', ms))]);
      o.lanes = new Set([o.mo, ...o.b.map((b) => b[1])]); days.push(o);
    }
    return days;
  }
  function skyRollSvg(days, X) {
    const { dayW, Rx } = SK; let holes = '', slot = '', nums = '', bars = '', run = null;
    const flush = (end) => { if (run) { const y = laneY(run.s); slot += `M${f(run.x)},${f(y - 1.2)}H${f(end)}a1.2,1.2 0 0 1 0,2.4H${f(run.x)}a1.2,1.2 0 0 1 0,-2.4Z`; } };
    for (const o of days) {
      const x = Rx + o.d * dayW;
      holes += circ(x, laneY(o.mo), 2.5);
      o.b.forEach(([k, s], i) => { if (s === o.mo) { holes += circ(x + (i % 2 ? 3.6 : -3.6), laneY(s), 1.7); } else holes += circ(x, laneY(s), 1.8); });
      if (!run || run.s !== o.su) { flush(x - 1); run = { s: o.su, x: x + 1 - dayW }; }
      nums += X.letters(String(o.day), 'ital', 6, { x, y: 144.6, anchor: 'middle', fill: P.sepia }); // site: lettering is <use>s now, not a path to merge
      if (o.day === 1) bars += `M${f(x - dayW / 2)},54V138`;
    }
    flush(Rx + SK.to * dayW + 5);
    return pth(bars, 'none', P.sepia, .6, 'opacity=".55" stroke-dasharray="1.5 1.5"') + pth(slot, '#2a1d0c', P.ink, .5) + pth(holes, '#24190b', P.ink, .55)
      + `<g opacity=".85">${nums}</g>` + pth(`M${Rx - 2.4},50.2H${Rx + 2.4}L${Rx},53.8Z`, P.oxblood, '', 0);
  }

  ART['game-sky'] = {
    view: [340, 200],
    draw(t, X) {
      const K = kit(X), now = X.now(), days = skyRoll(now), { Rx, x0, x1, ly0, lh } = SK, cp = X.uid('gc'), wall = X.uid('gw'), rl = X.uid('gr'), rr = X.uid('gr');
      const bx = (y) => 86 + 16 * (y - 50) / 96;
      let teeth = '', tsh = '';
      for (let i = 0; i < 12; i++) { const y = laneY(i), b = bx(y), d = `M${f(b)},${f(y - 1.9)}H${Rx - 3.2}q1.8,0 1.8,1.9t-1.8,1.9H${f(b)}Z`;
        tsh += `M${f(b)},${f(y + 1.2)}H${Rx - 2}v1.8H${f(b)}Z`; teeth += `<g class="tooth">${pth(d, `url(#${K.bv})`, P.ink, .6)}</g>`; }
      let lanes = ''; for (let i = 1; i < 12; i++) lanes += `M${x0},${ly0 + i * lh}H${x1}`;
      return `<defs>${K.defs}<clipPath id="${cp}"><rect x="${x0}" y="48" width="${x1 - x0}" height="100"/></clipPath>`
        + `<radialGradient id="${wall}" cx=".12" cy=".05" r="1.1"><stop offset="0" stop-color="#3b4a5c"/><stop offset=".5" stop-color="#1b2a3d"/><stop offset="1" stop-color="#0b1420"/></radialGradient>`
        + `<linearGradient id="${rr}" x1="0" x2="1"><stop offset="0" stop-color="#f6ead0"/><stop offset=".35" stop-color="${P.parchment}"/><stop offset=".8" stop-color="#b09868"/><stop offset="1" stop-color="#6d5a3a"/></linearGradient>`
        + `<linearGradient id="${rl}" x1="0" x2="1"><stop offset="0" stop-color="#e9dbb8"/><stop offset=".6" stop-color="#bfa67a"/><stop offset="1" stop-color="#5f4c30"/></linearGradient></defs>`
        // wall and table
        + `<rect width="340" height="200" fill="url(#${wall})"/>` + `<rect y="150" width="340" height="50" fill="#2b1d12"/>` + pth('M0,150H340', 'none', P.ink, 1) + grain(10, 0, 340, 154, 199, '#5a3e26', .7, 'skyt')
        + `<g transform="translate(-12 -8) scale(1.06)">` + pth('M306,36L318,46V194H34L22,184Z', `url(#${K.h})`, '', 0, 'opacity=".55"')
        // the box: rim, inner well, front board
        + pth('M22,26H306V164H22Z', `url(#${K.oak})`, P.ink, 1.2) + grain(14, 24, 304, 28, 162, '#2a1a0e', .45, 'skyb')
        + pth('M26,30H302V160H26Z', 'none', P.brassLo, .6, 'opacity=".8"') + pth('M32,36H296V154H32Z', '#120c07', P.ink, .8) + pth('M36,42H292V150H36Z', `url(#${K.bd})`, P.ink, .7)
        + [[40, 46], [288, 46], [40, 146], [288, 146]].map(([x, y]) => pth(circ(x, y, 1.5), P.brassLo, P.ink, .4)).join('')
        + pth('M22,164H306V184H22Z', '#3b2716', P.ink, 1.2) + pth('M28,169H300', 'none', P.brassLo, .8) + pth('M22,180H306', 'none', '#1c120a', 1.5)
        + pth('M160,170h8v10h-8z', `url(#${K.bv})`, P.ink, .6) + pth('M164,173.5a1.3,1.3 0 1 1 .01,0l.8,4h-1.6z', P.ink, '', 0)
        + pth('M22,26H306L296,36H32V154L22,164Z', '#f0d9a8', '', 0, 'opacity=".12"')
        // rolls
        + pth('M40,44H62V150H40Z', `url(#${rl})`, P.ink, .8) + pth('M262,44H292V150H262Z', `url(#${rr})`, P.ink, .9)
        + pth('M267,44V150M272,44V150', 'none', '#8a7550', .35, 'opacity=".6"')
        + pth('M48,39h6v6h-6zM48,149h6v6h-6zM273,39h8v6h-8zM273,149h8v6h-8z', `url(#${K.bv})`, P.ink, .6)
        // the paper strip, lanes ruled faintly; the roll's moving face
        + `<rect x="${x0 - 4}" y="50" width="${x1 - x0 + 6}" height="96" fill="${P.parchment}"/><rect x="${x0 - 4}" y="50" width="${x1 - x0 + 6}" height="96" fill="url(#${K.gr})"/>`
        + pth(lanes, 'none', P.sepia, .3, 'opacity=".35"')
        + `<g clip-path="url(#${cp})"><g class="roll">${skyRollSvg(days, X)}</g></g>`
        + pth(`M${x0 - 4},50H${x1}M${x0 - 4},146H${x1}`, 'none', P.ink, .8) + pth(`M${x1 - 30},50h30v96h-30z`, `url(#${K.h})`, '', 0, 'opacity=".12"')
        // the comb
        + pth(tsh, P.ink, '', 0, 'opacity=".35"')
        + pth('M64,46H86L102,148H64Z', `url(#${K.bd})`, P.ink, 1.1) + pth('M80,96L102,148H64V120Z', `url(#${K.h})`, '', 0, 'opacity=".35"') + pth('M67,49H84L99,145H67Z', 'none', P.brassLo, .5, 'opacity=".8"')
        + [[72, 56], [72, 138], [78, 97]].map(([x, y]) => pth(circ(x, y, 2.2), `url(#${K.bv})`, P.ink, .5) + pth(`M${x - 1.6},${y + 1}l3.2,-2`, 'none', P.ink, .5)).join('')
        + `<g class="teeth">${teeth}</g>`
        // the crank on the right side
        + pth('M306,95h8v6h-8z', `url(#${K.bv})`, P.ink, .7)
        + `<g class="crank" transform="rotate(0 314 98)">${pth('M314,98L314,86', 'none', P.ink, 5.2, 'stroke-linecap="round"')}${pth('M314,98L314,86', 'none', P.brass, 3.4, 'stroke-linecap="round"')}${pth(circ(314, 85, 4), `url(#${K.oak})`, P.ink, .9)}${pth('M312.4,83.4a2.2,2.2 0 0 1 2.4,-1', 'none', '#c49a6a', .8)}</g>`
        + pth(circ(314, 98, 4.2), `url(#${K.bd})`, P.ink, .9) + pth(circ(314, 98, 1.3), P.brassLo, '', 0) + '</g>';
    },
    live(svg, t, X, a) {
      stillShadow(svg, a);
      const roll = svg.querySelector('.roll'), crank = svg.querySelector('.crank'), teeth = [...svg.querySelectorAll('.tooth')];
      const dayNo = (ms) => { const d = new Date(ms); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
      let days = skyRoll(X.now()), today = dayNo(X.now()); const amp = new Array(12).fill(0); let off = 0, v = 0, att = false, back = false, last = 0;
      // a new local day: punch a fresh roll from the new today, shifted so the paper under the comb does not jump
      X.every(60e3, () => { const now = X.now(), dn = dayNo(now);
        if (dn !== today) { const k = dn - today; today = dn; days = skyRoll(now); roll.innerHTML = skyRollSvg(days, X);
          if (X.reduced) off = 0; else { off -= k; last -= k; } roll.setAttribute('transform', `translate(${f(-off * SK.dayW * 10) / 10},0)`); }
        relabel(a, t, skyLabel(now)); });
      tick24(X, svg, (dt, tm) => {
        const target = back ? -2.8 : att ? 1.2 : 0.2;                     // the rewind passes under three punched columns a second, not more
        v += (target - v) * Math.min(1, dt * (back ? 1.2 : 1.8)); off += v * dt;
        if (!back && off > SK.to - 14) back = true; if (back && off <= 0.05) { back = false; off = Math.max(off, 0); v = 0; }
        const k = Math.floor(off + 0.02); if (k > last && !back) { const o = days[k - SK.from]; if (o) o.lanes.forEach((s) => (amp[s] = 1)); } last = k;
        roll.setAttribute('transform', `translate(${f(-off * SK.dayW * 10) / 10},0)`); crank.setAttribute('transform', `rotate(${f(off * 180)} 314 98)`);
        for (let i = 0; i < 12; i++) { if (amp[i] > .01) { amp[i] *= Math.exp(-dt * 3.2); teeth[i].setAttribute('transform', `translate(0 ${f(-amp[i] * 1.1 * Math.cos(tm * 15) * 10) / 10})`); } else if (amp[i]) { amp[i] = 0; teeth[i].removeAttribute('transform'); } }
      });
      return { attend(on) { att = on; } };
    },
    // site: the build's label names the thing only; live() adds what the sky shows today, with the browser's time
    label: () => SKY
  };
  const SKY = 'A music box whose paper roll is punched from the sky';
  function skyLabel(now) { const ms = new Date(new Date(now).setHours(12, 0, 0, 0)).getTime();
      return `${SKY}: today the Moon is in ${SIGNS[sign(moonLon(ms))]}, the Sun in ${SIGNS[sign(geoLon('su', ms))]}, Mercury in ${SIGNS[sign(geoLon('me', ms))]}, Venus in ${SIGNS[sign(geoLon('ve', ms))]}, Mars in ${SIGNS[sign(geoLon('ma', ms))]}`; }

  // ================= the long supper: whale falls under a bell jar =================
  // one real day is seven whale-years. A whale lands each noon in New York. Feast (scavengers) for the first two years or so,
  // then a garden (bone worms, bacterial mats), then a reef (mussels, sponges, crabs) as it sinks into the floor.
  const etNow = (ms) => { const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(ms)).forEach((x) => (p[x.type] = +x.value));
    return { day: Math.round(Date.UTC(p.year, p.month - 1, p.day) / 864e5), h: p.hour + p.minute / 60 }; };
  function falls(ms) {
    const e = etNow(ms); let newest = e.day, age = e.h - 12; if (age < 0) { newest--; age += 24; }
    const list = []; for (let k = 0; k < 4; k++) list.push({ id: newest - k, hours: age + 24 * k });
    const toNext = 24 - age, desc = toNext < 4 ? { id: newest + 1, frac: 1 - toNext / 4 } : null;
    return { list, desc, age, toNext };
  }
  const SPOTS = [[158, 160, 1, 1], [256, 125, .56, -1], [250, 170, .8, -1], [142, 121, .5, 1]];
  const BONE = '#ddd0b2';
  function whale(Y, seed, drop) {
    const r = rng('whale' + seed), flesh = clamp(1 - Y / 3), feast = clamp(Y / .12) * clamp((3.2 - Y) / 1.6), garden = clamp((Y - 1) / 2.5) * clamp((17 - Y) / 6), reef = clamp((Y - 8) / 7);
    const bone = Y < 12 ? BONE : '#b9ab8c';
    const sp = (t) => [32 + 92 * t, -15 - 12 * t * (1 - t) * 1.6 + t * 7]; // spine from skull to tail
    let ribs = 'M3,-5Q18,-1 34,-5', vert = '', spines = '';
    for (let i = 0; i < 24; i++) { const t = i / 23, [x, y] = sp(t), w = 3.4 - 2 * t, h = 4.4 - 2.6 * t; vert += `M${f(x - w / 2)},${f(y - h / 2)}h${f(w * .8)}v${f(h)}h${f(-w * .8)}Z`; if (i < 15 && i % 2 === 0) spines += `M${f(x)},${f(y - h / 2)}l1.4,${f(-3.2 + t * 2)}`; }
    for (let i = 0; i < 11; i++) { const [x, y] = sp(.03 + i * .034); ribs += `M${f(x)},${f(y + 1)}Q${f(x + 9)},${f(y + 5)} ${f(x + 4 + i * .4)},-1.2`; }
    ribs += 'M40,-4l-6,3.5M42,-4l-4,4.5M44,-4l-1,4.6M46,-4l2,4';
    let s = `<g${drop ? ` transform="translate(0 ${f(drop)})"` : ''}>`;
    s += pth('M2,-8C10,-13 22,-15.5 33,-17L35,-11C24,-9 12,-6 2,-8Z', bone, P.ink, .6);
    s += pth(ribs, 'none', P.ink, 2.4, 'stroke-linecap="round"') + pth(ribs, 'none', bone, 1.3, 'stroke-linecap="round"') + pth(vert, bone, P.ink, .45) + pth(spines, 'none', bone, 1, 'stroke-linecap="round"');
    if (flesh > .02) s += `<g opacity="${f(flesh * .96 * 100) / 100}">`
      + pth('M1,-9C4,-22 30,-28 56,-27C82,-26 100,-18 116,-9C120,-11 125,-17 131,-20C130,-15 129,-11 129,-8C130,-5 132,-2 134,1C127,-1 121,-2 116,-3C100,0 60,0 30,0C12,0 1,-3 1,-9Z', '#56697a', P.ink, 1)
      + pth('M4,-5C20,-1 50,-1 80,-3C98,-4 108,-6 116,-7', 'none', '#8ea0ae', .6, 'opacity=".7"')
      + pth('M6,-3.5C20,-.5 34,0 46,-1M8,-2C20,0 30,.4 40,0', 'none', P.ink, .4, 'opacity=".6"')
      + pth('M1,-9C14,-2 80,-1 116,-3C121,-2 127,-1 134,1C127,-1 121,-2 116,-3C100,0 60,0 30,0C12,0 1,-3 1,-9Z', `url(#HATCH)`, '', 0, 'opacity=".5"')
      + pth('M38,-6C44,2 56,6 66,4C58,1 50,-3 45,-8Z', '#4a5c6b', P.ink, .8) + pth(circ(15, -13, 1.1), P.ink, '', 0) + pth('M10,-20C24,-26 50,-27 70,-25', 'none', '#a8b8c2', .8, 'opacity=".5"') + `</g>`;
    if (feast > .02) { let hag = ''; for (let i = 0; i < 9; i++) { const x = 8 + r() * 112, y = -2 - r() * 22, dir = r() < .5 ? 1 : -1, th = i / 9;
        const o = clamp((feast - th * .8) * 4); if (o > .02) hag += pth(`M${f(x)},${f(y)}q${2 * dir},-1.6 ${4 * dir},0t${4 * dir},0t${4 * dir},0`, 'none', '#d8b4a4', 1.3, `stroke-linecap="round" opacity="${f(o * 100) / 100}"`); }
      let amph = ''; for (let i = 0; i < 26; i++) amph += circ(r() * 130, -r() * 26, .45); s += `<g class="hag">${hag}</g>` + pth(amph, '#e8d6b8', '', 0, `opacity="${f(feast * .8 * 100) / 100}"`); }
    if (garden > .02) { const bins = ['', '', ''], mats = ['', '', ''];
      for (let i = 0; i < 30; i++) { const [x, y] = sp(r() * .9), b = i % 3, yy = y + r() * 10; bins[b] += `M${f(x)},${f(yy)}l-1.1,-2.8M${f(x)},${f(yy)}l0,-3.3M${f(x)},${f(yy)}l1.1,-2.8`; }
      for (let i = 0; i < 12; i++) { const x = 6 + r() * 120, b = i % 3; mats[b] += `M${f(x - 5)},0q5,${f(-2 - r() * 2)} ${f(10 + r() * 4)},0Z`; }
      for (let b = 0; b < 3; b++) { const o = clamp((garden - b * .25) * 2.5); if (o < .02) continue; s += pth(mats[b], '#e9eee4', '', 0, `opacity="${f(o * .7 * 100) / 100}"`) + pth(bins[b], 'none', '#c4453a', .8, `stroke-linecap="round" opacity="${f(o * 100) / 100}"`); } }
    if (reef > .02) { const mus = ['', '', ''], spo = ['', '', ''];
      for (let i = 0; i < 24; i++) { const [x] = sp(r()), b = i % 3, y = -r() * 6; mus[b] += `M${f(x)},${f(y)}a1.6,.9 ${f(r() * 180)} 1,0 .1,0Z`; }
      for (let i = 0; i < 9; i++) { const [x, y] = sp(r() * .95), b = i % 3, hh = 4 + r() * 6; spo[b] += `M${f(x)},${f(y)}q${f(r() * 2 - 1)},${f(-hh / 2)} 0,${f(-hh)}` + circ(x, y - hh - 1.2, 1.4); }
      for (let b = 0; b < 3; b++) { const o = clamp((reef - b * .25) * 2.5); if (o < .02) continue; s += pth(mus[b], '#2b2f3a', '#8d93a0', .3, `opacity="${f(o * 100) / 100}"`) + pth(spo[b], '#d9b16a', P.ink, .4, `opacity="${f(o * 100) / 100}"`); }
      if (reef > .5) s += pth('M70,-2c-3,-3 -1,-5 2,-5s5,2 2,5zM68,-3l-2,-2M74,-3l2,-2M67,-1l-2,1M75,-1l2,1', '#c0623a', P.ink, .5, `opacity="${f(clamp((reef - .5) * 3) * 100) / 100}"`); }
    return s + '</g>';
  }
  function supperFloor(ms, hatch) {
    const F = falls(ms), out = [];
    F.list.forEach((w) => { const Y = w.hours / 24 * 7, bury = clamp((Y - 20) / 6); if (bury >= 1) return; out.push({ id: w.id, Y, drop: bury * 30 }); });
    if (F.desc) out.push({ id: F.desc.id, Y: 0, fall: (1 - F.desc.frac) });
    out.sort((a, b) => SPOTS[((a.id % 4) + 4) % 4][1] - SPOTS[((b.id % 4) + 4) % 4][1]);
    return out.map((w) => { const [cx, fy, s, dir] = SPOTS[((w.id % 4) + 4) % 4], y = fy - (w.fall || 0) * 170, rot = (w.fall || 0) * 14 * dir, fog = 1 - (1 - s) * .5;
      return `<g transform="translate(${f(cx)} ${f(y)}) rotate(${f(rot)}) scale(${f(s * dir * 100) / 100} ${f(s * 100) / 100}) translate(-67 0)" opacity="${f(fog * 100) / 100}"><g clip-path="url(#FLOOR)">${whale(w.Y, w.id, w.drop)}</g></g>`; }).join('').replace(/url\(#HATCH\)/g, `url(#${hatch})`);
  }
  const SUPPER = 'A bell jar of sea floor';
  const supperLabel = (ms) => { const F = falls(ms), h = Math.floor(F.age), Y = F.age / 24 * 7, st = Y < 2.5 ? 'a feast for scavengers' : 'becoming a garden';
    return `${SUPPER}: the newest whale landed at noon New York time, ${h} hour${h === 1 ? '' : 's'} ago, and is ${st}; the older ones are gardens and reefs` + (F.desc ? '; the next whale is sinking now' : ''); };

  ART['game-supper'] = {
    view: [340, 200],
    draw(t, X) {
      const K = kit(X), ms = X.now(), jar = X.uid('gj'), sea = X.uid('gs'), glow = X.uid('gl'), spill = X.uid('gp'), fl = X.uid('gf'), wall = X.uid('gw'), gl2 = X.uid('gg');
      const dome = 'M88,172V86C88,46 136,26 200,26C264,26 312,46 312,86V172Z', r = rng('snow');
      let snow = ''; for (let i = 0; i < 30; i++) { const x = 92 + r() * 216, y = 26 + r() * 150; snow += circ(x, y, .35 + r() * .45) + circ(x, y - 160, .35 + r() * .4); }
      return `<defs>${K.defs}<clipPath id="${jar}"><path d="${dome}"/></clipPath><clipPath id="${fl}"><rect x="-80" y="-200" width="300" height="201"/></clipPath>`
        + `<radialGradient id="${wall}" cx=".1" cy=".7" r="1"><stop offset="0" stop-color="#3a3324"/><stop offset=".35" stop-color="#16202c"/><stop offset="1" stop-color="#080d15"/></radialGradient>`
        + `<linearGradient id="${sea}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c1e30"/><stop offset=".6" stop-color="#12293a"/><stop offset="1" stop-color="#16303a"/></linearGradient>`
        + `<radialGradient id="${spill}" cx="0" cy=".55" r=".9"><stop offset="0" stop-color="${P.lamp}" stop-opacity=".5"/><stop offset=".5" stop-color="${P.lamp}" stop-opacity=".16"/><stop offset="1" stop-color="${P.lamp}" stop-opacity="0"/></radialGradient>`
        + `<radialGradient id="${glow}"><stop offset="0" stop-color="${P.lamp}" stop-opacity=".85"/><stop offset=".25" stop-color="#ffb860" stop-opacity=".3"/><stop offset="1" stop-color="#ffb860" stop-opacity="0"/></radialGradient>`
        + `<linearGradient id="${gl2}" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".12" stop-color="#fff" stop-opacity=".04"/><stop offset=".85" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".1"/></linearGradient></defs>`
        + `<rect width="340" height="200" fill="url(#${wall})"/>`
        + `<g class="glow" style="transition:opacity .9s" opacity=".75"><circle cx="40" cy="140" r="95" fill="url(#${glow})"/></g>`
        + `<rect y="186" width="340" height="14" fill="#24180e"/>` + pth('M0,186H340', 'none', P.ink, 1) + grain(5, 0, 340, 189, 199, '#4a3220', .7, 'supt')
        + pth('M316,188L330,196H96L84,190Z', `url(#${K.h})`, '', 0, 'opacity=".5"')
        // inside the jar: the deep, the floor, the falls
        + `<g clip-path="url(#${jar})"><rect x="86" y="20" width="228" height="160" fill="url(#${sea})"/>`
        + pth('M86,114C120,108 150,112 180,108C220,103 262,112 314,106V175H86Z', '#22252a', '', 0) + pth('M86,114C120,108 150,112 180,108C220,103 262,112 314,106', 'none', '#3c3c38', .8)
        + pth('M86,132C126,127 170,131 210,127C250,123 284,130 314,126V175H86Z', '#2b2b28', '', 0) + pth('M86,152C130,147 170,150 210,147C250,144 284,149 314,146V175H86Z', '#34322b', '', 0)
        + pth('M86,114C120,108 150,112 180,108C220,103 262,112 314,106V175H86Z', `url(#${K.h})`, '', 0, 'opacity=".3"')
        + grain(18, 88, 312, 112, 172, '#5e5644', .6, 'supf')
        + `<g class="snow">${pth(snow, '#d8d2c0', '', 0, 'opacity=".55"')}</g>`
        + `<g class="falls">${supperFloor(ms, K.h).replace(/url\(#FLOOR\)/g, `url(#${fl})`)}</g>`
        + `<g class="shark" transform="translate(222 70)"><g opacity=".6">${pth('M-26,0C-18,-6 0,-7 12,-4L20,-9L19,-2C24,-1 26,1 26,2C18,4 0,5 -14,3C-20,2 -24,1 -26,0Z', '#1c2a33', P.ink, .7)}${pth('M-4,-6l3,-4l3,4', '#1c2a33', P.ink, .5)}</g></g>`
        + `<g class="spill" style="transition:opacity .9s" opacity=".7"><rect x="86" y="20" width="228" height="160" fill="url(#${spill})"/></g>`
        + `<rect x="260" y="20" width="56" height="160" fill="${P.night}" opacity=".3"/></g>`
        // the glass: rim, sheen, the lamp in it
        + pth(dome, `url(#${gl2})`, P.ink, 1.3) + pth('M97,166V90C97,58 128,38 164,33', 'none', '#fff', 1.6, 'opacity=".22" stroke-linecap="round"')
        + pth('M106,160V100', 'none', '#fff', .8, 'opacity=".18" stroke-linecap="round"') + pth('M112,66c3,-5 7,-8 11,-10', 'none', P.lamp, 2.2, 'opacity=".5" stroke-linecap="round"')
        + pth('M304,94V160', 'none', '#fff', .8, 'opacity=".12"')
        + pth(circ(200, 21, 5.5), `url(#${gl2})`, P.ink, 1) + pth('M197,18.5a3,3 0 0 1 3,-2', 'none', '#fff', 1, 'opacity=".5"')
        // the plinth
        + pth('M84,170H316V177H84Z', `url(#${K.bv})`, P.ink, 1) + pth('M88,177H312L308,188H92Z', `url(#${K.oak})`, P.ink, 1.1) + pth('M92,182H308', 'none', '#1d130b', .8)
        // the lamp
        + pth('M31,190L34,182H46L49,190Z', `url(#${K.bd})`, P.ink, .9) + pth('M38,182V174H42V182Z', `url(#${K.bv})`, P.ink, .7)
        + pth('M27,167C27,160 33,158 40,158C47,158 53,160 53,167C53,173 47,175 40,175C33,175 27,173 27,167Z', '#8a5a1e', P.ink, 1) + pth('M30,167C32,163 36,161 40,161', 'none', '#e7b36a', 1, 'opacity=".7"')
        + pth('M33,158H47V153H33Z', `url(#${K.bv})`, P.ink, .8)
        + `<g class="flame" style="transform-box:fill-box;transform-origin:50% 100%;transition:transform .9s"><path d="M40,151C36,147 37,142 40,137C43,142 44,147 40,151Z" fill="${P.lamp}"/><path d="M40,150C38.6,148 38.8,145 40,142.5C41.2,145 41.4,148 40,150Z" fill="#fff6d8"/></g>`
        + pth('M35,153C30,147 31,138 36,133L37,110H43L44,133C49,138 50,147 45,153Z', '#fff', P.ink, .9, 'fill-opacity=".1"') + pth('M37.5,147C35,143 35.5,138 38,135', 'none', '#fff', .8, 'opacity=".5"');
    },
    live(svg, t, X, a) {
      stillShadow(svg, a);
      const fallsG = svg.querySelector('.falls'), snow = svg.querySelector('.snow'), shark = svg.querySelector('.shark'), glow = svg.querySelector('.glow'), spill = svg.querySelector('.spill'), flame = svg.querySelector('.flame');
      const fl = (svg.querySelector('clipPath rect[height="201"]') || {}).parentNode, flId = fl && fl.id, hatch = (svg.querySelector('pattern') || {}).id;
      let sx = 222; const sharkOn = () => { const F = falls(X.now()); return F.age / 24 * 7 < 3.2; };
      const sh = () => shark.style.opacity = sharkOn() ? 1 : 0; shark.style.transition = 'opacity 3s'; sh();
      X.every(30000, () => { fallsG.innerHTML = supperFloor(X.now(), hatch).replace(/url\(#FLOOR\)/g, `url(#${flId})`); sh(); relabel(a, t, supperLabel(X.now())); });
      tick24(X, svg, (dt, tm) => {
        snow.setAttribute('transform', `translate(${f(Math.sin(tm * .2) * 2)} ${f((tm * 3) % 160)})`);
        sx -= dt * 5; if (sx < 50) sx = 350; shark.setAttribute('transform', `translate(${f(sx)} ${f(70 + Math.sin(tm * .5) * 3)})`);
        svg.querySelectorAll('.hag').forEach((g, i) => g.setAttribute('transform', `translate(${f(Math.sin(tm * 1.3 + i) * 1.5)} ${f(Math.cos(tm * .9 + i) * 1)})`));
        flame.style.transform = `scale(${1 + Math.sin(tm * 2.1) * .03 + (on ? .25 : 0)}, ${1 + Math.sin(tm * 1.7) * .05 + (on ? .35 : 0)})`;
      });
      let on = false;
      return { attend(o) { on = o; glow.setAttribute('opacity', o ? 1 : .75); spill.setAttribute('opacity', o ? 1 : .7); glow.style.opacity = o ? 1 : .75; spill.style.opacity = o ? 1 : .7; if (X.reduced) flame.style.transform = o ? 'scale(1.25,1.35)' : ''; } };
    },
    label: () => SUPPER   // site: the thing only; live() says how old the newest whale is
  };

  // ================= booth six: a camera obscura's ground glass, and the night clock =================
  ART['game-booth'] = {
    view: [340, 200],
    draw(t, X) {
      const K = kit(X), dc = X.uid('gd'), gg = X.uid('gq'), vg = X.uid('gv'), gas = X.uid('gl'), wall = X.uid('gw'), face = X.uid('gf'), now = new Date(X.now());
      const mins = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60, ha = mins / 2 % 360, ma = mins * 6 % 360, cx = 284, cy = 90, R = 40;
      const VP = [118, 96], g = { x0: 30, y0: 32, x1: 206, y1: 170 }, bw = { x0: 66, y0: 58, x1: 174, y1: 134 };
      let boards = ''; for (let i = 0; i <= 9; i++) { const xb = bw.x0 + (bw.x1 - bw.x0) * i / 9, xf = g.x0 - 30 + (g.x1 - g.x0 + 60) * i / 9; boards += `M${f(xb)},${bw.y1}L${f(xf)},${g.y1}`; }
      let ticks = ''; for (let i = 0; i < 60; i++) { const a = i * 6 * D2R, r0 = i % 5 ? R - 7 : R - 11, r1 = R - 5; ticks += `M${f(cx + Math.sin(a) * r0)},${f(cy - Math.cos(a) * r0)}L${f(cx + Math.sin(a) * r1)},${f(cy - Math.cos(a) * r1)}`; }
      const arc = (r) => `M${cx},${cy - r}A${r},${r} 0 0 1 ${cx},${cy + r}`;
      const doll = 'M141,93C140,86 144.5,83 148,83.6C152,84 155,88 154.4,93C154,98 150.5,100.5 147,100.4C143,100.2 141,97.4 141,93Z';
      return `<defs>${K.defs}<clipPath id="${gg}"><rect x="${g.x0}" y="${g.y0}" width="${g.x1 - g.x0}" height="${g.y1 - g.y0}"/></clipPath><clipPath id="${dc}"><rect x="140" y="76" width="28" height="58"/></clipPath>`
        + `<radialGradient id="${vg}" cx=".5" cy=".5" r=".72"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".78"/></radialGradient>`
        + `<radialGradient id="${gas}"><stop offset="0" stop-color="${P.lamp}" stop-opacity=".9"/><stop offset=".2" stop-color="#e8a850" stop-opacity=".35"/><stop offset="1" stop-color="#e8a850" stop-opacity="0"/></radialGradient>`
        + `<radialGradient id="${wall}" cx=".75" cy=".2" r="1"><stop offset="0" stop-color="#3a2c1d"/><stop offset="1" stop-color="#140e09"/></radialGradient>`
        + `<radialGradient id="${face}" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#f6ecd0"/><stop offset="1" stop-color="#cdb98c"/></radialGradient></defs>`
        + `<rect width="340" height="200" fill="url(#${wall})"/>` + grain(16, 0, 340, 2, 186, '#0e0905', .6, 'bthw')
        + `<rect y="188" width="340" height="12" fill="#22170d"/>` + pth('M0,188H340', 'none', P.ink, 1)
        + pth('M226,22L236,30V196H18L10,190Z', `url(#${K.h})`, '', 0, 'opacity=".55"')
        // the camera box
        + pth('M10,14H226V190H10Z', `url(#${K.oak})`, P.ink, 1.3) + grain(14, 12, 224, 16, 188, '#24170c', .5, 'bthc')
        + [[10, 14, 1, 1], [226, 14, -1, 1], [10, 190, 1, -1], [226, 190, -1, -1]].map(([x, y, a, b]) => pth(`M${x},${y}h${12 * a}v${3 * b}h${-9 * a}v${9 * b}h${-3 * a}Z`, `url(#${K.bd})`, P.ink, .6)).join('')
        + pth(`M${g.x0 - 5},${g.y0 - 5}H${g.x1 + 5}V${g.y1 + 5}H${g.x0 - 5}Z`, `url(#${K.bd})`, P.ink, 1)
        // the picture on the ground glass: the booth by gaslight
        + `<g clip-path="url(#${gg})"><rect x="${g.x0}" y="${g.y0}" width="${g.x1 - g.x0}" height="${g.y1 - g.y0}" fill="#4a3a28"/>`
        + pth(`M${g.x0},${g.y0}H${g.x1}L${bw.x1},${bw.y0}H${bw.x0}Z`, '#2a2016', '', 0)
        + pth(`M${g.x0},${g.y0}L${bw.x0},${bw.y0}V${bw.y1}L${g.x0},${g.y1}Z`, '#5a4630', '', 0)
        + pth(`M${g.x1},${g.y0}L${bw.x1},${bw.y0}V${bw.y1}L${g.x1},${g.y1}Z`, '#33271a', '', 0)
        + pth(`M${bw.x0},${bw.y0}H${bw.x1}V${bw.y1}H${bw.x0}Z`, '#4d3c29', '#21180f', .6)
        + pth(`M${g.x0},${g.y1}L${bw.x0},${bw.y1}H${bw.x1}L${g.x1},${g.y1}Z`, '#3d2e1e', '', 0) + pth(boards, 'none', '#1f170e', .6, 'opacity=".7"')
        + pth(`M${bw.x0},${bw.y0 + 42}H${bw.x1}M${g.x0},${g.y0 + 92}L${bw.x0},${bw.y0 + 42}M${g.x1},${g.y0 + 92}L${bw.x1},${bw.y0 + 42}`, 'none', '#21180f', .8)
        + pth(`M${bw.x0},${bw.y0}H${bw.x1}V${bw.y0 + 42}H${bw.x0}Z`, `url(#${K.h})`, '', 0, 'opacity=".18"')
        // window on the back wall: night outside
        + pth('M78,68H106V100H78Z', '#0f141a', '#21180f', 1.4) + pth('M92,68V100M78,84H106', 'none', '#3d2e1e', 1.2) + pth('M81,71l8,0', 'none', '#6a7a88', .5, 'opacity=".5"')
        // the door: dark beyond, the toy waiting in it, the door on its hinge
        + pth('M138,74H170V134H138Z', '#21180f', '', 0) + pth('M140,76H168V134H140Z', '#080605', '', 0)
        + `<g clip-path="url(#${dc})"><g class="doll" transform="translate(0 0)">${pth('M142,100C139,112 137,124 136,134H158C157,122 155,110 152,100Z', '#7d6e56', P.ink, .6)}${pth('M142,104C139,112 138,122 137,134', 'none', '#a89878', .5, 'opacity=".6"')}`
        + `${pth('M147,100V134', 'none', '#3a3020', .5, 'stroke-dasharray="1 1"')}${pth(doll, '#a09078', P.ink, .7)}${pth('M147.7,84V100', 'none', '#3a3020', .5, 'stroke-dasharray="1 .9"')}`
        + `${pth(circ(144.6, 90.6, 1.7) + circ(150.6, 93.4, 1.6), '#120d08', '#c8b890', .3)}${pth('M150.6,91.8L151,89.8', 'none', '#c8b890', .3)}`
        + `${pth('M143.4,96.8H151.4M144.2,95.9v1.8M145.6,95.9v1.8M147,95.9v1.8M148.4,95.9v1.8M149.8,95.9v1.8', 'none', '#1a120a', .4)}${pth('M152,104C155,112 157,120 156,130', 'none', '#7d6e56', 1.8, 'stroke-linecap="round"')}</g></g>`
        + `<g class="doorw" style="transform-box:view-box;transform-origin:168px 0;transition:transform 1s"><g class="door" transform="translate(168 0) scale(.7 1) translate(-168 0)">${pth('M140,76H168V134H140Z', '#3a2a1a', P.ink, .6)}${pth('M144,80H164V102H144ZM144,106H164V130H144Z', 'none', '#1e150c', .7)}${pth('M144,80H164V102H144Z', `url(#${K.h})`, '', 0, 'opacity=".25"')}${pth(circ(143.4, 106, 1.3), P.brass, '', 0)}<rect class="shade" x="140" y="76" width="28" height="58" fill="#000" opacity=".15"/></g></g>`
        // gas bracket on the left wall, and its light
        + pth('M44,78L56,80V82L44,81Z', `url(#${K.bv})`, P.ink, .5) + pth('M56,81C58,81 59,79 59,77', 'none', P.brass, 1.2)
        + `<g class="gas"><circle cx="59" cy="72" r="70" fill="url(#${gas})" opacity=".8"/><path class="fl" d="M59,76C56.5,74 56.8,71 59,68.5C61.2,71 61.5,74 59,76Z" fill="${P.lamp}"/></g>`
        + pth('M55,77C54,72 55.5,66 59,64C62.5,66 64,72 63,77Z', '#fff', '#c8b890', .4, 'fill-opacity=".14"')
        // the desk in front, a ledger on it
        + pth('M30,150L60,142H180L206,150V170H30Z', '#241a10', '#0e0a06', .8) + pth('M30,150L60,142H180L206,150Z', '#7a5c3c', '#16100a', .6) + pth('M30,150H206', 'none', '#a88458', .6, 'opacity=".7"')
        + pth('M84,146L112,144L118,148L88,150Z', '#c8b890', '#1a120a', .4) + pth('M88,147L114,145.4', 'none', '#6a5a40', .3)
        + `<rect x="${g.x0}" y="${g.y0}" width="${g.x1 - g.x0}" height="${g.y1 - g.y0}" fill="url(#${vg})"/>`
        + `<rect x="${g.x0}" y="${g.y0}" width="${g.x1 - g.x0}" height="${g.y1 - g.y0}" fill="#c9b78f" opacity=".12"/><rect x="${g.x0}" y="${g.y0}" width="${g.x1 - g.x0}" height="${g.y1 - g.y0}" fill="url(#${K.gr})" opacity=".35"/>`
        + pth(`M${(g.x0 + g.x1) / 2},${g.y0}V${g.y1}M${g.x0},${(g.y0 + g.y1) / 2}H${g.x1}`, 'none', '#e8dcc0', .35, 'opacity=".35"')
        + pth(`M${g.x0},${g.y0}L${g.x0 + 60},${g.y0}L${g.x0},${g.y0 + 50}Z`, '#fff', '', 0, 'opacity=".06"') + `</g>`
        + pth(`M${g.x0},${g.y0}H${g.x1}V${g.y1}H${g.x0}Z`, 'none', P.ink, 1)
        // the latch: a hasp across the side door, and a padlock
        + pth('M214,112h20v8h-20z', `url(#${K.bv})`, P.ink, .8) + pth(circ(218, 116, 1), P.ink, '', 0) + pth('M228,110h6v12h-6z', `url(#${K.bd})`, P.ink, .7)
        + pth('M226,122C226,114 238,114 238,122', 'none', P.ink, 3.8) + pth('M226,122C226,114 238,114 238,122', 'none', '#8a8a86', 2)
        + pth('M222,122H242L241,140C238,144 226,144 223,140Z', `url(#${K.bd})`, P.ink, 1) + pth('M232,128a1.6,1.6 0 1 1 .01,0l1,5h-2z', P.ink, '', 0)
        + pth('M226,140C230,143 236,143 240,140L241,140C238,144 226,144 223,140Z', `url(#${K.h})`, '', 0, 'opacity=".4"')
        // the clock
        + pth('M284,30V48', 'none', P.ink, 1.2) + pth(circ(284, 27, 3), 'none', P.brassLo, 1.4) + pth(circ(cx + 4, cy + 5, R + 4), P.ink, '', 0, 'opacity=".45"')
        + pth(circ(cx, cy, R + 3), `url(#${K.bd})`, P.ink, 1.2) + pth(circ(cx, cy, R - 2), `url(#${face})`, P.ink, .8)
        + pth(`${arc(R - 4.5)}`, 'none', P.oxblood, 3.4, 'opacity=".85"') + pth(ticks, 'none', P.ink, .9)
        + pth(`M${cx},${cy - R + 12}v-7M${cx - 1.4},${cy - R + 12}v-7M${cx + 1.4},${cy - R + 12}v-7`, 'none', P.ink, .9)
        + `<g class="hh" style="transform-box:view-box;transform-origin:${cx}px ${cy}px;transition:transform 1.2s cubic-bezier(.3,.6,.3,1)" transform="rotate(${f(ha)} ${cx} ${cy})">${pth(`M${cx - 1.6},${cy + 6}L${cx - 1},${cy - 14}C${cx - 4},${cy - 17} ${cx - 2},${cy - 21} ${cx},${cy - 23}C${cx + 2},${cy - 21} ${cx + 4},${cy - 17} ${cx + 1},${cy - 14}L${cx + 1.6},${cy + 6}Z`, P.ink, '', 0)}</g>`
        + `<g class="mh" style="transform-box:view-box;transform-origin:${cx}px ${cy}px;transition:transform 1.2s cubic-bezier(.3,.6,.3,1)" transform="rotate(${f(ma)} ${cx} ${cy})">${pth(`M${cx - 1.1},${cy + 8}L${cx - .5},${cy - R + 7}L${cx},${cy - R + 4.5}L${cx + .5},${cy - R + 7}L${cx + 1.1},${cy + 8}Z`, P.ink, '', 0)}</g>`
        + pth(circ(cx, cy, 2.6), `url(#${K.bd})`, P.ink, .6) + pth(`M${cx - 26},${cy - 26}a37,37 0 0 1 20,-11`, 'none', '#fff', 1.6, 'opacity=".35" stroke-linecap="round"');
    },
    live(svg, t, X, a) {
      stillShadow(svg, a);
      const door = svg.querySelector('.door'), shade = svg.querySelector('.door .shade'), doll = svg.querySelector('.doll'), fl = svg.querySelector('.gas .fl'), glow = svg.querySelector('.gas circle'), hh = svg.querySelector('.hh'), mh = svg.querySelector('.mh');
      let base = null, shown = -Infinity;
      X.every(15000, () => { const n = new Date(X.now()), m = n.getHours() * 60 + n.getMinutes() + n.getSeconds() / 60, day = Math.floor(n.getTime() / 864e5 - n.getTimezoneOffset() / 1440);
        if (base === null) base = day * 1440;
        // hands only ever go forward: when the local clock is set back (autumn), they stand still until the time catches up, as a clock is set back by stopping it
        const total = shown = Math.max(shown, day * 1440 + m);
        hh.style.transform = `rotate(${f((total - base) / 2)}deg)`; mh.style.transform = `rotate(${f((total - base) * 6)}deg)`; relabel(a, t, boothLabel(t, n)); });
      let o = .3, att = false, wait = 0;
      const setDoor = () => { door.setAttribute('transform', `translate(168 0) scale(${f((1 - o) * 1000) / 1000} 1) translate(-168 0)`); shade.setAttribute('opacity', f((.15 + o * .5) * 100) / 100); doll.setAttribute('transform', `translate(${f(-Math.max(0, o - .4) * 8)} 0)`); };
      tick24(X, svg, (dt, tm) => {
        if (att) { o += (0 - o) * Math.min(1, dt * 2.6); wait = 0; } else { wait += dt; if (wait > 3) o = Math.min(.82, o + dt / 45); }
        setDoor(); const fk = 1 + Math.sin(tm * 2.3) * .04 + Math.sin(tm * 5.1) * .02; fl.setAttribute('transform', `translate(59 76) scale(${f(fk * 100) / 100}) translate(-59 -76)`); glow.setAttribute('opacity', f((.74 + Math.sin(tm * 1.9) * .05) * 100) / 100);
      });
      const dw = svg.querySelector('.doorw');
      return { attend(on) { att = on; if (X.reduced) dw.style.transform = on ? 'scale(1.42,1)' : ''; } };
    },
    label: (t) => boothLabel(t, null)   // site: the thing only; live() says whether the shift is on
  };
  function boothLabel(t, n) { const h = n ? n.getHours() : -1; return `A camera obscura looking into a gaslit booth with a door, and a clock whose night shift, midnight to six, is marked in red${n ? (h < 6 ? '; the shift is on now' : '; the shift is off now') : ''}${t.facts && t.facts.open === false && typeof t.facts.access !== 'string' ? '. Locked: by invitation only' : ''}`; }   // site: 'Locked' is not said again where the label says its access

  // ================= night shift at the relay: three creatures in a locked cabinet =================
  // their rules: the coil creeps toward the glass only while nobody is looking, and holds still while watched;
  // the sounder swings on its own steady beat whatever you do; the lens follows the pointer.
  // the lantern burns while you look; the gauge is its oil, which drains while lit and slowly fills while dark.
  ART['game-relay'] = {
    view: [340, 200],
    draw(t, X) {
      const K = kit(X), bay = X.uid('gb'), lit = X.uid('gl'), lg = X.uid('gl'), wall = X.uid('gw'), glass = X.uid('gq');
      const bays = [[60, 141], [147, 228], [234, 316]], by0 = 38, by1 = 176;
      const coil = (cx, cy, n, rx) => { let d = ''; for (let i = 0; i < n; i++) d += `M${cx - rx},${cy - i * 3.6}a${rx},3.4 0 1,0 ${2 * rx},0a${rx},3.4 0 1,0 ${-2 * rx},0`; return d; };
      let gt = ''; for (let i = 0; i <= 10; i++) { const a = (-130 + 26 * i) * D2R; gt += `M${f(188 + Math.sin(a) * 8)},${f(20 - Math.cos(a) * 8)}L${f(188 + Math.sin(a) * 10.5)},${f(20 - Math.cos(a) * 10.5)}`; }
      const creeper = `<g class="creep" transform="translate(101.4 164.9) scale(.86)">`
        + pth('M-14,-2C-22,0 -28,4 -30,10M12,-2C20,0 26,3 30,9M-4,0C-6,6 -8,10 -12,14', 'none', P.ink, 3.4, 'stroke-linecap="round"') + pth('M-14,-2C-22,0 -28,4 -30,10M12,-2C20,0 26,3 30,9M-4,0C-6,6 -8,10 -12,14', 'none', '#3a2c20', 2, 'stroke-linecap="round"')
        + pth(coil(0, -3, 4, 17), '#2b2119', P.ink, 1) + pth('M-14,-5a17,3.4 0 0 1 14,-2.6M-14,-8.6a17,3.4 0 0 1 14,-2.6M-14,-12.2a17,3.4 0 0 1 14,-2.6M-14,-15.8a17,3.4 0 0 1 14,-2.6', 'none', '#c07a44', .7, 'opacity=".8"')
        + pth('M6,-16C16,-30 -8,-36 2,-52', 'none', P.ink, 4.4, 'stroke-linecap="round"') + pth('M6,-16C16,-30 -8,-36 2,-52', 'none', '#3a2c20', 2.8, 'stroke-linecap="round"') + pth('M9,-22C11,-27 6,-31 3,-34', 'none', '#c07a44', .6)
        + `<g class="head">${pth('M-11,-50C-11,-63 -5,-68 2,-68C9,-68 15,-63 15,-50L17,-47H-13Z', '#7fa79a', P.ink, 1, 'fill-opacity=".75"')}${pth('M-12,-53H16M-10,-58H14', 'none', '#2f4a44', .6)}`
        + `${pth(circ(2, -58, 3.2), '#1a0f0a', '', 0)}${pth(circ(1, -59, 1), P.lamp, '', 0)}${pth('M-7,-62C-6,-65 -3,-66 0,-66.5', 'none', '#fff', 1.1, 'opacity=".6" stroke-linecap="round"')}</g></g>`;
      const swinger = `<g class="swing" transform="rotate(8 188 40)">` + pth('M188,40V92', 'none', P.ink, 3.4) + pth('M188,40V92', 'none', '#3a2c20', 2) + pth('M187,48l2,4M187,60l2,4M187,72l2,4', 'none', '#c07a44', .6)
        + pth('M172,92H204V101H172Z', '#5a2e1c', P.ink, 1) + pth('M174,94H202', 'none', '#8a4c30', .6)
        + pth('M176,101h7v13h-7zM193,101h7v13h-7z', '#a8643a', P.ink, .8) + pth('M176,104h7M176,107h7M176,110h7M193,104h7M193,107h7M193,110h7', 'none', '#5a2e1c', .4)
        + `<g class="arm">${pth('M174,115H202V118H174Z', `url(#${K.bv})`, P.ink, .7)}</g>`
        + pth('M178,92v-3h4v3M194,92v-3h4v3', `url(#${K.bv})`, P.ink, .5) + pth(circ(180, 96.5, 1.3) + circ(196, 96.5, 1.3), `url(#${K.bv})`, P.ink, .4)
        + pth('M172,98C166,110 168,124 164,136M204,98C210,112 208,126 212,138M188,118C186,130 190,140 188,150', 'none', P.ink, 2.8, 'stroke-linecap="round"') + pth('M172,98C166,110 168,124 164,136M204,98C210,112 208,126 212,138M188,118C186,130 190,140 188,150', 'none', '#3a2c20', 1.5, 'stroke-linecap="round"')
        + pth('M160,136h8l-1,5h-6zM208,138h8l-1,5h-6zM184,150h8l-1,5h-6z', '#7fa79a', P.ink, .7, 'fill-opacity=".8"') + `</g>`;
      const follower = `<g class="follow">` + pth('M263,170V138C263,135 287,135 287,138V170Z', '#a7c4b8', P.ink, 1, 'fill-opacity=".35"') + pth('M264,148H286V169H264Z', '#4b5e3a', '', 0, 'opacity=".7"')
        + pth('M269,134V164M281,134V160', 'none', '#555', 2.4) + pth('M269,134V164M281,134V160', 'none', '#999', .8) + pth('M267,131h4v4h-4zM279,131h4v4h-4z', `url(#${K.bv})`, P.ink, .5)
        + pth('M266,140V166', 'none', '#fff', 1, 'opacity=".35"')
        + pth('M269,131C268,124 280,122 276,116C272,110 282,108 278,102M281,131C282,124 272,120 276,116', 'none', P.ink, 3.2, 'stroke-linecap="round"') + pth('M269,131C268,124 280,122 276,116C272,110 282,108 278,102M281,131C282,124 272,120 276,116', 'none', '#3a2c20', 1.8, 'stroke-linecap="round"')
        + `<g class="lhead" transform="rotate(0 277 100)">${pth('M262,80H292V101H262Z', '#5a2e1c', P.ink, 1)}${pth('M262,80H292V84H262Z', '#7a4028', '', 0)}${pth('M266,80V74M288,80V72', 'none', P.ink, 1.6)}${pth(circ(266, 73.5, 1.6) + circ(288, 71.5, 1.6), `url(#${K.bv})`, P.ink, .5)}`
        + `${pth(circ(277, 91, 8.4), `url(#${K.bd})`, P.ink, .9)}${pth(circ(277, 91, 6.4), '#cfe0d4', P.ink, .6)}<g class="pupil">${pth(circ(277, 91, 3.2), '#1a0f0a', '', 0)}${pth(circ(276, 90, .9), P.lamp, '', 0)}</g>${pth('M272.4,88a5,5 0 0 1 3,-3', 'none', '#fff', 1, 'opacity=".7"')}</g></g>`;
      return `<defs>${K.defs}<radialGradient id="${wall}" cx=".05" cy=".15" r="1.1"><stop offset="0" stop-color="#3c3426"/><stop offset=".4" stop-color="#1a2230"/><stop offset="1" stop-color="#0a0f17"/></radialGradient>`
        + `<radialGradient id="${lit}" cx="-.05" cy=".05" r="1.25"><stop offset="0" stop-color="${P.lamp}" stop-opacity=".55"/><stop offset=".55" stop-color="#e0a050" stop-opacity=".16"/><stop offset="1" stop-color="#e0a050" stop-opacity="0"/></radialGradient>`
        + `<radialGradient id="${lg}"><stop offset="0" stop-color="${P.lamp}" stop-opacity=".9"/><stop offset=".3" stop-color="#ffb860" stop-opacity=".25"/><stop offset="1" stop-color="#ffb860" stop-opacity="0"/></radialGradient>`
        + `<linearGradient id="${glass}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".3" stop-color="#fff" stop-opacity=".02"/><stop offset=".62" stop-color="#fff" stop-opacity="0"/><stop offset=".7" stop-color="#fff" stop-opacity=".07"/><stop offset=".78" stop-color="#fff" stop-opacity="0"/></linearGradient>`
        + `<clipPath id="${bay}">${bays.map(([a, b]) => `<rect x="${a}" y="${by0}" width="${b - a}" height="${by1 - by0}"/>`).join('')}</clipPath></defs>`
        + `<rect width="340" height="200" fill="url(#${wall})"/>` + `<rect y="192" width="340" height="8" fill="#1d140c"/>` + pth('M0,192H340', 'none', P.ink, 1)
        + `<g class="lglow" style="transition:opacity .8s" opacity=".55"><circle cx="24" cy="44" r="80" fill="url(#${lg})"/></g>`
        + pth('M326,14L334,22V198H58L50,194Z', `url(#${K.h})`, '', 0, 'opacity=".55"')
        // the cabinet
        + pth('M50,26H326V194H50Z', `url(#${K.oak})`, P.ink, 1.3) + grain(16, 52, 324, 28, 192, '#22150b', .5, 'rlyc')
        + pth('M44,8H332V26H44Z', `url(#${K.oak})`, P.ink, 1.2) + pth('M44,22H332', 'none', '#1c1209', 1.2) + pth('M46,10H330', 'none', '#9a7048', .6, 'opacity=".6"')
        + pth('M54,178H322V192H54Z', '#3a2616', P.ink, .8)
        + `<g clip-path="url(#${bay})"><rect x="58" y="${by0}" width="260" height="${by1 - by0}" fill="#0e1520"/>`
        + bays.map(([a, b]) => pth(`M${a},${by1 - 8}H${b}V${by1}H${a}Z`, '#1c1610', '', 0) + pth(`M${a},${by0}H${b}V${by0 + 6}H${a}Z`, `url(#${K.h2})`, '', 0, 'opacity=".6"') + pth(`M${a},${by0}H${a + 6}V${by1}H${a}Z`, `url(#${K.h})`, '', 0, 'opacity=".5"')).join('')
        + creeper + swinger + follower
        + `<g class="lit" style="transition:opacity .8s" opacity=".45"><rect x="58" y="${by0}" width="260" height="${by1 - by0}" fill="url(#${lit})"/></g>`
        + bays.map(([a, b]) => `<rect x="${a}" y="${by0}" width="${b - a}" height="${by1 - by0}" fill="url(#${glass})"/>`).join('') + `</g>`
        + bays.map(([a, b]) => pth(`M${a},${by0}H${b}V${by1}H${a}Z`, 'none', P.ink, 1.4) + pth(`M${a - 2},${by0 - 2}H${b + 2}V${by1 + 2}H${a - 2}Z`, 'none', '#8a6440', .6, 'opacity=".7"')).join('')
        // keyholes and the hasp with its padlock
        + [143.8, 230.8].map((x) => pth(`M${x - 2.4},104h4.8v12h-4.8z`, `url(#${K.bv})`, P.ink, .5) + pth(`M${x},108a1,1 0 1 1 .01,0l.6,3h-1.2z`, P.ink, '', 0)).join('')
        + pth('M308,100h20v8h-20z', `url(#${K.bv})`, P.ink, .8) + pth('M322,98h6v12h-6z', `url(#${K.bd})`, P.ink, .7)
        + pth('M319,110C319,102 331,102 331,110', 'none', P.ink, 3.6) + pth('M319,110C319,102 331,102 331,110', 'none', '#8a8a86', 1.8)
        + pth('M316,110H334L333,127C330,131 320,131 317,127Z', `url(#${K.bd})`, P.ink, 1) + pth('M325,115a1.5,1.5 0 1 1 .01,0l.9,5h-1.8z', P.ink, '', 0)
        // the reserve gauge on the cornice
        + pth(circ(189.5, 22, 14), P.ink, '', 0, 'opacity=".4"') + pth(circ(188, 20, 14), `url(#${K.bd})`, P.ink, 1) + pth(circ(188, 20, 11), P.parchment, P.ink, .6)
        + pth(`M${f(188 + Math.sin(-130 * D2R) * 9)},${f(20 - Math.cos(-130 * D2R) * 9)}A9,9 0 0 1 ${f(188 + Math.sin(-90 * D2R) * 9)},${f(20 - Math.cos(-90 * D2R) * 9)}`, 'none', P.oxblood, 2.4) + pth(gt, 'none', P.ink, .7)
        + `<g class="needle" transform="rotate(125 188 20)">${pth('M187.3,22L188,10.5L188.7,22Z', P.ink, '', 0)}</g>` + pth(circ(188, 20, 1.6), `url(#${K.bv})`, P.ink, .4)
        // the lantern on its hook, upper left
        + pth('M14,4H30V7H22V14', 'none', P.ink, 1.6) + pth('M17,18C17,13 27,13 27,18', 'none', P.ink, 1.1)
        + pth('M13,26L18,18H26L31,26Z', `url(#${K.bd})`, P.ink, .9) + pth('M12,26H32V29H12Z', `url(#${K.bv})`, P.ink, .7)
        + pth('M14,29C10,38 10,52 14,60H30C34,52 34,38 30,29Z', '#ffe6a8', P.ink, .9, 'fill-opacity=".22"')
        + `<g class="lflame" style="transform-box:fill-box;transform-origin:50% 100%;transition:transform .8s" transform="scale(1)"><path d="M22,52C19,49 19.5,44 22,40C24.5,44 25,49 22,52Z" fill="${P.lamp}"/><path d="M22,51C21,49.5 21,47 22,45C23,47 23,49.5 22,51Z" fill="#fff6d8"/></g>`
        + pth('M16,30V60M28,30V60M22,29V40M12,44H32', 'none', P.ink, .8, 'opacity=".8"') + pth('M17,33C15,40 15,48 17,55', 'none', '#fff', 1, 'opacity=".4"')
        + pth('M12,60H32V67C28,70 16,70 12,67Z', `url(#${K.bd})`, P.ink, .9);
    },
    live(svg, t, X, a) {
      stillShadow(svg, a);
      const q = (s) => svg.querySelector(s), creep = q('.creep'), swing = q('.swing'), arm = q('.swing .arm'), head = q('.lhead'), pupil = q('.pupil'), needle = q('.needle'), lit = q('.lit'), lglow = q('.lglow'), lflame = q('.lflame');
      let att = false, z = .35, back = 0, oil = 1, na = 125, ang = 0, pa = 0, px = 0, py = 0, ptr = null, rap = 0;
      const onMove = (e) => { if (e.pointerType !== 'touch') ptr = { x: e.clientX, y: e.clientY, t: performance.now() }; };
      // the lens only watches the pointer while the cabinet is on screen; the listener goes when it scrolls away
      let watching = false; const watch = (on) => { if (on === watching) return; watching = on; if (on) addEventListener('pointermove', onMove, { passive: true }); else { removeEventListener('pointermove', onMove); ptr = null; } };
      if ('IntersectionObserver' in window) new IntersectionObserver((es) => es.forEach((e) => watch(e.isIntersecting)), { rootMargin: '80px' }).observe(svg); else watch(true);
      const light = () => { const l = att && oil > 0 ? 1 : .45 * (oil > 0 ? 1 : .4); lit.setAttribute('opacity', l); lglow.setAttribute('opacity', att && oil > 0 ? 1 : .55); lit.style.opacity = l; lglow.style.opacity = att && oil > 0 ? 1 : .55; lflame.style.transform = att && oil > 0 ? 'scale(1.3)' : oil > 0 ? 'scale(1)' : 'scale(.15)'; };
      tick24(X, svg, (dt, tm) => {
        // rule one: creeps while unwatched, still while watched; at the glass it raps and is drawn back on its cable
        if (back > 0) { back -= dt; z = Math.max(0, z - dt / 6); rap = Math.max(0, rap - dt); } else if (!att) { z += dt / 40; if (z >= 1) { z = 1; back = 6; rap = .8; } }
        const s = .72 + z * .4, shake = rap > 0 ? Math.sin(rap * 15) * rap * 1.6 : 0;          // two slow raps (2.4 a second), dying away
        creep.setAttribute('transform', `translate(${f(100 + z * 4 + shake)} ${f(160 + z * 14)}) scale(${f(s * 1000) / 1000})`);
        // rule two: a steady swing, a tick of the armature at each end
        const ph = Math.sin(tm * 2 * Math.PI / 3.2); swing.setAttribute('transform', `rotate(${f(ph * 14)} 188 40)`); arm.setAttribute('transform', Math.abs(ph) > .93 ? 'translate(0 -1.6)' : '');
        // rule three: the lens follows the pointer
        let ta = 0, tx = 0, ty = 0;
        if (ptr && performance.now() - ptr.t < 5000) { const r = svg.getBoundingClientRect(), lx = (ptr.x - r.left) / r.width * 340, ly = (ptr.y - r.top) / r.height * 200, dx = lx - 277, dy = ly - 91, d = Math.hypot(dx, dy) || 1;
          ta = clamp(dx / 6, -22, 22); tx = dx / d * 2.4; ty = dy / d * 2.4; }
        ang += (ta - ang) * Math.min(1, dt * 3); px += (tx - px) * Math.min(1, dt * 4); py += (ty - py) * Math.min(1, dt * 4);
        head.setAttribute('transform', `rotate(${f(ang)} 277 100)`); pupil.setAttribute('transform', `translate(${f(px)} ${f(py)})`);
        // the lantern burns while watched; its oil is the gauge
        const was = oil > 0; oil = clamp(oil + (att ? -dt / 120 : dt / 300)); if (was !== oil > 0 || (oil > 0 && oil < .02)) light();
        const target = -125 + 250 * oil; na += (target - na) * Math.min(1, dt * 2); needle.setAttribute('transform', `rotate(${f(na)} 188 20)`);
      });
      return { attend(on) { att = on; light(); } };
    },
    label: () => 'A locked cabinet of three creatures made of telegraph cable, glass and sounder boxes, each with its own rule, lit by a lantern whose oil gauge runs down while you watch'
  };
})();

export {};
