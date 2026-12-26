// art-papers.js: the three research studies, each drawn as the study itself from its own counts (bottomuplabs.ai/research/<id>/, read 2026-12-25). (copied from the wall prototype; site: ES module, changes marked `site:`, see docs/builds-wall.md)
import { PAL, ART, hash, rng, uid, esc, r1, madeBy, named, joinS, letters, measure, shared } from './core.js';
//   wrong-note     a ledger sheet in a brass clip: 18 functions x 12 readings (2 versions x 3 notes x 2 readers) = 216, every one ticked.
//   arguing-note   a dossier with its seal broken, and its three pre-set checks pinned beside it: one passed, two stamped failed.
//   longer-prompts an oak tray of run slips in piles by prompt length (10, 40, 80 claims); a run that checked every claim has a dark edge;
//                  the block of ten numbered 31 to 40 is tied and set apart.
(() => {
  const f = (n) => Math.round(n * 100) / 100, cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ez = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const lin = (id, stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('')}</linearGradient>`;
  const hatch = (id, gap = 2.4, ang = -40, col = PAL.ink, w = .55, op = .6) => `<pattern id="${id}" width="${gap}" height="${gap}" patternUnits="userSpaceOnUse" patternTransform="rotate(${ang})"><path d="M0 0V${gap}" stroke="${col}" stroke-width="${w}" stroke-opacity="${op}"/></pattern>`;
  const BR = (id, v = true) => lin(id, [[0, PAL.brassHi], [.45, PAL.brass], [1, PAL.brassLo]], 0, 0, v ? 0 : 1, v ? 1 : 0);
  const OAK = (id) => lin(id, [[0, '#7a5631'], [.55, '#4f351e'], [1, '#2e1f12']], 0, 0, .35, 1);
  const grainF = (id, seed = 3) => `<filter id="${id}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="${seed}" result="n"/><feColorMatrix in="n" values="0 0 0 0 .35 0 0 0 0 .25 0 0 0 0 .12 .7 0 0 0 -.42" result="c"/><feComposite in="c" in2="SourceGraphic" operator="in" result="k"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="k"/></feMerge></filter>`;
  const woodGrain = (r, x0, x1, y0, y1, n, col = '#24160b', op = .5) => { let d = ''; for (let i = 0; i < n; i++) { const y = y0 + (i + .5) * (y1 - y0) / n + (r() - .5) * 4; d += `M${x0} ${f(y)}C${f(x0 + (x1 - x0) * .3)} ${f(y - 3 + r() * 6)} ${f(x0 + (x1 - x0) * .7)} ${f(y - 3 + r() * 6)} ${x1} ${f(y + r() * 4 - 2)}`; } return `<path d="${d}" fill="none" stroke="${col}" stroke-width=".6" opacity="${op}"/>`; };
  const pinHead = (x, y, u, r = 3.2) => `<circle cx="${f(x + 1.3)}" cy="${f(y + 1.5)}" r="${r}" fill="${PAL.ink}" opacity=".35"/><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${u})" stroke="${PAL.ink}" stroke-width=".8"/><circle cx="${f(x - r * .3)}" cy="${f(y - r * .3)}" r="${f(r * .3)}" fill="${PAL.brassHi}" opacity=".8"/>`;
  // ease p 0..1 toward a target over ms (rigid parts only: the caller turns p into transforms)
  const tween = (apply, ms, reduced) => { let p = 0, to = 0, raf = 0, last = 0;
    const step = (now) => { const dt = last ? Math.min(50, now - last) : 16; last = now; const d = dt / ms; p = to > p ? Math.min(to, p + d) : Math.max(to, p - d); apply(ez(p)); if (p !== to) raf = requestAnimationFrame(step); else { raf = 0; last = 0; } };
    return (on) => { to = on ? 1 : 0; if (reduced) { if (raf) cancelAnimationFrame(raf); raf = 0; p = to; apply(p); return; } if (!raf) { last = 0; raf = requestAnimationFrame(step); } };
  };
  // a hand tick, a hand cross
  const tickD = (x, y, s, r) => { const j = () => (r() - .5) * s * .25; return `M${f(x - s * .45 + j())} ${f(y + j())}L${f(x - s * .1 + j())} ${f(y + s * .38)}L${f(x + s * .5 + j())} ${f(y - s * .45 + j())}`; };

  // ===================================================================== 1. wrong note: the ledger of 216 verdicts, all right
  const W = { x0: 50, x1: 306, y0: 58, rows: 18, rh: 6, cols: 12 };
  ART['paper-wrong-note'] = { frame: false, plate: false, view: [340, 200],
    label: (t) => `${t.title}: a ledger sheet of 216 verdicts, 18 functions read 12 ways (clean or with a planted bug, under no note, a right note or a wrong note, by two readers). Every verdict is ticked right, even with no note at all, so the test was too easy to show an effect.`,
    draw(t) {
      const u = uid('pw'), r = rng('wrong-note');
      let s = `<defs>${OAK(u + 'o')}${BR(u + 'b')}${BR(u + 'bh', false)}${hatch(u + 'h')}${grainF(u + 'g', 4)}`
        + `<radialGradient id="${u}p" cx=".3" cy=".2" r="1"><stop offset="0" stop-color="#f7eed6"/><stop offset=".65" stop-color="${PAL.paper}"/><stop offset="1" stop-color="#d4c094"/></radialGradient>`
        + `${lin(u + 's', [[0, PAL.ink, .5], [1, PAL.ink, 0]])}</defs>`;
      // the board: oak, bevelled, shade to the lower right
      s += `<rect x="11" y="13" width="318" height="179" rx="6" fill="${PAL.ink}" opacity=".4"/>`
        + `<rect x="8" y="10" width="318" height="179" rx="6" fill="url(#${u}o)" stroke="${PAL.ink}" stroke-width="1.4"/>`
        + woodGrain(r, 12, 322, 14, 185, 10)
        + `<path d="M13 184V15H321" fill="none" stroke="#a87a4a" stroke-width="1.2" opacity=".6"/><path d="M321 15V184H13" fill="none" stroke="${PAL.ink}" stroke-width="1.2" opacity=".55"/>`
        + `<path d="M326 16V189H14L19 184H321V21Z" fill="url(#${u}h)"/>`;
      // the sheet (pivots a little in the clip on attend)
      let sh = `<rect x="22" y="24" width="292" height="160" fill="${PAL.ink}" opacity=".32" transform="translate(2.4 2.6)" class="pw-sd"/>`
        + `<rect x="22" y="24" width="292" height="160" fill="url(#${u}p)" stroke="${PAL.ink}" stroke-width="1" filter="url(#${u}g)"/>`
        + `<path d="M302 184L314 184L314 173Q308 180 302 184Z" fill="#c9b386" stroke="${PAL.ink}" stroke-width=".6" opacity=".9"/>`;
      // site: no heading lettered on the sheet: squeezed to fit, the title came out under 5px, and the brass plate under the board carries it whole
      // rules: navy row lines, oxblood margin, ink block dividers (six readings-blocks of two readers; double rule between clean and planted)
      const { x0, x1, y0, rows, rh, cols } = W, cw = (x1 - x0) / cols, yb = y0 + rows * rh;
      let rl = ''; for (let i = 0; i <= rows; i++) rl += `M30 ${f(y0 + i * rh)}H${x1 + 2}`;
      sh += `<path d="${rl}" stroke="${PAL.navy}" stroke-width=".45" opacity=".45"/>`
        + `<path d="M${x0 - 3} ${y0 - 9}V${yb + 4}M${x0 - 1.2} ${y0 - 9}V${yb + 4}" stroke="${PAL.oxblood}" stroke-width=".6" opacity=".8"/>`;
      let bl = '', fine = ''; for (let c = 1; c < cols; c++) { const x = f(x0 + c * cw); if (c % 2 === 0) bl += `M${x} ${y0 - 9}V${yb}`; else fine += `M${x} ${y0}V${yb}`; }
      const xm = x0 + 6 * cw;
      sh += `<path d="${fine}" stroke="${PAL.sepia}" stroke-width=".35" opacity=".5"/><path d="${bl}" stroke="${PAL.ink}" stroke-width=".6" opacity=".7"/>`
        + `<path d="M${f(xm - 1.2)} ${y0 - 11}V${yb + 2}M${f(xm + 1.2)} ${y0 - 11}V${yb + 2}" stroke="${PAL.ink}" stroke-width=".6"/>`
        + `<path d="M${x0} ${y0 - 9}H${x1}M${x0} ${y0}H${x1}" stroke="${PAL.ink}" stroke-width=".7"/>`;
      // the column heads: each block's note drawn as a tiny slip (none, a slip, a slip) - over both halves alike
      let hd = ''; for (let b = 0; b < 6; b++) { const cx = x0 + (b * 2 + 1) * cw; if (b % 3 === 0) { hd += `<circle cx="${f(cx)}" cy="${y0 - 4.5}" r="1" fill="${PAL.ink}" opacity=".5"/>`; continue; }
        hd += `<rect x="${f(cx - 4)}" y="${y0 - 7}" width="8" height="5" fill="${PAL.parchment}" stroke="${PAL.ink}" stroke-width=".45"/><path d="M${f(cx - 2.6)} ${y0 - 5.3}H${f(cx + 2.6)}M${f(cx - 2.6)} ${y0 - 3.6}H${f(cx + (b % 3 === 1 ? 1 : 2.6))}" stroke="${PAL.ink}" stroke-width=".35"/>`; }
      sh += hd;
      // site: the row numbers 1..18 are gone (5px at most on the page, never readable); the eighteen ruled rows still count the functions
      // 216 ticks, every one right
      let tk = ''; for (let i = 0; i < rows; i++) for (let c = 0; c < cols; c++) tk += tickD(x0 + (c + .5) * cw + (r() - .5) * 2, y0 + (i + .5) * rh, 4.4, r);
      sh += `<path d="${tk}" fill="none" stroke="${PAL.ink}" stroke-width=".75" stroke-linecap="round" stroke-linejoin="round" opacity=".88"/>`;
      // the foot: summed, double-ruled (site: the sum lettered at 13.5, 11px or more in the narrowest frame, was 9.5)
      sh += `<path d="M240 ${f(yb + 1.5)}H294M240 ${f(yb + 15)}H294M240 ${f(yb + 16.8)}H294" stroke="${PAL.ink}" stroke-width=".6"/>`
        + letters('216', 'sign', 13.5, { x: 292, y: f(yb + 13), anchor: 'end', fill: PAL.ink, track: .6 });
      s += `<g class="pw-sh">${sh}</g>`;
      // the clip: a brass plate with a rolled lever, riveted to the board, its shadow down-right on the sheet
      s += `<path d="M132 11H210V32Q171 38 132 32Z" fill="${PAL.ink}" opacity=".38" transform="translate(2.5 3)"/>`
        + `<path d="M132 11H210V32Q171 38 132 32Z" fill="url(#${u}b)" stroke="${PAL.ink}" stroke-width="1.1"/>`
        + `<path d="M135 14H207" stroke="${PAL.brassHi}" stroke-width=".8"/><path d="M135 30Q171 35.5 207 30" fill="none" stroke="${PAL.brassLo}" stroke-width=".8"/>`
        + `<rect x="146" y="15" width="50" height="7.5" rx="3.7" fill="url(#${u}b)" stroke="${PAL.ink}" stroke-width=".9"/><path d="M149 17.2H193" stroke="${PAL.brassHi}" stroke-width=".7"/>`
        + `<circle cx="140" cy="20" r="1.8" fill="${PAL.brassLo}" stroke="${PAL.ink}" stroke-width=".5"/><circle cx="202" cy="20" r="1.8" fill="${PAL.brassLo}" stroke="${PAL.ink}" stroke-width=".5"/>`
        + `<path d="M138.8 19.2L141.2 20.8M200.8 19.2L203.2 20.8" stroke="${PAL.ink}" stroke-width=".45"/>`;
      return s;
    },
    live(svg, t, X) {
      const g = svg.querySelector('.pw-sh'), sd = svg.querySelector('.pw-sd'); if (!g) return null;
      const go = tween((p) => { g.setAttribute('transform', `rotate(${f(-1.4 * p)} 171 24)`); sd.setAttribute('transform', `translate(${f(2.4 + 1.6 * p)} ${f(2.6 + 1.8 * p)})`); }, 650, X.reduced);
      return { attend: go };
    },
  };

  // ===================================================================== 2. arguing note: the dossier, seal broken; its three pre-set checks
  ART['paper-arguing-note'] = { frame: false, plate: false, view: [340, 200],
    label: (t) => `${t.title}: a dossier of 224 counted runs, its seal broken. Beside it, the study's three checks set before the runs: none of 12 clean functions called flawed, passed; told the true line, 8 of 12 bugs found where 11 were needed, failed; with no note, 82 to 85 percent found against a planned 40 to 80, failed. By its own rule it says nothing either way.`,
    draw(t) {
      const u = uid('pa'), r = rng('arguing-note');
      let s = `<defs>${BR(u + 'b')}${hatch(u + 'h')}${hatch(u + 'hf', 1.8, -40, PAL.ink, .5, .5)}${grainF(u + 'g', 9)}`
        + lin(u + 'm', [[0, '#e0c78f'], [.6, '#cfb276'], [1, '#a98b52']], 0, 0, .4, 1)
        + lin(u + 'k', [[0, '#9a3a30'], [.5, PAL.oxblood], [1, '#4f1914']], 0, 0, 1, 1)
        + `<radialGradient id="${u}p" cx=".3" cy=".2" r="1"><stop offset="0" stop-color="#f6ecd2"/><stop offset="1" stop-color="#d9c79c"/></radialGradient></defs>`;
      // ---- the dossier: back board edge, papers inside, the manila cover
      const D = { x: 14, y: 18, w: 178, h: 168 };
      s += `<rect x="${D.x + 4}" y="${D.y + 4}" width="${D.w}" height="${D.h}" rx="3" fill="${PAL.ink}" opacity=".4"/>`
        + `<rect x="${D.x - 2}" y="${D.y - 2}" width="${D.w}" height="${D.h}" rx="3" fill="#a3854c" stroke="${PAL.ink}" stroke-width="1.1"/>`;
      for (let i = 0; i < 4; i++) s += `<rect x="${D.x + 3 + i * .9}" y="${D.y + 2 + i * 1.1}" width="${D.w - 2}" height="${D.h - 6}" fill="${i % 2 ? '#e8dcbc' : PAL.paper}" stroke="${PAL.ink}" stroke-width=".5" opacity=".95"/>`;
      s += `<rect x="${D.x}" y="${D.y}" width="${D.w - 4}" height="${D.h}" rx="2.5" fill="url(#${u}m)" stroke="${PAL.ink}" stroke-width="1.3" filter="url(#${u}g)"/>`
        + `<path d="M${D.x + D.w - 4} ${D.y + 4}V${D.y + D.h - 2}H${D.x + 3}" fill="none" stroke="url(#${u}h)" stroke-width="6" opacity=".6"/>`
        + `<path d="M${D.x + 3} ${D.y + D.h - 3}V${D.y + 3}H${D.x + D.w - 7}" fill="none" stroke="#f0dca8" stroke-width=".9" opacity=".7"/>`;
      // the pasted label and the docket number (its 224 counted runs)
      // site: the label is left blank (the title squeezed onto it was under 5px; the brass plate carries it whole), and the
      // docket number is lettered at 13.5, 11px or more in the narrowest frame (was 9)
      s += `<rect x="28" y="40" width="114" height="30" fill="${PAL.ink}" opacity=".3" transform="translate(1.4 1.6)"/><rect x="28" y="40" width="114" height="30" fill="${PAL.parchment}" stroke="${PAL.ink}" stroke-width=".9"/>`
        + `<rect x="31" y="43" width="108" height="24" fill="none" stroke="${PAL.sepia}" stroke-width=".6"/>`
        + `<path d="M28 33H66" stroke="${PAL.sepia}" stroke-width=".5"/>` + letters('224', 'ital', 13.5, { x: 30, y: 31, fill: PAL.ink });
      // the navy tape: round the cover top to bottom, cut through under the seal; the loose ends lie apart
      const tx = 158;
      s += `<path d="M${tx - 4} ${D.y}V112M${tx + 4} ${D.y}V112" stroke="${PAL.ink}" stroke-width=".7"/><rect x="${tx - 4}" y="${D.y}" width="8" height="94" fill="${PAL.navy}"/>`
        + `<rect x="${tx - 4}" y="${D.y}" width="8" height="94" fill="url(#${u}hf)" opacity=".5"/><path d="M${tx - 2.6} ${D.y}V112" stroke="#4a6584" stroke-width=".8" opacity=".7"/>`
        + `<rect x="${tx - 4}" y="68" width="8" height="1" fill="${PAL.ink}" opacity=".5"/>`
        + `<path d="M${tx - 4} 128L${tx + 4} 128L${tx + 10} ${D.y + D.h}L${tx + 2} ${D.y + D.h}Z" fill="${PAL.navy}" stroke="${PAL.ink}" stroke-width=".7"/><path d="M${tx - 2.4} 129L${tx + 3.6} ${D.y + D.h}" stroke="#4a6584" stroke-width=".8" opacity=".7"/>`
        + `<path d="M${tx - 4} 128L${tx - 2} 131L${tx} 128.4L${tx + 2} 131.2L${tx + 4} 128" fill="none" stroke="${PAL.ink}" stroke-width=".6"/>`;
      // the wax seal, broken in two across the cut; halves part a little more on attend
      const sx = tx, sy = 118, R = 13;
      const halfL = `M${sx - .5} ${sy - R}A${R} ${R} 0 0 0 ${sx - 1.5} ${sy + R}L${sx + 1.5} ${sy + 6}L${sx - 2} ${sy + 1}L${sx + 2} ${sy - 5}Z`;
      const halfR = `M${sx + 1} ${sy - R}A${R} ${R} 0 0 1 ${sx} ${sy + R}L${sx + 3} ${sy + 6}L${sx - .5} ${sy + 1}L${sx + 3.5} ${sy - 5}Z`;
      const ring = (cl) => `<clipPath id="${u}${cl}"><path d="${cl === 'L' ? halfL : halfR}"/></clipPath>`;
      s += `<defs>${ring('L')}${ring('R')}</defs>`;
      const face = (cl) => `<g clip-path="url(#${u}${cl})"><circle cx="${sx}" cy="${sy}" r="${R}" fill="url(#${u}k)"/><circle cx="${sx}" cy="${sy}" r="8.5" fill="none" stroke="#4f1914" stroke-width="1.2"/><circle cx="${sx}" cy="${sy}" r="8.5" fill="none" stroke="#b0564a" stroke-width=".6" transform="translate(-.6 -.6)"/>`
        + `<path d="M${sx - 4} ${sy + 4}L${sx} ${sy - 5}L${sx + 4} ${sy + 4}M${sx - 2.4} ${sy + .6}H${sx + 2.4}" fill="none" stroke="#4f1914" stroke-width="1.1"/></g>`;
      s += `<g class="pa-sl"><path d="${halfL}" fill="${PAL.ink}" opacity=".4" transform="translate(1.6 1.8)"/>${face('L')}<path d="${halfL}" fill="none" stroke="${PAL.ink}" stroke-width=".9"/></g>`
        + `<g class="pa-sr"><path d="${halfR}" fill="${PAL.ink}" opacity=".4" transform="translate(1.6 1.8)"/>${face('R')}<path d="${halfR}" fill="none" stroke="${PAL.ink}" stroke-width=".9"/></g>`;
      // crumbs of wax
      for (const [x, y, rr] of [[sx + 6, sy + 17, 1.3], [sx - 4, sy + 19, .9], [sx + 10, sy + 22, .7]]) s += `<circle cx="${x}" cy="${y}" r="${rr}" fill="${PAL.oxblood}" stroke="${PAL.ink}" stroke-width=".4"/>`;
      // ---- the three checks, each a slip pinned at its left
      const stamp = (x, y, rot) => { let d = ''; for (let a = 0; a < 360; a += 30) { const q = a * Math.PI / 180, rr = 9.5 + (r() - .5) * .6; d += (a ? 'L' : 'M') + f(x + Math.cos(q) * rr) + ' ' + f(y + Math.sin(q) * rr); } d += 'Z';
        return `<g transform="rotate(${rot} ${x} ${y})" opacity=".85"><path d="${d}" fill="none" stroke="${PAL.oxblood}" stroke-width="1.8"/><circle cx="${x}" cy="${y}" r="7" fill="none" stroke="${PAL.oxblood}" stroke-width=".7"/><path d="M${x - 4.6} ${y - 4.6}L${x + 4.6} ${y + 4.6}M${x + 4.6} ${y - 4.6}L${x - 4.6} ${y + 4.6}" stroke="${PAL.oxblood}" stroke-width="2"/></g>`; };
      const boxes = (x, y, filled, mark) => { let o = '', fil = ''; for (let i = 0; i < 12; i++) { const bx = x + i * 6.6; o += `M${f(bx)} ${y}h5.4v5.4h-5.4Z`; if (i < filled) fil += `M${f(bx + .6)} ${y + .6}h4.2v4.2h-4.2Z`; }
        let s2 = `<path d="${o}" fill="#fbf3dd" stroke="${PAL.ink}" stroke-width=".6"/>` + (fil ? `<path d="${fil}" fill="${PAL.ink}" opacity=".85"/>` : '');
        if (mark) { const mx = f(x + mark * 6.6 - .6); s2 += `<path d="M${mx} ${y - 3}V${y + 8.4}" stroke="${PAL.ink}" stroke-width="1.2"/><path d="M${f(mx - 2.2)} ${y - 6.4}H${f(mx + 2.2)}L${mx} ${y - 3.4}Z" fill="${PAL.ink}"/>`; }
        return s2; };
      const slip = (cls, x, y, w, h, rot, body) => `<g class="${cls}" transform="rotate(${rot} ${x + 8} ${y + h / 2})"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${PAL.ink}" opacity=".33" transform="translate(2.2 2.4)"/>`
        + `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${u}p)" stroke="${PAL.ink}" stroke-width=".9"/><path d="M${x + 3} ${y + 7}H${x + w - 3}" stroke="${PAL.sepia}" stroke-width=".4" opacity=".7"/>${body}${pinHead(x + 8, y + h / 2, u + 'b', 2.6)}</g>`;
      const SX = 206, SW = 122;
      // 1: no clean function called flawed: twelve empty boxes; ticked
      s += slip('pa-k0', SX, 14, SW, 46, -1.2, boxes(SX + 18, 32, 0, 0) + `<path d="${tickD(SX + 112, 35, 9, r)}" fill="none" stroke="${PAL.ink}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`);
      // 2: told the true line, 8 of 12 found, 11 needed: stamped failed
      s += slip('pa-k1', SX, 72, SW, 46, 1.4, boxes(SX + 18, 90, 8, 11) + stamp(SX + 110, 95, 14));
      // 3: blind finding, planned 40 to 80 per cent; found 82 (Sonnet) and 85 (Opus): stamped failed
      const sc = (p) => SX + 18 + p * .82; let sct = ''; for (let i = 0; i <= 10; i++) sct += `M${f(sc(i * 10))} 156V${i % 5 ? 158.6 : 160}`;
      s += slip('pa-k2', SX, 130, SW, 46, -.8, `<path d="M${f(sc(0))} 156H${f(sc(100))}${sct}" fill="none" stroke="${PAL.ink}" stroke-width=".7"/>`
        + `<path d="M${f(sc(40))} 152V149H${f(sc(80))}V152" fill="none" stroke="${PAL.navy}" stroke-width="1.1"/><rect x="${f(sc(40))}" y="149" width="${f(sc(80) - sc(40))}" height="7" fill="${PAL.navy}" opacity=".12"/>`
        + `<circle cx="${f(sc(82))}" cy="156" r="1.9" fill="${PAL.ink}"/><circle cx="${f(sc(85))}" cy="156" r="1.9" fill="${PAL.ink}"/>`
        + stamp(SX + 110, 153, -10));
      return s;
    },
    live(svg, t, X) {
      const q = (c) => svg.querySelector('.' + c), L = q('pa-sl'), Rr = q('pa-sr'), K = [0, 1, 2].map((i) => q('pa-k' + i)); if (!L) return null;
      const base = K.map((k) => k.getAttribute('transform')), piv = [[214, 37], [214, 95], [214, 153]], turn = [-1.6, 2.2, -2.4];
      const go = tween((p) => {
        L.setAttribute('transform', `translate(${f(-2.6 * p)} ${f(.8 * p)}) rotate(${f(-7 * p)} 157 118)`); Rr.setAttribute('transform', `translate(${f(2.6 * p)} ${f(1.2 * p)}) rotate(${f(8 * p)} 159 118)`);
        K.forEach((k, i) => k.setAttribute('transform', `${base[i]} rotate(${f(turn[i] * p)} ${piv[i][0]} ${piv[i][1]})`));
      }, 700, X.reduced);
      return { attend: go };
    },
  };

  // ===================================================================== 3. longer prompts: run slips piled by prompt length in an oak tray
  // the 110 counted runs in the three arms (the 6 control runs are left out, as on the page). full = runs that checked every hard claim.
  const PILES = [
    { key: 'B', claims: 10, runs: 10, full: 8 },   // the ten-claim prompts numbered 31 to 40, set apart
    { key: 'A', claims: 10, runs: 70, full: 18 },  // the other ten-claim runs (80 in the arm, 26 full)
    { key: 'C', claims: 40, runs: 20, full: 1 },
    { key: 'D', claims: 80, runs: 10, full: 2 },
  ];
  const PX = { B: 25, A: 60, C: 92, D: 176 }, CU = 1.7, TH = 1.4, BASE = 150, DX = 4, DY = 9;
  ART['paper-longer-prompts'] = { frame: false, plate: false, view: [340, 200],
    label: (t) => `${t.title}: 110 run slips in piles by prompt length. Ten claims to a prompt: 80 runs, 26 checked every claim, 8 of them from the one block numbered 31 to 40, which is tied and set apart. Forty to a prompt: 20 runs, 1 checked every claim. Eighty to a prompt: 10 runs, 2. Suggestive, not firm.`,
    draw(t) {
      const u = uid('pl'), r = rng('longer-prompts');
      let s = `<defs>${OAK(u + 'o')}${lin(u + 'ob', [[0, '#2a1b10'], [1, '#4a321c']])}${BR(u + 'b')}${hatch(u + 'h')}${hatch(u + 'hd', 1.6, -40, PAL.ink, .55, .7)}${grainF(u + 'g', 6)}`
        + lin(u + 'f', [[0, '#3a2715'], [1, '#5a3e22']]) + `</defs>`;
      // the tray: back board, sides, floor; front lip drawn after the piles
      s += `<rect x="11" y="23" width="318" height="168" rx="4" fill="${PAL.ink}" opacity=".4"/>`
        + `<rect x="8" y="20" width="318" height="168" rx="4" fill="url(#${u}o)" stroke="${PAL.ink}" stroke-width="1.4"/>`
        + `<rect x="15" y="26" width="304" height="128" fill="url(#${u}ob)" stroke="${PAL.ink}" stroke-width=".9"/>`
        + woodGrain(r, 16, 318, 28, 150, 5, '#160d06', .3)
        + `<rect x="15" y="26" width="304" height="9" fill="${PAL.ink}" opacity=".35"/><rect x="15" y="26" width="7" height="128" fill="url(#${u}h)"/>`
        + `<path d="M15 140H319V154H15Z" fill="url(#${u}f)"/><path d="M15 140H319" stroke="${PAL.ink}" stroke-width=".6" opacity=".7"/>`;
      const pile = (P) => {
        const x = PX[P.key], w = P.claims * CU, h = P.runs * TH, top = BASE - h;
        // shadow thrown right and down onto the back board and floor
        let o = `<path d="M${x + w} ${top}l${DX + 5} ${-DY + 3}V${BASE - 1}l-5 3Z" fill="${PAL.ink}" opacity=".38"/>`;
        // right side face (in shade), top face (lit), front edges of the slips
        o += `<path d="M${x + w} ${top}l${DX} ${-DY}V${BASE - DY}l${-DX} ${DY}Z" fill="#b9a47a" stroke="${PAL.ink}" stroke-width=".7"/><path d="M${x + w} ${top}l${DX} ${-DY}V${BASE - DY}l${-DX} ${DY}Z" fill="url(#${u}hd)" opacity=".7"/>`
          + `<path d="M${x} ${top}l${DX} ${-DY}h${w}l${-DX} ${DY}Z" fill="#f6ecd3" stroke="${PAL.ink}" stroke-width=".7"/>`;
        // the top slip's claims: one short rule per claim
        let cr = ''; for (let c = 0; c < P.claims; c++) { const cx = x + 1.6 + (c + .5) * (w - 3.2) / P.claims + DX * .35; cr += `M${f(cx)} ${f(top - DY * .25)}l${f(DX * .35)} ${f(-DY * .45)}`; }
        o += `<path d="${cr}" stroke="${PAL.sepia}" stroke-width=".55" opacity=".85"/>`;
        // front: paper, then a line between each slip; the runs that checked every claim edged dark, with a tab out to the left
        o += `<rect x="${x}" y="${top}" width="${w}" height="${h}" fill="${PAL.paper}"/>`;
        const idx = Array.from({ length: P.runs }, (_, i) => i); for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
        const full = new Set(idx.slice(0, P.full)); let ln = '', dk = '', tb = '';
        for (let i = 0; i < P.runs; i++) { const y = top + i * TH, jit = (r() - .5) * 1.2; ln += `M${f(x + jit)} ${f(y + TH)}H${f(x + w + jit * .5)}`;
          if (full.has(i)) { dk += `M${x} ${f(y + .15)}h${w}v${TH - .3}h${-w}Z`; tb += `M${x} ${f(y + .2)}h-3.6l-.8 ${f((TH - .4) / 2)}l.8 ${f((TH - .4) / 2)}h3.6Z`; } }
        o += `<path d="${ln}" stroke="${PAL.sepia}" stroke-width=".35" opacity=".75"/>` + (dk ? `<path d="${dk}" fill="${PAL.ink}" opacity=".88"/><path d="${tb}" fill="${PAL.ochre}" stroke="${PAL.ink}" stroke-width=".4"/>` : '')
          + `<rect x="${x}" y="${top}" width="${w}" height="${h}" fill="none" stroke="${PAL.ink}" stroke-width=".8"/>`;
        // the set-apart block: tied round with navy tape, knotted on top
        if (P.key === 'B') { const mx = x + w / 2;
          o += `<rect x="${mx - 1.8}" y="${top}" width="3.6" height="${h}" fill="${PAL.navy}" stroke="${PAL.ink}" stroke-width=".4"/><path d="M${mx - 1.8} ${top}l${DX} ${-DY}h3.6l${-DX} ${DY}Z" fill="#2c4466" stroke="${PAL.ink}" stroke-width=".4"/>`
            + `<path d="M${mx + 2} ${top - DY / 2}q-5 -6 -6 -1q4 2 6 1q5 -6 6 -1q-4 2 -6 1M${mx + 2} ${top - DY / 2}l-3 7M${mx + 2} ${top - DY / 2}l2.6 7" fill="${PAL.navy}" stroke="${PAL.ink}" stroke-width=".5"/>`; }
        return `<g class="pl-${P.key}">${o}</g>`;
      };
      for (const P of PILES) s += pile(P);
      // the front lip, with a brass card-holder and its card (site: the card is blank: the study's name squeezed onto it was
      // under 4px; the brass plate under the tray carries it whole)
      s += `<path d="M8 152H326V188H8Z" fill="url(#${u}o)" stroke="${PAL.ink}" stroke-width="1.3"/>` + woodGrain(r, 10, 324, 155, 186, 3, '#1c1108', .6)
        + `<path d="M10 154H324" stroke="#a87a4a" stroke-width="1" opacity=".6"/><path d="M10 187H325V154" fill="none" stroke="url(#${u}h)" stroke-width="3.5"/>`
        + `<rect x="114" y="158" width="110" height="24" rx="2" fill="${PAL.ink}" opacity=".38" transform="translate(1.6 1.8)"/><rect x="114" y="158" width="110" height="24" rx="2" fill="url(#${u}b)" stroke="${PAL.ink}" stroke-width="1"/>`
        + `<rect x="119" y="161.5" width="100" height="17" fill="${PAL.parchment}" stroke="${PAL.ink}" stroke-width=".6" filter="url(#${u}g)"/><rect x="119" y="161.5" width="100" height="3" fill="${PAL.ink}" opacity=".22"/>`
        + pinHead(116.8, 170, u + 'b', 1.4) + pinHead(221.2, 170, u + 'b', 1.4);
      return s;
    },
    live(svg, t, X) {
      const B = svg.querySelector('.pl-B'); if (!B) return null;
      const go = tween((p) => B.setAttribute('transform', `translate(${f(-5 * p)} 0)`), 800, X.reduced);
      return { attend: go };
    },
  };
})();

export {};
