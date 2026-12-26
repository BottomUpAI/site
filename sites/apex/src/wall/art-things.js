// art-things.js: the studies (instrument cases), notebooks (bound books on the shelf), agents' keys, the council bell, index cards. (copied from the wall prototype; site: ES module, changes marked `site:`, see docs/builds-wall.md)
import { PAL, ART, hash, rng, uid, esc, r1, madeBy, named, joinS, letters, measure, shared } from './core.js';
(() => {
  const D2R = Math.PI / 180, f = (n) => Math.round(n * 100) / 100, cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const hx = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, t) => '#' + hx(a).map((v, i) => Math.round(v + (hx(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
  const lin = (id, stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1, u = '') => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${u ? ' gradientUnits="userSpaceOnUse"' : ''}>${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('')}</linearGradient>`;
  const hatch = (id, gap = 3, ang = 45, col = '#14202e', w = .6, op = .5) => `<pattern id="${id}" width="${gap}" height="${gap}" patternUnits="userSpaceOnUse" patternTransform="rotate(${ang})"><line x1="0" y1="0" x2="0" y2="${gap}" stroke="${col}" stroke-width="${w}" stroke-opacity="${op}"/></pattern>`;
  const BR = (id, v = true) => lin(id, [[0, PAL.brassHi], [.45, PAL.brass], [1, PAL.brassLo]], 0, 0, v ? 0 : 1, v ? 1 : 0);

  // ===================================================================== 1. paper: a study, as a gauge in a brass-cornered case
  const STANCE = { ceiling: 'pegged at the top of the scale: the test was too easy to show any effect', void: 'the glass broken and the needle off its pin: its own checks failed, it says nothing either way', suggestive: 'the needle a little past the middle and not steady: maybe, not firm' };
  const CX = 170, CY = 140, A0 = 62, PT = (a, r) => [CX + r * Math.sin(a * D2R), CY - r * Math.cos(a * D2R)];
  const arc = (r, a, b) => { const [x0, y0] = PT(a, r), [x1, y1] = PT(b, r); return `M${f(x0)} ${f(y0)}A${r} ${r} 0 0 1 ${f(x1)} ${f(y1)}`; };
  const needle = (fill = PAL.ink) => `<path d="M-1.7 0L-.7 -86L0 -95L.7 -86L1.7 0L3.2 12Q0 17 -3.2 12Z" fill="${fill}"/><circle cy="13" r="4.2" fill="${fill}"/>`;
  const stanceAngle = { ceiling: 62.5, suggestive: 15 };
  // a stance this case does not know (or none) is a plain gauge: no needle, sound glass. Never a false 'void'.
  const stanceOf = (t) => { const v = t.facts && t.facts.stance; return Object.prototype.hasOwnProperty.call(STANCE, v) ? v : 'none'; };
  ART.paper = { plate: false,
    view: [340, 200], frame: false,
    label: (t) => 'A study' + (stanceOf(t) === 'none' ? '' : '. ' + STANCE[stanceOf(t)]),
    draw(t) {
      const st = stanceOf(t), u = uid('pp'), r = rng(t.id);
      const defs = lin(u + 'w', [[0, '#6b3420'], [.5, '#4f2414'], [1, '#33160c']], 0, 0, .3, 1) + BR(u + 'b') + BR(u + 'bh', false)
        + `<radialGradient id="${u}f" cx=".35" cy=".25" r=".9"><stop offset="0" stop-color="#f6ecd2"/><stop offset=".6" stop-color="${PAL.paper}"/><stop offset="1" stop-color="#cdb98e"/></radialGradient>`
        + lin(u + 'g', [[0, '#fff', .34], [.22, '#fff', .06], [.34, '#fff', 0], [.6, '#fff', .07], [.66, '#fff', 0]], 0, 0, 1, 1)
        + lin(u + 's', [[0, PAL.ink, .55], [1, PAL.ink, 0]]) + lin(u + 'sl', [[0, PAL.ink, .45], [1, PAL.ink, 0]], 0, 0, 1, 0)
        + hatch(u + 'h', 2.6, 45, PAL.ink, .7, .55) + hatch(u + 'hg', 3, -35, '#2a1408', .8, .5)
        + `<clipPath id="${u}c"><rect x="38" y="24" width="264" height="126" rx="9"/></clipPath>`;
      // the case: mahogany, bevelled, grain, shaded lower right
      let s = `<defs>${defs}</defs>`
        + `<rect x="7" y="8" width="330" height="190" rx="8" fill="${PAL.ink}" opacity=".45"/>`
        + `<rect x="4" y="4" width="330" height="190" rx="7" fill="url(#${u}w)" stroke="${PAL.ink}" stroke-width="1.6"/>`;
      let grain = ''; for (let i = 0; i < 9; i++) { const y = 12 + i * 21 + r() * 8; grain += `M8 ${f(y)}C${f(90 + r() * 40)} ${f(y - 5 + r() * 10)} ${f(220 + r() * 40)} ${f(y - 5 + r() * 10)} 330 ${f(y + r() * 6 - 3)}`; }
      s += `<path d="${grain}" fill="none" stroke="#2a1006" stroke-width=".7" opacity=".55"/>`
        + `<path d="M12 186V14H326" fill="none" stroke="#a0603c" stroke-width="1.4" opacity=".55"/><path d="M326 14V186H12" fill="none" stroke="${PAL.ink}" stroke-width="1.4" opacity=".5"/>`
        + `<path d="M330 10V190H10L16 184H324V16Z" fill="url(#${u}hg)"/>`;
      // brass bezel round the window
      s += `<rect x="32" y="18" width="276" height="138" rx="13" fill="url(#${u}b)" stroke="${PAL.ink}" stroke-width="1.3"/>`
        + `<rect x="35.5" y="21.5" width="269" height="131" rx="10.5" fill="none" stroke="${PAL.brassLo}" stroke-width="1"/>`;
      // the dial face
      let face = `<rect x="38" y="24" width="264" height="126" fill="url(#${u}f)"/>`
        + `<rect x="44" y="30" width="252" height="114" rx="5" fill="none" stroke="${PAL.sepia}" stroke-width=".6" opacity=".6"/>`
        + `<path d="${arc(104, -A0, 38)}" fill="none" stroke="${PAL.navy}" stroke-width="5"/><path d="${arc(104, 38, A0)}" fill="none" stroke="${PAL.oxblood}" stroke-width="5"/>`
        + `<path d="${arc(101.2, -A0, A0)}" fill="none" stroke="${PAL.ink}" stroke-width=".7"/><path d="${arc(106.8, -A0, A0)}" fill="none" stroke="${PAL.ink}" stroke-width=".7"/>`
        + `<path d="${arc(72, -A0, A0)}" fill="none" stroke="${PAL.ink}" stroke-width=".6" opacity=".7"/><path d="${arc(70, -A0, A0)}" fill="none" stroke="url(#${u}h)" stroke-width="3"/>`;
      let tk = ''; for (let i = 0; i <= 20; i++) { const a = -A0 + i * (2 * A0 / 20), big = i % 5 === 0, [x0, y0] = PT(a, big ? 86 : 92), [x1, y1] = PT(a, 100); tk += `M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}`; }
      face += `<path d="${tk}" stroke="${PAL.ink}" stroke-width="1.1" fill="none"/>`;
      for (let i = 0; i <= 4; i++) { const [x, y] = PT(-A0 + i * A0 / 2, 80); face += `<path d="M${f(x)} ${f(y - 2)}L${f(x + 2)} ${f(y)}L${f(x)} ${f(y + 2)}L${f(x - 2)} ${f(y)}Z" fill="${PAL.ink}"/>`; }
      face += `<path d="M112 126Q140 118 170 120Q200 118 228 126" fill="none" stroke="${PAL.sepia}" stroke-width=".7" opacity=".7"/><path d="M128 132Q170 124 212 132" fill="none" stroke="${PAL.sepia}" stroke-width=".5" opacity=".6"/>`;
      for (const a of [-A0 - 4, A0 + 4]) { const [x, y] = PT(a, 92); face += `<circle cx="${f(x + .6)}" cy="${f(y + .8)}" r="2.6" fill="${PAL.ink}" opacity=".4"/><circle cx="${f(x)}" cy="${f(y)}" r="2.4" fill="url(#${u}b)" stroke="${PAL.ink}" stroke-width=".7"/>`; }
      // the needle (or where it lies) and the pivot
      let ndl = '';
      if (st === 'void') {
        face += `<path d="M48 146Q48 136 60 140" fill="none" stroke="${PAL.sepia}" stroke-width="5" opacity=".18"/>`;
        ndl = `<g class="ndl" transform="translate(214 141) rotate(-103)"><g transform="translate(1.5 1.6)" opacity=".35">${needle()}</g>${needle()}<circle r="1.6" fill="${PAL.paper}"/></g>`
          + `<circle cx="${CX}" cy="${CY}" r="6.5" fill="url(#${u}b)" stroke="${PAL.ink}" stroke-width="1"/><circle cx="${CX}" cy="${CY}" r="2" fill="#8a8f92" stroke="${PAL.ink}" stroke-width=".7"/>`;
      } else if (st === 'none') {
        ndl = `<circle cx="${CX}" cy="${CY}" r="8" fill="url(#${u}b)" stroke="${PAL.ink}" stroke-width="1"/><circle cx="${CX}" cy="${CY}" r="2.2" fill="${PAL.brassLo}" stroke="${PAL.ink}" stroke-width=".6"/>`;
      } else {
        const a = stanceAngle[st];
        if (st === 'suggestive') for (const g of [-6, 34]) ndl += `<g transform="rotate(${g} ${CX} ${CY}) translate(${CX} ${CY})" opacity=".13">${needle()}</g>`;
        ndl += `<g class="ndl" transform="rotate(${a} ${CX} ${CY})"><g transform="translate(${CX + 2} ${CY + 2.2})" opacity=".3">${needle()}</g><g transform="translate(${CX} ${CY})">${needle()}</g></g>`
          + `<circle cx="${CX}" cy="${CY}" r="8" fill="url(#${u}b)" stroke="${PAL.ink}" stroke-width="1"/><path d="M${CX - 4} ${CY + 2}L${CX + 4} ${CY - 2}" stroke="${PAL.brassLo}" stroke-width="1.2"/>`;
      }
      // bezel shadow on the face (light from upper left), the glass, cracks if broken
      face += ndl + `<rect x="38" y="24" width="264" height="10" fill="url(#${u}s)"/><rect x="38" y="24" width="9" height="126" fill="url(#${u}sl)"/>`
        + `<rect x="38" y="24" width="264" height="126" fill="url(#${u}g)"/>`;
      if (st === 'void') {
        const ix = 238, iy = 62; let ck = '', ring = '';
        for (let i = 0; i < 9; i++) { const a = i * 40 + r() * 22; let x = ix, y = iy; ck += `M${ix} ${iy}`; const L = 30 + r() * 70; for (let k = 1; k <= 4; k++) { const aa = (a + (r() - .5) * 18) * D2R; x += Math.cos(aa) * L / 4; y += Math.sin(aa) * L / 4; ck += `L${f(x)} ${f(y)}`; } }
        for (const rr of [9, 19]) { let first = true; for (let a = 0; a < 360; a += 40) { const q = (a + r() * 20) * D2R, x = ix + Math.cos(q) * rr * (.8 + r() * .4), y = iy + Math.sin(q) * rr * (.8 + r() * .4); ring += (first || r() < .3 ? 'M' : 'L') + f(x) + ' ' + f(y); first = false; } }
        face += `<path d="${ck}${ring}" fill="none" stroke="${PAL.ink}" stroke-width="1" opacity=".55" transform="translate(.7 .8)"/><path d="${ck}${ring}" fill="none" stroke="#fffaf0" stroke-width=".8" opacity=".9"/>`
          + `<path d="M${ix} ${iy}L${ix + 7} ${iy - 9}L${ix + 13} ${iy + 2}L${ix + 4} ${iy + 8}Z" fill="${PAL.ink}" opacity=".22"/>`;
      }
      s += `<g clip-path="url(#${u}c)">${face}</g><rect x="38" y="24" width="264" height="126" rx="9" fill="none" stroke="${PAL.ink}" stroke-width="1.1"/>`;
      // bezel screws
      for (const [x, y] of [[40, 152.5], [300, 152.5], [40, 21.5], [300, 21.5]]) s += `<circle cx="${x}" cy="${y}" r="1.7" fill="${PAL.brassLo}"/><path d="M${x - 1.3} ${y - .6}L${x + 1.3} ${y + .6}" stroke="${PAL.ink}" stroke-width=".5"/>`;
      // brass corners with screws
      const corner = `<path d="M0 0H30L25 6H6V25L0 30Z" fill="url(#${u}b)" stroke="${PAL.ink}" stroke-width="1"/><path d="M3 3H24M3 3V24" stroke="${PAL.brassHi}" stroke-width=".7"/><circle cx="12" cy="3.4" r="1.2" fill="${PAL.brassLo}"/><circle cx="3.4" cy="12" r="1.2" fill="${PAL.brassLo}"/><circle cx="3.6" cy="3.6" r="1.3" fill="${PAL.brassLo}"/>`;
      for (const [x, y, sx, sy] of [[4, 4, 1, 1], [334, 4, -1, 1], [4, 194, 1, -1], [334, 194, -1, -1]]) s += `<g transform="translate(${x} ${y}) scale(${sx} ${sy})">${corner}</g>`;
      // the study's label, pasted under the window; and on a void study, the maker's seal broken across the bezel
      s += `<rect x="103" y="161" width="136" height="27" fill="${PAL.ink}" opacity=".35" transform="translate(1.5 1.5)"/><rect x="103" y="161" width="136" height="27" fill="${PAL.parchment}" stroke="${PAL.ink}" stroke-width=".9"/>`
        + `<rect x="106" y="164" width="130" height="21" fill="none" stroke="${PAL.sepia}" stroke-width=".7"/>`
        + letters(t.title, 'ital', 15, { x: 171, y: 179, anchor: 'middle', fill: PAL.ink, maxW: 120 })
        + `<circle cx="99" cy="174.5" r="1.8" fill="url(#${u}b)" stroke="${PAL.ink}" stroke-width=".5"/><circle cx="243" cy="174.5" r="1.8" fill="url(#${u}b)" stroke="${PAL.ink}" stroke-width=".5"/>`;
      if (st === 'void') s += `<path d="M284 146L300 154L298 158L281 151Z" fill="${PAL.oxblood}" stroke="${PAL.ink}" stroke-width=".6"/><path d="M302 160L318 168L315 172L300 164Z" fill="${PAL.oxblood}" stroke="${PAL.ink}" stroke-width=".6"/>`
        + `<path d="M293 149A9 9 0 0 1 300 166L297 160L301 156L295 153Z" fill="#8e3329" stroke="${PAL.ink}" stroke-width=".8"/><path d="M291 151L294 156L291 160L295 166A9 9 0 0 1 291 151Z" fill="#6e241f" stroke="${PAL.ink}" stroke-width=".8" transform="translate(-3 2) rotate(-8 293 158)"/>`;
      return s;
    },
    live(svg, t, X) {
      const st = stanceOf(t), n = svg.querySelector('.ndl'); if (!n || st === 'none') return null;
      svg.style.willChange = 'transform';                // the needle repaints its own layer, not the case's drop-shadow
      const base = n.getAttribute('transform'); let amp = 0, want = 0, ph = 0;
      X.tick(svg, (dt, time) => {
        const was = amp; amp += (want - amp) * Math.min(1, dt * 2.2); if (amp < .002 && was < .002 && !want) return;
        ph += dt; let d;
        if (st === 'ceiling') d = -amp * (1.2 + .5 * Math.sin(ph * 14) * Math.sin(ph * 3.1));                // pressing on its stop, trembling (slowly: under 3 a second)
        else if (st === 'suggestive') d = amp * (13 * Math.sin(ph * 1.7) * Math.cos(ph * .61) + 1.2 * Math.sin(ph * 11)); // wandering, never settling
        else d = amp * 4 * Math.sin(ph * 5.5) * Math.exp(-((ph % 3.2) * .9));                                      // the loose needle rocks where it lies
        n.setAttribute('transform', st === 'void' ? base + ` rotate(${f(d)} 0 -48)` : `rotate(${f(stanceAngle[st] + d)} ${CX} ${CY})`);
        return true;   // site: the loop gives another frame only while the needle moves (live.js)
      });
      return { attend(on) { want = on ? 1 : 0; if (on) ph = 0; } };
    },
  };

  // ===================================================================== 2. book: a notebook bound in cloth, on the shelf
  const CLOTH = ['#22314d', '#6a2622', '#1c3128', '#9b7535', '#4b5966', '#5f4229', '#482a35', '#4f5733'];
  const STOP = new Set(['a', 'an', 'the', 'to', 'of', 'at', 'in', 'from', 'for', 'and', 'one']);
  // site: the spine carries the notebook's title verbatim (Nathan's words: no short form, no dropped words, no lost '?');
  // a title too long for two lines at the smallest size is lettered smaller, never cut. The full title is also on the plate.
  const shortTitle = (t) => ({ num: '', text: String(t.title) });
  const fitSpine = (text, bw, avail) => {
    const maxS = Math.max(9.4, Math.min(14, bw * .44)), minS = 9.4, ms = (s, x) => measure(x, 'sign', s, .3);
    for (let s = maxS; s >= minS; s -= .5) if (ms(s, text) <= avail) return { lines: [text], s };
    const w = text.split(' '); let best = null;
    if (w.length > 1) for (let s = Math.min(12, (bw - 5) / 2.05); s >= minS; s -= .5) {
      best = null; for (let i = 1; i < w.length; i++) { const a = w.slice(0, i).join(' '), b = w.slice(i).join(' '), L = Math.max(ms(s, a), ms(s, b)); if (!best || L < best.L) best = { a, b, L }; }
      if (best && best.L <= avail) return { lines: [best.a, best.b], s };
    }
    return { lines: best && bw >= 25 ? [best.a, best.b] : [text], s: minS, squeeze: true };   // letters() narrows it to fit (maxW)
  };
  const bookGeo = (t) => {
    const H = hash(t.id), cells = +(t.facts && t.facts.cells) || (t.facts && +t.facts.size ? 37 + 6 * t.facts.size : 60); // site: the site's notebooks give sections and exercises (size), not cells
    const bw = Math.round(26 + 20 * cl((cells - 37) / 235)), bh = 100 + H % 22;
    let end = 0, lean = 0; if ((H >>> 7) % 5 === 0 && bw <= 33) end = 12; else if ((H >>> 12) % 6 === 1 && bw <= 40) lean = 2.2;
    return { H, cells, bw, bh, end, lean, w: bw + end + (lean ? 5 : 0) };
  };
  ART.book = {
    _v: [30, 110], get view() { return this._v; },
    label: (t) => (t.facts && t.facts.cells ? `A notebook, ${t.facts.cells} cells` : 'A notebook'), // site: no 'some cells' where the count is unknown
    draw(t) {
      const g = bookGeo(t), { H, bw, bh, end } = g; this._v = [g.w, bh];
      const u = uid('bk'), topicH = hash((t.facts && t.facts.topic) || t.id), cloth = CLOTH[topicH % CLOTH.length], light = hx(cloth).reduce((a, b) => a + b) > 360;
      const x0 = end, x1 = end + bw, cx = (x0 + x1) / 2, gilt = PAL.brassHi;
      let style = (H >>> 3) % 3; if (light) style = 2;
      let panel = light ? '#1e1a17' : style === 2 ? ((H >>> 5) % 2 ? PAL.oxblood : '#1e1a17') : null;
      let s = `<defs>${lin(u + 'c', [[0, mix(cloth, PAL.ink, .4)], [.22, mix(cloth, '#ffffff', .16)], [.5, cloth], [1, mix(cloth, PAL.ink, .6)]], 0, 0, 1, 0)}${hatch(u + 'h', 2.2, 20, PAL.ink, .6, .5)}${BR(u + 'b')}</defs>`;
      // the bookend, cast iron, now and then
      if (end) s += `<path d="M.5 ${bh}V${bh - 44}Q.5 ${bh - 56} 6 ${bh - 58}Q11.5 ${bh - 56} 11.5 ${bh - 44}V${bh}Z" fill="#23282b" stroke="${PAL.ink}" stroke-width="1"/><path d="M2.5 ${bh - 2}V${bh - 44}Q2.5 ${bh - 53} 6 ${bh - 55}" fill="none" stroke="#7d878c" stroke-width=".8"/>`
        + `<path d="M6 ${bh - 46}V${bh - 30}M3.5 ${bh - 42}H8.5M3 ${bh - 34}Q6 ${bh - 28} 9 ${bh - 34}" fill="none" stroke="${PAL.brass}" stroke-width="1"/><circle cx="6" cy="${bh - 48}" r="1.4" fill="none" stroke="${PAL.brass}" stroke-width=".8"/>`;
      // the spine
      let sp = `<path d="M${x0} 3.5Q${cx} -.5 ${x1} 3.5V${bh}H${x0}Z" fill="url(#${u}c)" stroke="${PAL.ink}" stroke-width="1.1"/>`
        + `<rect x="${f(x0 + bw * .7)}" y="3" width="${f(bw * .3 - .6)}" height="${bh - 3.5}" fill="url(#${u}h)"/>`
        + `<path d="M${x0 + 1} 4Q${cx} .8 ${x1 - 1} 4" fill="none" stroke="${mix(cloth, '#fff', .3)}" stroke-width=".6"/>`;
      const rule = (y, d = 2.4) => `<path d="M${x0 + 1} ${y}H${x1 - 1}M${x0 + 1} ${y + d}H${x1 - 1}" stroke="${gilt}" stroke-width=".7" opacity=".9"/>`;
      const st = shortTitle(t), top = style === 1 ? 22 : 17, bot = bh - (st.num ? 29 : 16);
      sp += rule(8) + rule(bh - 11);
      if (style === 1) for (const y of [16, bot + 3]) sp += `<rect x="${x0 + .5}" y="${y - 2}" width="${bw - 1}" height="4" fill="${mix(cloth, PAL.ink, .3)}"/><path d="M${x0 + .5} ${y - 1.4}H${x1 - .5}" stroke="${mix(cloth, '#fff', .35)}" stroke-width=".8"/><path d="M${x0 + .5} ${y + 2}H${x1 - .5}" stroke="${PAL.ink}" stroke-width=".7"/>`;
      if (style === 0) sp += `<path d="M${cx} ${13}l2 2l-2 2l-2 -2Z" fill="${gilt}"/>`;
      // the lettering, run down the spine
      let fit = fitSpine(st.text, bw - (panel ? 6 : 2), bot - top - 6); if (fit.squeeze && panel) { panel = null; fit = fitSpine(st.text, bw - 2, bot - top - 6); } // a title that will not fit in the panel loses the panel, not its size
      const ty = (top + bot) / 2, ink = mix(panel || cloth, PAL.ink, .55);
      if (panel) sp += `<rect x="${x0 + 2.5}" y="${top - 1}" width="${bw - 5}" height="${bot - top + 2}" fill="${panel}" stroke="${PAL.ink}" stroke-width=".6"/><rect x="${x0 + 4}" y="${top + .5}" width="${bw - 8}" height="${bot - top - 1}" fill="none" stroke="${gilt}" stroke-width=".5"/>`;
      const L = (txt, y) => letters(txt, 'sign', fit.s, { x: 0, y, anchor: 'middle', fill: gilt, track: .3, stroke: ink, sw: .7, maxW: bot - top - 6 });
      const fs = Math.min(fit.s, ...fit.lines.map((x) => fit.s * (bot - top - 6) / measure(x, 'sign', fit.s, .3))); // the drawn letter size (tests hold it to 12 CSS px)
      sp += `<g class="bk-tx" data-fs="${f(fs)}" transform="translate(${f(cx)} ${f(ty)}) rotate(90)">` + (fit.lines.length === 1 ? L(fit.lines[0], fit.s * .3) : L(fit.lines[0], -fit.s * .16) + L(fit.lines[1], fit.s * .86)) + '</g>';
      if (st.num) { const ny = bh - 20, rr = Math.min(6.8, bw * .27); sp += `<circle cx="${cx}" cy="${ny}" r="${f(rr)}" fill="none" stroke="${gilt}" stroke-width=".7"/>` + letters(st.num, 'sign', rr * 1.45, { x: cx, y: ny + rr * .5, anchor: 'middle', fill: gilt, stroke: ink, sw: .5 }); }
      const lean = g.lean ? ` transform="rotate(${g.lean} ${x0} ${bh})"` : '';
      const hd = `<g class="bk-hd" style="transform-origin:${f(cx)}px 3.5px"><path d="M${x0} 3.5L${x0 + 1} -3.5Q${cx} -8 ${x1 - 1} -3.5L${x1} 3.5Q${cx} -.5 ${x0} 3.5Z" fill="${mix(cloth, PAL.ink, .35)}" stroke="${PAL.ink}" stroke-width=".8"/>`
        + `<path d="M${x0 + 2.6} 2.6L${x0 + 3} -2.4Q${cx} -6.4 ${x1 - 3} -2.4L${x1 - 2.6} 2.6Q${cx} -1.2 ${x0 + 2.6} 2.6Z" fill="${PAL.paper}"/><path d="M${x0 + 4} 1Q${cx} -2.8 ${x1 - 4} 1M${x0 + 4} -1Q${cx} -4.8 ${x1 - 4} -1" fill="none" stroke="${PAL.sepia}" stroke-width=".35"/></g>`;
      s += `<g class="bk-sp"${lean}><g class="bk-tip" style="transform-origin:${f(cx)}px ${bh}px">${hd}<g class="bk-mv">${sp}</g></g></g>`;
      return s;
    },
    // site: the book tips out in CSS (wall.css: a woken thing), so it needs no script
  };

  // ===================================================================== 3. key: an agent's key on an S-hook
  const KEYN = ['ring', 'oval', 'trefoil', 'quatrefoil', 'shield'];
  ART.key = {
    view: [84, 150],
    label: () => 'A key on a hook',
    draw(t) {
      const H = hash(t.title), r = rng(t.title + 'k'), u = uid('ky'), iron = H % 3 === 0, shape = KEYN[(H >>> 4) % 5];
      const [hi, mid, lo] = iron ? ['#a8b0b4', '#5d666b', '#262c30'] : [PAL.brassHi, PAL.brass, PAL.brassLo];
      const hole = '#120c08';
      let defs = `<radialGradient id="${u}r" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="${hi}"/><stop offset=".5" stop-color="${mid}"/><stop offset="1" stop-color="${lo}"/></radialGradient>`
        + lin(u + 's', [[0, lo], [.3, hi], [.6, mid], [1, lo]], 0, 0, 1, 0) + BR(u + 'b', false)
        + `<radialGradient id="${u}t" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="${PAL.brassHi}"/><stop offset=".6" stop-color="${PAL.brass}"/><stop offset="1" stop-color="${PAL.brassLo}"/></radialGradient>`;
      // bow shapes: lobes (union of circles) and holes; the ring passes through the topmost hole (top edge at y=38)
      let lobes = [], holes = [], path = null;
      if (shape === 'ring') { lobes = [[42, 45, 11]]; holes = [[42, 45, 7]]; }
      else if (shape === 'oval') { path = 'M42 33.6A9.6 12.6 0 1 1 41.9 33.6Z'; holes = [[42, 46.5, 5.4, 8.5]]; }
      else if (shape === 'trefoil') { const c = 47.6; lobes = [[42, 41, 6.6], [36.3, c + 3.3, 6.6], [47.7, c + 3.3, 6.6], [42, c, 5]]; holes = [[42, 41, 3], [36.3, c + 3.3, 2.4], [47.7, c + 3.3, 2.4]]; }
      else if (shape === 'quatrefoil') { lobes = [[42, 41, 5.8], [48, 47, 5.8], [36, 47, 5.8], [42, 53, 5.8], [42, 47, 5]]; holes = [[42, 41, 3], [48, 47, 2.2], [36, 47, 2.2], [42, 53, 2.2]]; }
      else { path = 'M31 34H53V44Q53 54 42 59.5Q31 54 31 44Z'; holes = [[42, 41, 3], [42, 50, 2.6, 3.6]]; }
      const bowBot = path ? (shape === 'oval' ? 58.8 : 59.5) : Math.max(...lobes.map(([, y, rr]) => y + rr));
      const shp = (fill, extra = '') => path ? `<path d="${path}" fill="${fill}"${extra}/>` : lobes.map(([x, y, rr]) => `<circle cx="${x}" cy="${y}" r="${rr}" fill="${fill}"${extra}/>`).join('');
      const hl = holes.map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry || rx}"`);
      defs += `<mask id="${u}m" maskUnits="userSpaceOnUse" x="0" y="0" width="84" height="150"><rect width="84" height="150" fill="#fff"/>${hl.map((e) => e + ' fill="#000"/>').join('')}</mask>`;
      // shank, collars, bit cut by hash of the name
      const sT = bowBot - 2.5, tip = 126 + (H >>> 9) % 6, bw = 10 + (H >>> 12) % 6, bh = 13 + (H >>> 15) % 8, bt = tip - bh - 1;
      let bit = `M44.7 ${bt}H${44.7 + bw}`, y = bt; const cuts = 2 + (H >>> 18) % 3, step = bh / (cuts + 1);
      for (let i = 1; i <= cuts; i++) { const yy = bt + i * step - 1.3, d = 2 + r() * (bw - 5); bit += `V${f(yy)}H${f(44.7 + bw - d)}V${f(yy + 2.6)}H${44.7 + bw}`; y = yy; }
      bit += `V${tip - 1}H44.7Z`;
      if ((H >>> 21) % 2) bit += `M44.7 ${f(bt + bh * .45)}H${f(44.7 + bw * .45)}V${f(bt + bh * .45 + 2.2)}H44.7Z`;
      const collar2 = (H >>> 23) % 2 ? `<rect x="37.8" y="${f(sT + 8)}" width="8.4" height="2.6" rx="1" fill="url(#${u}s)" stroke="${PAL.ink}" stroke-width=".7"/>` : '';
      const ringC = 33.2, ringR = 7.2;
      const key = `<g opacity=".38" transform="translate(2 2)"><g mask="url(#${u}m)">${shp(PAL.ink)}</g><rect x="39.3" y="${sT}" width="5.4" height="${tip - sT + 1}" fill="${PAL.ink}"/><path d="${bit}" fill="${PAL.ink}" fill-rule="evenodd"/></g>`
        + `<path d="${bit}" fill="url(#${u}s)" fill-rule="evenodd" stroke="${PAL.ink}" stroke-width=".9" stroke-linejoin="round"/>`
        + `<rect x="39.3" y="${sT}" width="5.4" height="${tip - sT}" fill="url(#${u}s)" stroke="${PAL.ink}" stroke-width=".9"/>`
        + `<rect x="38.6" y="${tip - 1.2}" width="6.8" height="3.4" rx="1.4" fill="url(#${u}s)" stroke="${PAL.ink}" stroke-width=".8"/>`
        + `<rect x="37.4" y="${f(sT + 1)}" width="9.2" height="3.4" rx="1.2" fill="url(#${u}s)" stroke="${PAL.ink}" stroke-width=".8"/>${collar2}`
        + `<g mask="url(#${u}m)">${shp(PAL.ink, ` stroke="${PAL.ink}" stroke-width="2.2"`)}${shp(`url(#${u}r)`)}</g>`
        + hl.map((e) => e + ` fill="none" stroke="${PAL.ink}" stroke-width=".9"/>`).join('')
        + `<path d="M${f(42 - 5.5)} ${f(ringC + ringR * .55)}A${ringR} ${ringR} 0 0 0 ${f(42 + 5.5)} ${f(ringC + ringR * .55)}" fill="none" stroke="${PAL.ink}" stroke-width="2.6"/><path d="M${f(42 - 5.5)} ${f(ringC + ringR * .55)}A${ringR} ${ringR} 0 0 0 ${f(42 + 5.5)} ${f(ringC + ringR * .55)}" fill="none" stroke="url(#${u}b)" stroke-width="1.4"/>`;
      // the tag: oval brass, hung from the ring by a jump ring, stamped with the agent's initial; it turns over when the key is attended
      const face = (fill) => `<ellipse cx="30" cy="68" rx="9.6" ry="12.6" fill="${fill}" stroke="${PAL.ink}" stroke-width=".9"/><ellipse cx="30" cy="68" rx="7.8" ry="10.8" fill="none" stroke="${PAL.brassLo}" stroke-width=".6"/><circle cx="30" cy="57.9" r="1.3" fill="${hole}"/>`;
      const tag = `<g transform="rotate(${6 + (H >>> 25) % 8} 35 37)"><circle cx="35" cy="38.5" r="2.2" fill="none" stroke="${PAL.ink}" stroke-width="1.6"/><circle cx="35" cy="38.5" r="2.2" fill="none" stroke="${PAL.brass}" stroke-width=".7"/>`
        + `<path d="M34.2 40.5Q31 48 29.6 56.5M35.4 40.6Q33 48 31 56.5" fill="none" stroke="#cdbb8a" stroke-width=".7"/>`
        + `<ellipse cx="31.8" cy="69.8" rx="9.6" ry="12.6" fill="${PAL.ink}" opacity=".35"/><g class="ky-f" style="transform-origin:30px 68px"><g class="ky-f1">${face(`url(#${u}t)`)}`
        + letters(t.title[0], 'sign', 17, { x: 30.6, y: 74.6, anchor: 'middle', fill: PAL.brassHi, opacity: .7 }) + letters(t.title[0], 'sign', 17, { x: 30, y: 74, anchor: 'middle', fill: PAL.brassLo }) + '</g>'
        // the back of the tag (drawn mirrored, so it reads true once flipped): the initial again, cut in the italic, under a star
        + `<g class="ky-f2" transform="translate(60 0) scale(-1 1)">${face(PAL.brassLo)}<path d="M30 60.2l.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2-1.45-1.4 2-.3Z" fill="${PAL.brassHi}" opacity=".8"/>`
        + letters(t.title[0], 'ital', 17, { x: 30, y: 79, anchor: 'middle', fill: PAL.brassHi }) + '</g></g></g>';
      // the S-hook over the rail
      const hook = 'M38.4 12.6A4.2 4.2 0 1 1 46.2 10.2Q46.4 15.5 42 18.5Q37.6 21.6 37.8 25.2A4.2 4.2 0 0 0 46.2 25.2Q46.2 23.4 45.2 22.2';
      const ring = `<circle cx="42" cy="${ringC}" r="${ringR}" fill="none" stroke="${PAL.ink}" stroke-width="2.6"/><circle cx="42" cy="${ringC}" r="${ringR}" fill="none" stroke="url(#${u}b)" stroke-width="1.4"/>`;
      return `<defs>${defs}</defs><g class="ky-h"><path d="${hook}" fill="none" stroke="${PAL.ink}" stroke-width="3.6" stroke-linecap="round" opacity=".35" transform="translate(1.5 1.5)"/>`
        + `<g class="ky-k"><g transform="translate(42 26) scale(1.13) translate(-42 -26)"><g class="ky-turn">${ring}<g class="ky-t">${tag}</g>${key}</g></g></g>`
        + `<path d="${hook}" fill="none" stroke="${PAL.ink}" stroke-width="3.4" stroke-linecap="round"/><path d="${hook}" fill="none" stroke="url(#${u}b)" stroke-width="1.9" stroke-linecap="round"/><path d="M39.5 8.6A3.6 3.6 0 0 1 43 6.9" fill="none" stroke="${PAL.brassHi}" stroke-width=".7"/></g>`;
    },
  };

  // ===================================================================== 4. bell: the council's ship's bell on its bracket
  ART.bell = {
    view: [84, 150],
    label: () => 'A ship\u2019s bell',
    draw(t) {
      const u = uid('bl'), body = 'M33.5 30Q33.5 25.5 42 25.5Q50.5 25.5 50.5 30C52.5 42 53.5 60 57.5 73Q60.5 80 68 82.5V86Q42 90.5 16 86V82.5Q23.5 80 26.5 73C30.5 60 31.5 42 33.5 30Z';
      const ir = ['#8c969b', '#4a5357', '#1e2427'];
      let s = `<defs>${lin(u + 'g', [[0, PAL.brassLo], [.17, PAL.brassHi], [.4, PAL.brass], [.8, PAL.brassLo], [1, '#3f2e12']], 0, 0, 1, 0)}${lin(u + 'i', [[0, ir[0]], [.5, ir[1]], [1, ir[2]]], 0, 0, 1, 1)}${hatch(u + 'h', 2.2, 60, PAL.ink, .7, .55)}${hatch(u + 'r', 2.4, -40, PAL.sepia, .8, .8)}<clipPath id="${u}c"><path d="${body}"/></clipPath></defs>`;
      // the iron bracket
      s += `<path d="M14 6.5H21V48H14Z" fill="${PAL.ink}" opacity=".35" transform="translate(1.6 1.8)"/><rect x="12.5" y="5" width="8" height="43" rx="1.5" fill="url(#${u}i)" stroke="${PAL.ink}" stroke-width="1"/>`
        + `<circle cx="16.5" cy="10" r="1.6" fill="${ir[0]}" stroke="${PAL.ink}" stroke-width=".6"/><circle cx="16.5" cy="43" r="1.6" fill="${ir[0]}" stroke="${PAL.ink}" stroke-width=".6"/>`
        + `<path d="M20 12.5H50Q54.5 12.5 54.5 15.5Q54.5 18.5 51 17.5H20" fill="url(#${u}i)" stroke="${PAL.ink}" stroke-width="1"/><circle cx="54" cy="15.2" r="2.4" fill="url(#${u}i)" stroke="${PAL.ink}" stroke-width=".8"/>`
        + `<path d="M20.5 40Q22 20 38 17.5" fill="none" stroke="${PAL.ink}" stroke-width="3.2"/><path d="M20.5 40Q22 20 38 17.5" fill="none" stroke="${ir[1]}" stroke-width="1.6"/><path d="M24 30Q28 34 25 37Q22 36 24 33" fill="none" stroke="${PAL.ink}" stroke-width="1.6"/><path d="M24 30Q28 34 25 37" fill="none" stroke="${ir[0]}" stroke-width=".6"/>`
        + `<rect x="39.5" y="16.5" width="5" height="5.5" fill="url(#${u}i)" stroke="${PAL.ink}" stroke-width=".8"/>`;
      // the bell, lettered on its waist, with clapper and rope pull
      const name = (t.title || 'Council').toUpperCase();
      let bell = `<path d="${body}" fill="${PAL.ink}" opacity=".35" transform="translate(2.4 2.2)"/>`
        + `<path d="M42 21.5m-3.6 0a3.6 3.6 0 1 1 7.2 0" fill="none" stroke="${PAL.ink}" stroke-width="3"/><path d="M42 21.5m-3.6 0a3.6 3.6 0 1 1 7.2 0" fill="none" stroke="${PAL.brass}" stroke-width="1.5"/>`
        + `<ellipse cx="42" cy="86.2" rx="26" ry="3.2" fill="#24190a" stroke="${PAL.ink}" stroke-width=".8"/>`
        + `<path d="${body}" fill="url(#${u}g)" stroke="${PAL.ink}" stroke-width="1.2"/>`
        + `<g clip-path="url(#${u}c)"><rect x="49" y="24" width="22" height="66" fill="url(#${u}h)"/>`
        + `<path d="M32.5 33.5H51.5M31.8 37H52.2M24 76.5H60M18 81.6H66" fill="none" stroke="${PAL.ink}" stroke-width=".8" opacity=".8"/><path d="M32.5 34.4H51.5M24 77.4H60" fill="none" stroke="${PAL.brassHi}" stroke-width=".6" opacity=".8"/>`
        + `<path d="M36.5 30Q35.5 52 31 73" fill="none" stroke="#fff3cf" stroke-width="1.6" opacity=".5"/></g>`
        + letters(name, 'sign', 7, { x: 42.4, y: 60.4, anchor: 'middle', fill: PAL.brassHi, track: .8, maxW: 27, opacity: .6 }) + letters(name, 'sign', 7, { x: 42, y: 60, anchor: 'middle', fill: PAL.brassLo, track: .8, maxW: 27 });
      const rope = `<g class="bl-r"><path d="M42 87V117" stroke="${PAL.ink}" stroke-width="5"/><path d="M42 87V117" stroke="#d8c79c" stroke-width="3.2"/><path d="M42 87V117" stroke="url(#${u}r)" stroke-width="3.2"/>`
        + `<ellipse cx="42" cy="120" rx="5" ry="4.4" fill="#d8c79c" stroke="${PAL.ink}" stroke-width="1"/><path d="M37.5 118.5Q42 121 46.5 118.5M37.5 121.5Q42 124 46.5 121.5M40 116Q41 120 40 124M44 116Q43 120 44 124" fill="none" stroke="${PAL.sepia}" stroke-width=".6"/>`
        + `<path d="M42 124V130" stroke="${PAL.ink}" stroke-width="4.4"/><path d="M42 124V130" stroke="#d8c79c" stroke-width="2.6"/>`
        + `<path d="M39.6 129.5H44.4L47.5 142.5H36.5Z" fill="#d8c79c" stroke="${PAL.ink}" stroke-width=".9"/><path d="M40 131L38.5 142M42 131V142.5M44 131L45.5 142M41 131L40.3 142M43 131L43.7 142" stroke="${PAL.sepia}" stroke-width=".5"/><path d="M39 131.5H45" stroke="${PAL.oxblood}" stroke-width="1.2"/></g>`;
      const clap = `<path d="M42 79V87" stroke="${PAL.ink}" stroke-width="2"/><circle cx="42" cy="86" r="3.4" fill="url(#${u}i)" stroke="${PAL.ink}" stroke-width=".8"/>`;
      return s + `<g class="bl-b"><g transform="translate(42 19) scale(1.12) translate(-42 -19)">${clap}${rope}${bell}</g></g>`;
    },
    live(svg, t, X) {
      const b = svg.querySelector('.bl-b'), rp = svg.querySelector('.bl-r'); let th = 0, w = 0, ph = 0, pw = 0, still = true;
      X.tick(svg, (dt) => {
        if (still) return; w += (-30 * th - 3.4 * w) * dt; th += w * dt; pw += (-48 * (ph + th * .7) - 4 * pw) * dt; ph += pw * dt;
        b.setAttribute('transform', `rotate(${f(th)} 42 19)`); rp.setAttribute('transform', `rotate(${f(ph)} 42 87)`);
        if (Math.abs(th) < .02 && Math.abs(w) < .05 && Math.abs(ph) < .02 && Math.abs(pw) < .05) still = true;
        return !still;   // site: another frame only while it swings (live.js)
      });
      let armed = true;
      return { attend(on) { if (on && armed) { w += 70; still = false; armed = false; } if (!on) armed = true; } };
    },
  };

  // ===================================================================== 5. card: an index card standing in the drawer
  const STAMPS = ['star', 'anchor', 'cross', 'wheel'];
  ART.card = {
    view: [110, 70], plate: false,
    label: () => 'An index card',
    draw(t) {
      const H = hash(t.id), u = uid('cd'), tabX = [8, 38, 68][H % 3], ink = (H >>> 4) % 3 ? PAL.oxblood : PAL.navy;
      const outline = `M4 14H${tabX}V8Q${tabX} 4 ${tabX + 4} 4H${tabX + 28}Q${tabX + 32} 4 ${tabX + 32} 8V14H105V66H4Z`;
      let s = `<defs>${lin(u + 'p', [[0, '#f4ead0'], [1, '#dccaa0']], 0, 0, .4, 1)}${hatch(u + 'h', 2.2, 45, PAL.sepia, .5, .5)}</defs>`
        + `<g class="cd-sh" style="transition:transform .45s cubic-bezier(.2,.7,.2,1),opacity .45s"><path d="${outline}" fill="#000" opacity=".28" transform="translate(3 3.2)"/><path d="${outline}" fill="#000" opacity=".18" transform="translate(4.6 5)"/></g>`;
      let c = `<path d="${outline}" fill="url(#${u}p)" stroke="${PAL.ink}" stroke-width="1"/>`
        + `<path d="M104.3 15V65.3H5" fill="none" stroke="url(#${u}h)" stroke-width="3"/>`
        + `<path d="M4 28.5H105" stroke="${PAL.oxblood}" stroke-width=".7" opacity=".75"/><path d="M4 30H105" stroke="${PAL.oxblood}" stroke-width=".4" opacity=".6"/>`
        + `<path d="M4 37.5H105M4 44.5H105M4 51.5H105M4 58.5H105" stroke="#5f7f9a" stroke-width=".45" opacity=".7"/><path d="M14 14V66" stroke="${PAL.oxblood}" stroke-width=".45" opacity=".55"/>`
        + `<circle cx="54.5" cy="61.5" r="2" fill="#2a2118" stroke="${PAL.sepia}" stroke-width=".5"/>`
        + letters(t.title[0].toUpperCase(), 'sign', 7.5, { x: tabX + 16, y: 12, anchor: 'middle', fill: PAL.ink })
        + letters(t.title, 'ital', 13, { x: 17, y: 25.5, fill: '#1d2635', maxW: 84 });
      // the stamp: a rubber-stamped mark, faded, at a hand's angle
      const kind = STAMPS[(H >>> 8) % 4], rot = ((H >>> 12) % 30) - 15, sx = 84 + (H >>> 17) % 10, sy = 47 + (H >>> 21) % 6;
      let m = `<circle r="9" fill="none" stroke="${ink}" stroke-width="1.2"/><circle r="7" fill="none" stroke="${ink}" stroke-width=".5" stroke-dasharray="1 1.2"/>`;
      if (kind === 'star') { let d = ''; for (let i = 0; i < 10; i++) { const a = (i * 36 - 90) * D2R, rr = i % 2 ? 2.2 : 5; d += (i ? 'L' : 'M') + f(Math.cos(a) * rr) + ' ' + f(Math.sin(a) * rr); } m += `<path d="${d}Z" fill="${ink}"/>`; }
      else if (kind === 'anchor') m += `<path d="M0 -5V4.5M-2.5 -2.6H2.5M-4.5 1Q-3.5 5 0 5Q3.5 5 4.5 1" fill="none" stroke="${ink}" stroke-width="1.1"/><circle cy="-5.5" r="1.2" fill="none" stroke="${ink}" stroke-width=".8"/>`;
      else if (kind === 'cross') m += `<path d="M-4.5 -4.5L4.5 4.5M4.5 -4.5L-4.5 4.5" stroke="${ink}" stroke-width="1.4"/><circle r="1.6" fill="${ink}"/>`;
      else { let d = ''; for (let i = 0; i < 8; i++) { const a = i * 45 * D2R; d += `M${f(Math.cos(a) * 1.6)} ${f(Math.sin(a) * 1.6)}L${f(Math.cos(a) * 5.4)} ${f(Math.sin(a) * 5.4)}`; } m += `<path d="${d}" stroke="${ink}" stroke-width="1"/><circle r="3.6" fill="none" stroke="${ink}" stroke-width=".9"/>`; }
      c += `<g transform="translate(${sx} ${sy}) rotate(${rot})" opacity=".58">${m}</g>`;
      return s + `<g class="cd-c" style="transition:transform .45s cubic-bezier(.2,.7,.2,1)">${c}</g>`;
    },
    // site: the card lifts in CSS (wall.css), so it needs no script
  };
})();

export {};
