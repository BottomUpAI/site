// art-tide.js: the tide gauge (a quay wall with a tide staff and a tide dial, driven by src/tide.js) and the five flat things in the record drawer. (copied from the wall prototype; site: ES module, changes marked `site:`, see docs/builds-wall.md)
import { PAL, ART, hash, rng, uid, esc, r1, madeBy, named, joinS, labelFor, letters, measure, shared } from './core.js';
import { tideAt, extremes } from './tide.js';
(() => {
  // ---------------------------------------------------------------- the tide gauge
  // Staff scale: heights are metres above mean sea level (the model's datum). The model's own range over 2026-27 is -1.77 to +1.46 m.
  const TOP_H = 1.7, TOP_Y = 104, K = 23.2;                 // y of a height h on the staff: 104 at +1.7 m, 23.2 units per metre (7.07 per foot)
  const Y = (h) => TOP_Y - (h - TOP_H) * K;
  const CX = 276, CY = 64, R = 40;                          // the dial
  const pad = (n) => String(n).padStart(2, '0');
  // every time is told in the bay's own clock (Pacific time), as the night shading follows the bay's own sun
  const BAYF = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Los_Angeles', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const BAYZ = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', timeZoneName: 'long' });
  const hhmm = (ms) => { const p = BAYF.formatToParts(new Date(ms)), g = (k) => (p.find((x) => x.type === k) || {}).value || '00'; return pad(+g('hour') % 24) + ':' + g('minute'); };
  const zone = (ms) => ((BAYZ.formatToParts(new Date(ms)).find((x) => x.type === 'timeZoneName') || {}).value || 'Pacific time');
  // the time, lettered over the hand with a rim of dial paper round it, so the hand never hides a figure
  const TIMET = (X, txt, y) => X.letters(txt, 'sign', 12, { x: CX, y, anchor: 'middle', fill: X.PAL.parchment, track: .4, stroke: X.PAL.parchment, sw: 2.6 }) + X.letters(txt, 'sign', 12, { x: CX, y, anchor: 'middle', fill: X.PAL.ink, track: .4 });
  const TIME = (X, ms, y) => TIMET(X, hhmm(ms), y);
  const YHI = CY - 8.5, YLO = CY + 21;
  const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);

  // everything the picture and the words show, from the model at one moment
  function state(now) {
    const h = tideAt(now), rising = tideAt(now + 5 * 6e4) > tideAt(now - 5 * 6e4);
    const ex = extremes(now - 15 * 36e5, now + 30 * 36e5);
    let prev = null, next = null;
    for (const e of ex) { if (e.t <= now) prev = e; else if (!next) next = e; }
    const nextHigh = ex.find((e) => e.t > now && e.type === 'high'), nextLow = ex.find((e) => e.t > now && e.type === 'low');
    let ang = 0;                                              // dial: high water at the top, ebb down the right, low at the bottom, flood up the left
    if (prev && next) { const fr = Math.min(1, Math.max(0, (now - prev.t) / (next.t - prev.t))); ang = (prev.type === 'high' ? 0 : 180) + 180 * fr; }
    return { h, rising, nextHigh, nextLow, ang, night: nightness(new Date(now)) };
  }
  // 0 by day, 1 by night, at the bay itself (North Spit, 40.77 N 124.22 W) whatever the visitor's own clock says:
  // the bay's apparent solar hour from UTC, its longitude and the equation of time; sunrise and sunset from the Sun's declination
  const LAT = 40.77, LON = -124.22;
  function nightness(d) {
    const sol = new Date(d.getTime() + (LON / 15) * 36e5);                // the bay's mean solar time, read with the UTC getters
    const doy = (Date.UTC(sol.getUTCFullYear(), sol.getUTCMonth(), sol.getUTCDate()) - Date.UTC(sol.getUTCFullYear(), 0, 0)) / 864e5;
    const B = (2 * Math.PI * (doy - 81)) / 364, eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);   // minutes
    const hr = (((sol.getUTCHours() + sol.getUTCMinutes() / 60 + eot / 60) % 24) + 24) % 24;
    const rad = Math.PI / 180, dec = 23.44 * Math.sin((2 * Math.PI * (doy - 81)) / 365) * rad, lat = LAT * rad;
    const half = Math.acos(Math.min(1, Math.max(-1, (Math.sin(-0.833 * rad) - Math.sin(lat) * Math.sin(dec)) / (Math.cos(lat) * Math.cos(dec))))) / rad / 15;
    const rise = 12 - half, set = 12 + half, ramp = (x) => Math.min(1, Math.max(0, x / 0.8 + 0.5));
    return Math.max(ramp(rise - hr), ramp(hr - set));
  }
  const words = (s) => {
    const lvl = s.h >= 0 ? `${f1(s.h)} metres above mean sea level` : `${f1(-s.h)} metres below mean sea level`;
    const hi = s.nextHigh ? `high water at ${hhmm(s.nextHigh.t)}` : '', lo = s.nextLow ? `low water at ${hhmm(s.nextLow.t)}` : '';
    const order = s.rising ? [hi, lo] : [lo, hi];
    return `Tide at Humboldt Bay: ${s.rising ? 'rising' : 'falling'}, ${lvl}, ${order.filter(Boolean).join(', then ')}${hi || lo ? ', ' + zone((s.nextHigh || s.nextLow).t) + ' at the bay' : ''}`;
  };

  // paper-and-stone grain as a still tile of specks (a filter here would be recomputed every frame the water moves)
  const grainTile = (id, r, S = 46) => { const d = ['', '', '']; for (let i = 0; i < 800; i++) { const x = (r() * S).toFixed(1), y = (r() * S).toFixed(1), z = (.25 + r() * .5).toFixed(2); d[i % 3] += `M${x} ${y}h${z}v${z}h-${z}z`; }
    return `<pattern id="${id}" width="${S}" height="${S}" patternUnits="userSpaceOnUse"><path d="${d[0]}" fill="#14120d"/><path d="${d[1]}" fill="#14120d" opacity=".55"/><path d="${d[2]}" fill="#f4ead0" opacity=".3"/></pattern>`; };
  // one period of the swell, drawn from x0 to x1 (period P, amplitude A): a crest-and-trough line that tiles
  const swell = (x0, x1, P, A, y = 0) => { let d = `M${x0} ${y}`; for (let x = x0; x < x1; x += P) d += `q${P / 4} ${-A} ${P / 2} 0t${P / 2} 0`; return d; };

  // a moving L picture: the shell's drop-shadow on the whole thing would be re-blurred every frame, so the same shadow is cast once
  // from a still box behind the (rectangular) frame, and the picture gets a layer of its own
  const stillShadow = (svg, a) => { const fr = svg.parentNode; svg.style.willChange = 'transform';
    if (!a || !fr || !fr.classList || !fr.classList.contains('fr') || fr.classList.contains('bare') || fr.querySelector('.stillsh')) return;
    const sh = document.createElement('span'); sh.className = 'stillsh'; sh.setAttribute('aria-hidden', 'true');
    sh.style.cssText = 'position:absolute;inset:0;box-shadow:0 14px 14px rgba(0,0,0,.5);pointer-events:none'; fr.prepend(sh); a.style.filter = 'none'; };

  // slow ambient motion is written to the picture 24 times a second (a film's rate): each write re-lays the page's layers, and a drift of a
  // few units a second looks the same at 24 as at 60 (on a mid phone this is the difference between a smooth wall and a halting one)
  const tick24 = (X, svg, fn) => { let acc = 0, slot = -1; X.tick(svg, (dt, t) => { acc += dt; const k = Math.floor(t * 24); if (k === slot) return; slot = k; fn(acc, t); acc = 0; }); };   // every picture writes on the same frames (the shared clock's t), so the frames between stay idle

  ART.tide = {
    view: [340, 200],
    draw(t, X) {
      const P = X.PAL, u = (p) => X.uid('td' + p), s = state(X.now()), r = X.rng('quay-' + t.id);
      const id = { clip: u('c'), grain: u('g'), stone: u('s'), lamp: u('l'), sky: u('k'), hatch: u('h'), whatch: u('w'), water: u('wa'), brass: u('b'), face: u('f'), glow: u('o'), wet: u('e') };
      const L = (txt, font, size, o) => X.letters(txt, font, size, o);
      // ---- wall: ashlar courses, joints in one path, highlights (lamp side, upper left) and shade (lower right) in one path each
      let joints = '', hi = '', lo = '', tints = '';
      for (let y = 24, row = 0; y < 200; row++) {
        const ch = 11 + Math.floor(r() * 4); let x = -((row * 17) % 30);
        joints += `M0 ${y}H340`;
        while (x < 340) {
          const w = 24 + Math.floor(r() * 22);
          joints += `M${x + w} ${y}v${ch}`;
          hi += `M${x + 1.5} ${y + ch - 1.5}V${y + 1.5}H${x + w - 2}`;
          lo += `M${x + 2} ${y + ch - 1}H${x + w - 1}V${y + 2}`;
          const k = r(); if (k < 0.35) tints += `<rect x="${x + 0.6}" y="${y + 0.6}" width="${w - 1.2}" height="${ch - 1.2}" fill="${k < 0.15 ? '#6f6656' : '#a59a82'}" opacity=".45"/>`;
          x += w;
        }
        y += ch;
      }
      // wet stone and weed below the usual high water (about +1.0 m above mean sea level), ragged
      let wet = `M0 ${Y(1.05)}`; for (let x = 0; x <= 340; x += 10) wet += `L${x} ${(Y(1.05) + r() * 4 - 1).toFixed(1)}`; wet += 'V200H0Z';
      let weed = `M0 ${Y(-0.35)}`; for (let x = 0; x <= 340; x += 3) weed += `L${x} ${(Y(-0.35) + r() * 3.5 - (x % 6 ? 0 : 2.5)).toFixed(1)}`; weed += 'V200H0Z';
      // ---- tide staff, feet marks against mean sea level (numbers every two feet)
      let marks = '', nums = '';
      for (let f = -8; f <= 6.01; f += 0.5) {
        const y = Y(f * 0.3048); if (y < 94 || y > 202) continue;
        const whole = Math.abs(f % 1) < 1e-6;
        marks += `M${whole ? 113 : 118} ${y.toFixed(1)}H124`;
        if (whole && Math.abs(f % 2) < 1e-6) nums += L(String(f), 'sign', 6.4, { x: 112, y: y + 2.3, anchor: 'end', fill: f === 0 ? P.oxblood : P.ink });
      }
      // ---- dial: ticks, the two lettered times, the hand
      let ticks = '';
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * 2 * Math.PI, big = i % 6 === 0, r0 = big ? 27.5 : 30.5, r1 = 33;
        ticks += `M${(CX + Math.sin(a) * r0).toFixed(1)} ${(CY - Math.cos(a) * r0).toFixed(1)}L${(CX + Math.sin(a) * r1).toFixed(1)} ${(CY - Math.cos(a) * r1).toFixed(1)}`;
      }
      let rivets = '';
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * Math.PI + 0.39; rivets += `<circle cx="${(CX + Math.sin(a) * 37).toFixed(1)}" cy="${(CY - Math.cos(a) * 37).toFixed(1)}" r="1.1" fill="${P.brassLo}" stroke="${P.brassHi}" stroke-width=".4"/>`; }
      const timeHi = s.nextHigh ? TIME(X, s.nextHigh.t, YHI) : '';
      const timeLo = s.nextLow ? TIME(X, s.nextLow.t, YLO) : '';
      const hand = `<path d="M${CX} ${CY - 31}L${CX + 2.2} ${CY - 24}L${CX + 1} ${CY - 22}L${CX + 1.2} ${CY + 6}L${CX - 1.2} ${CY + 6}L${CX - 1} ${CY - 22}L${CX - 2.2} ${CY - 24}Z" fill="${P.navy}" stroke="${P.ink}" stroke-width=".6" stroke-linejoin="round"/>`
        + `<circle cx="${CX}" cy="${CY + 10}" r="4.2" fill="${P.navy}" stroke="${P.ink}" stroke-width=".6"/><circle cx="${CX + 1.6}" cy="${CY + 9.2}" r="3.4" fill="${P.parchment}"/>`; // tail: a crescent moon
      // ---- water (all relative to the surface at y=0): body, hatching, crest glints, the lantern's reflection, the float arrow
      const body = swell(-68, 440, 34, 1.6) + 'V130H-68Z';
      let glints = ''; for (let i = 0; i < 14; i++) { const x = -60 + i * 37 + r() * 12, y = 4 + r() * 22; glints += `M${x.toFixed(1)} ${y.toFixed(1)}q${3 + r() * 3} -1.2 ${7 + r() * 5} 0`; }
      let refl = ''; for (let i = 0; i < 7; i++) { const w = 9 - i * 0.9; refl += `M${(50 - w / 2 + (i % 2 ? 1.5 : -1)).toFixed(1)} ${3 + i * 3.6}h${w.toFixed(1)}`; }
      const yW = Y(s.h).toFixed(2), night = s.night.toFixed(2), lit = s.night > 0.3 ? 1 : 0;
      const ease = (ms) => `transition:transform ${ms}ms cubic-bezier(.45,0,.55,1)`;
      return `<defs>
<clipPath id="${id.clip}"><rect width="340" height="200"/></clipPath>
${grainTile(id.grain, X.rng('quay-grain'))}
<linearGradient id="${id.stone}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b7ab90"/><stop offset=".55" stop-color="#94896f"/><stop offset="1" stop-color="#6e6553"/></linearGradient>
<linearGradient id="${id.sky}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fb0b4"/><stop offset="1" stop-color="#d9cfae"/></linearGradient>
<linearGradient id="${id.water}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4d6a78"/><stop offset=".35" stop-color="${P.blueGrey}"/><stop offset="1" stop-color="${P.navy}"/></linearGradient>
<linearGradient id="${id.brass}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${P.brassHi}"/><stop offset=".45" stop-color="${P.brass}"/><stop offset="1" stop-color="${P.brassLo}"/></linearGradient>
<radialGradient id="${id.face}" cx=".38" cy=".34" r=".75"><stop offset="0" stop-color="#f4ead0"/><stop offset=".7" stop-color="${P.parchment}"/><stop offset="1" stop-color="#cdb98f"/></radialGradient>
<radialGradient id="${id.lamp}" cx="0" cy="0" r="1.25"><stop offset="0" stop-color="#ffe7b0" stop-opacity=".32"/><stop offset=".6" stop-color="#ffe7b0" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></radialGradient>
<radialGradient id="${id.glow}"><stop offset="0" stop-color="${P.lamp}" stop-opacity=".75"/><stop offset=".35" stop-color="${P.lamp}" stop-opacity=".25"/><stop offset="1" stop-color="${P.lamp}" stop-opacity="0"/></radialGradient>
<pattern id="${id.hatch}" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V3" stroke="${P.ink}" stroke-width=".7"/></pattern>
<pattern id="${id.whatch}" width="40" height="3.2" patternUnits="userSpaceOnUse"><path d="M0 1.6H40" stroke="${P.ink}" stroke-width=".55"/></pattern>
</defs>
<g clip-path="url(#${id.clip})">
<rect width="340" height="16" fill="url(#${id.sky})"/>
<path d="M140 16v-8q0-3 4-3.4h6q4 .4 4 3.4v8z" fill="#2a2a28" stroke="${P.ink}" stroke-width="1"/><path d="M138 8.5h18" stroke="${P.ink}" stroke-width="1.6"/>
<rect y="24" width="340" height="176" fill="url(#${id.stone})"/>${tints}
<path d="${hi}" fill="none" stroke="#d8cdb0" stroke-width=".9" opacity=".7"/>
<path d="${lo}" fill="none" stroke="#4a4235" stroke-width=".9" opacity=".75"/>
<path d="${joints}" fill="none" stroke="#3b3529" stroke-width=".8" opacity=".8"/>
<path d="${wet}" fill="#2f3a36" opacity=".42"/><path d="${weed}" fill="#2e3324" opacity=".6"/>
<rect y="24" width="340" height="176" fill="url(#${id.hatch})" opacity=".14"/>
<rect x="-2" y="13" width="344" height="11" fill="#a89c80" stroke="${P.ink}" stroke-width="1.1"/>
<path d="M0 15.2H340" stroke="#e3d8bb" stroke-width="1" opacity=".8"/><path d="M58 13v11M131 13v11M209 13v11M292 13v11" stroke="${P.ink}" stroke-width=".8"/>
<rect y="24" width="340" height="3.5" fill="url(#${id.hatch})" opacity=".8"/>
<g fill="none" stroke="${P.ink}"><path d="M200 24V200M212 24V200" stroke-width="2.2" opacity=".3" transform="translate(2.5 3)"/><path d="M200 24V200M212 24V200" stroke-width="1.8"/>
<path d="${Array.from({ length: 18 }, (_, i) => `M200 ${32 + i * 10}H212`).join('')}" stroke-width="1.4"/><path d="M200 24q6-4 12 0" stroke-width="1.6"/></g>
<g fill="none"><path d="M160 61v5" stroke="${P.ink}" stroke-width="1.6"/><circle cx="162.5" cy="75.5" r="7" stroke="${P.ink}" stroke-width="3.4" opacity=".3"/><circle cx="160" cy="72.5" r="7" stroke="#2b2622" stroke-width="2.6"/><path d="M155.5 68.5a6 6 0 0 1 6-2.4" stroke="#8b8172" stroke-width=".9"/></g>
<g>
<path d="M26 31h5v22h-5zM31 35q14 0 19 2v3" fill="none" stroke="${P.ink}" stroke-width="3" opacity=".28" transform="translate(3 4)"/>
<rect x="24" y="30" width="5" height="22" rx="1" fill="#2b2622" stroke="${P.ink}" stroke-width=".8"/>
<path d="M29 34q14 0 18 2v4M29 41q6 0 9-4" fill="none" stroke="#2b2622" stroke-width="2"/>
<path d="M40 43l7-4 7 4z" fill="#2b2622" stroke="${P.ink}" stroke-width="1"/>
<rect x="41" y="43" width="12" height="15" fill="${lit ? P.lamp : '#3b4a52'}" data-k="glass" style="transition:fill 2.5s"/>
<path d="M44.5 47q1-2 3-2" stroke="#e6eef0" stroke-width=".8" fill="none" opacity="${lit ? 0 : 0.7}" data-k="sheen" style="transition:opacity 2.5s"/>
<path d="M41 43h12v15H41zM47 43v15" fill="none" stroke="${P.ink}" stroke-width="1.1"/>
<path d="M39.5 58h15l-2.5 4h-10z" fill="#2b2622" stroke="${P.ink}" stroke-width="1"/>
<path d="M54 44v15" stroke="${P.ink}" stroke-width="2" opacity=".3" transform="translate(2.5 2)"/>
</g>
<rect x="124" y="95" width="3.5" height="110" fill="${P.ink}" opacity=".3"/>
<rect x="101" y="92" width="23" height="112" fill="${P.paper}" stroke="${P.ink}" stroke-width="1.2"/>
<path d="M102.2 93.5V203" stroke="#fffaf0" stroke-width="1" opacity=".7"/><path d="M122.6 94V203" stroke="#b6a57f" stroke-width="1.2"/>
<path d="${marks}" stroke="${P.ink}" stroke-width="1.15"/>${nums}
<path d="M113 ${Y(0).toFixed(1)}H124" stroke="${P.oxblood}" stroke-width="1.4"/>
<path d="M99 90h27v3h-27z" fill="#2b2622" stroke="${P.ink}" stroke-width=".8"/>
<g fill="#2b2622" stroke="${P.ink}" stroke-width=".6"><rect x="98" y="107" width="29" height="2.6"/><rect x="98" y="149" width="29" height="2.6"/><rect x="98" y="190" width="29" height="2.6"/></g>
<g data-k="water" style="transform:translateY(${yW}px);${ease(6000)}">
<g data-k="bob">
<g data-k="w1"><path d="${body}" fill="url(#${id.water})" opacity=".95"/><path d="${body}" fill="url(#${id.whatch})" opacity=".35"/><path d="${swell(-68, 440, 34, 1.6)}" fill="none" stroke="${P.ink}" stroke-width="1.1"/><path d="${swell(-68, 440, 34, 1.6, 1.4)}" fill="none" stroke="#c9d3cf" stroke-width=".7" opacity=".55"/></g>
<g data-k="w2"><path d="${swell(-114, 460, 57, 1.1, 9)}${swell(-114, 460, 57, 0.8, 19)}" fill="none" stroke="#a8b8b8" stroke-width=".7" opacity=".45"/></g>
<g data-k="w3"><path d="${glints}" fill="none" stroke="#dfe6dc" stroke-width=".8" opacity=".55"/></g>
<path data-k="refl" d="${refl}" stroke="${P.lamp}" stroke-width="1.3" opacity="${lit * 0.85}" style="transition:opacity 2.5s"/>
<g transform="translate(140 -5)"><g data-k="arrow" style="transform:rotate(${s.rising ? 0 : 180}deg);transform-origin:0 0;${ease(1500)}"><path d="M0 -6l4.2 5.5h-2.4v6h-3.6v-6h-2.4z" fill="url(#${id.brass})" stroke="${P.ink}" stroke-width=".8" stroke-linejoin="round"/></g></g>
</g></g>
<rect data-k="night" width="340" height="200" fill="${P.night}" opacity="${(s.night * 0.5).toFixed(2)}" style="transition:opacity 4s"/>
<circle cx="${CX + 4}" cy="${CY + 5}" r="${R + 1}" fill="${P.ink}" opacity=".35"/>
<circle cx="${CX}" cy="${CY}" r="${R}" fill="url(#${id.brass})" stroke="${P.ink}" stroke-width="1.3"/>
<path d="M${CX - 28} ${CY - 26}a${R - 2} ${R - 2} 0 0 1 40 -11" fill="none" stroke="#fff1c4" stroke-width="1.2" opacity=".7"/>${rivets}
<circle cx="${CX}" cy="${CY}" r="34" fill="url(#${id.face})" stroke="${P.ink}" stroke-width="1"/>
<path d="M${CX + 26} ${CY + 22}a34 34 0 0 1 -50 4" fill="none" stroke="url(#${id.hatch})" stroke-width="3" opacity=".45"/>
<path d="${ticks}" stroke="${P.ink}" stroke-width="1"/>
${L('HIGH WATER', 'sign', 5.6, { x: CX, y: CY - 22.5, anchor: 'middle', fill: P.ink, track: 30 })}
${L('LOW WATER', 'sign', 5.6, { x: CX, y: CY + 28.5, anchor: 'middle', fill: P.ink, track: 30 })}
<g data-k="hand" style="transform:rotate(${s.ang.toFixed(2)}deg);transform-origin:${CX}px ${CY}px;${ease(3000)}">
<g transform="translate(1.6 2)" opacity=".28" fill="${P.ink}"><path d="M${CX} ${CY - 31}L${CX + 2.2} ${CY - 24}L${CX + 1.2} ${CY + 6}L${CX - 1.2} ${CY + 6}L${CX - 2.2} ${CY - 24}Z"/><circle cx="${CX}" cy="${CY + 10}" r="4.2"/></g>${hand}</g>
<circle cx="${CX}" cy="${CY}" r="3" fill="url(#${id.brass})" stroke="${P.ink}" stroke-width=".7"/>
<g data-k="thi" style="transition:opacity .9s">${timeHi}</g><g data-k="thi2" opacity="0" style="transition:opacity .9s"></g>
<g data-k="tlo" style="transition:opacity .9s">${timeLo}</g><g data-k="tlo2" opacity="0" style="transition:opacity .9s"></g>
<circle data-k="glow" cx="47" cy="50" r="46" fill="url(#${id.glow})" opacity="${lit}" style="transition:opacity 2.5s"/>
<rect width="340" height="200" fill="url(#${id.lamp})"/>
<rect width="340" height="200" fill="url(#${id.grain})" opacity=".3"/>
</g>`;
    },
    live(svg, t, X, a) {
      stillShadow(svg, a);
      const q = (k) => svg.querySelector(`[data-k="${k}"]`), P = X.PAL;
      let ang = state(X.now()).ang, wyW = NaN, rise = null, first = true, slots = { hi: [q('thi'), q('thi2'), 0, ''], lo: [q('tlo'), q('tlo2'), 0, ''] };
      const cross = (sl, txt, y) => { // the old time fades out as the new one fades in
        if (txt === sl[3]) return; const first = sl[3] === ''; sl[3] = txt;
        if (first) return; const nx = 1 - sl[2];
        sl[nx].innerHTML = txt ? TIMET(X, txt, y) : '';
        sl[nx].setAttribute('opacity', 1); sl[1 - nx].setAttribute('opacity', 0); sl[2] = nx;
      };
      const upd = () => {
        const s = state(X.now()), lit = s.night > 0.3 ? 1 : 0;
        // site: each of these moves a layer by a slow transition, a repaint for seconds; the tide changes by a fraction of a unit in a minute,
        // so water and hand are written only when they would have moved a visible step (half a unit, a half degree): the real tide, in fewer repaints
        const wy = Y(s.h); if (first || Math.abs(wy - wyW) >= .5) { wyW = wy; q('water').style.transform = `translateY(${wy.toFixed(2)}px)`; }
        const d = ((s.ang - (ang % 360)) % 360 + 540) % 360 - 180; if (first || Math.abs(d) >= .5) { ang += d; q('hand').style.transform = `rotate(${ang.toFixed(2)}deg)`; }
        if (s.rising !== rise) { rise = s.rising; q('arrow').style.transform = `rotate(${rise ? 0 : 180}deg)`; }
        first = false;
        q('night').setAttribute('opacity', (s.night * 0.5).toFixed(2));
        q('glow').setAttribute('opacity', lit); q('refl').setAttribute('opacity', lit * 0.85); q('sheen').setAttribute('opacity', lit ? 0 : 0.7);
        q('glass').style.fill = lit ? P.lamp : '#3b4a52';
        cross(slots.hi, s.nextHigh ? hhmm(s.nextHigh.t) : '', YHI); cross(slots.lo, s.nextLow ? hhmm(s.nextLow.t) : '', YLO);
        a.setAttribute('aria-label', labelFor(t, words(s))); // site: the whole label, as the page's (core.js labelFor)
      };
      X.every(60e3, upd);
      const w1 = q('w1'), w2 = q('w2'), w3 = q('w3'), bob = q('bob'), refl = q('refl');
      tick24(X, svg, (dt, tt) => {
        w1.setAttribute('transform', `translate(${((tt * 5.2) % 34).toFixed(2)} 0)`);
        w2.setAttribute('transform', `translate(${(-(tt * 3.1) % 57).toFixed(2)} 0)`);
        w3.setAttribute('transform', `translate(${((tt * 1.7) % 37).toFixed(2)} ${(Math.sin(tt * 0.9) * 0.8).toFixed(2)})`);
        bob.setAttribute('transform', `translate(0 ${(Math.sin(tt * 0.83) * 0.7 + Math.sin(tt * 0.37) * 0.4).toFixed(2)})`);
        refl.setAttribute('transform', `translate(${(Math.sin(tt * 1.3) * 0.8).toFixed(2)} 0)`);
      });
      return {};   // the swell drifts only while the gauge is awake (live.js runs the tick then): at rest it is still
    },
    // site: the build's label names the thing only; live() adds the level and the next waters, with the browser's time
    label() { return 'Tide at Humboldt Bay'; },
  };

  // ---------------------------------------------------------------- flat things, seen from above on the drawer's felt
  // wrap(shadowShape, body): a soft two-step shadow cast down and to the right (lamp at upper left); attend lifts the body and lengthens the shadow
  const flat = (key, draw) => {
    ART[key] = {
      view: [130, 90], plate: false,
      draw(t, X) {
        const [shape, body] = draw(t, X);
        return `<g data-k="sh" style="transition:transform .6s cubic-bezier(.2,.7,.2,1),opacity .6s;opacity:.85"><g transform="translate(2.2 3)" opacity=".5" fill="#080605">${shape}</g><g transform="translate(4 5.5)" opacity=".22" fill="#080605">${shape}</g></g>`
          + `<g data-k="bd" style="transition:transform .6s cubic-bezier(.2,.7,.2,1)">${body}</g>`;
      },
      // site: the flat thing lifts in CSS (wall.css), so it needs no script; its name gets a noun: a record door
      label() { return 'A door'; },
    };
  };
  // a parchment label with four small brass corners, lettered with the thing's name
  const label = (X, title, x, y, w, h, o = {}) => {
    const P = X.PAL, c = 3.2, corner = (cx, cy, sx, sy) => `<path d="M${cx} ${cy}h${sx * c}l${-sx * c} ${sy * c}z" fill="${P.brass}" stroke="${P.brassLo}" stroke-width=".4"/>`;
    return `<g${o.rot ? ` transform="rotate(${o.rot} ${x + w / 2} ${y + h / 2})"` : ''}><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${o.fill || P.paper}" stroke="${P.ink}" stroke-width=".8"/>`
      + `<rect x="${x + 1.6}" y="${y + 1.6}" width="${w - 3.2}" height="${h - 3.2}" fill="none" stroke="${P.sepia}" stroke-width=".4"/>`
      + corner(x, y, 1, 1) + corner(x + w, y, -1, 1) + corner(x, y + h, 1, -1) + corner(x + w, y + h, -1, -1)
      + (o.rules ? `<path d="M${x + 5} ${y + h - 4.5}h${w - 10}" stroke="${P.slate}" stroke-width=".4"/>` : '')
      + X.letters(title, 'sign', o.size || h * 0.56, { x: x + w / 2, y: y + h * (o.rules ? 0.56 : 0.68), anchor: 'middle', fill: P.ink, maxW: w - 9, track: 20 }) + '</g>';
  };
  const lit = (X, id, a, b) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const hatchPat = (id, col, gap = 2.4, ang = 45, w = .5) => `<pattern id="${id}" width="${gap}" height="${gap}" patternUnits="userSpaceOnUse" patternTransform="rotate(${ang})"><path d="M0 0V${gap}" stroke="${col}" stroke-width="${w}"/></pattern>`;

  // a bound journal, closed: cloth boards, leather quarter-binding and corners, a ribbon from the tail
  flat('flat-blog', (t, X) => {
    const P = X.PAL, g = X.uid('fb'), h = X.uid('fh'), x = 16, y = 10, w = 98, ht = 68;
    const shape = `<rect x="${x}" y="${y}" width="${w}" height="${ht}" rx="2"/><path d="M88 ${y + ht}l3 9l4-3l3 3l-2-9z"/>`;
    return [shape, `<defs>${lit(X, g, '#2f4766', P.navy)}${hatchPat(h, P.ink, 1.8, 30, .35)}</defs>
<path d="M88 ${y + ht - 2}q1 7 3 11l3-3 3 3q-2-5-3-11z" fill="${P.ochre}" stroke="${P.ink}" stroke-width=".7"/>
<rect x="${x}" y="${y}" width="${w}" height="${ht}" rx="2" fill="url(#${g})" stroke="${P.ink}" stroke-width="1.2"/>
<rect x="${x}" y="${y}" width="${w}" height="${ht}" rx="2" fill="url(#${h})" opacity=".35"/>
<path d="M${x + w - 14} ${y}h12q2 0 2 2v12zM${x + w - 14} ${y + ht}h12q2 0 2-2v-12z" fill="${P.sepia}" stroke="${P.ink}" stroke-width=".8"/>
<path d="M${x + 2} ${y}h16v${ht}h-16q-2 0-2-2v-${ht - 4}q0-2 2-2z" fill="${P.sepia}" stroke="${P.ink}" stroke-width=".9"/>
<path d="M${x + 18.5} ${y + 1}v${ht - 2}" stroke="${P.brassHi}" stroke-width=".6" opacity=".8"/><path d="M${x + 3} ${y + 2}v${ht - 4}" stroke="#a07548" stroke-width=".8" opacity=".7"/>
<path d="M${x + 20} ${y + ht - 1.2}h${w - 21}V${y + 2}" fill="none" stroke="${P.ink}" stroke-width="1" opacity=".5"/>
${label(X, t.title, 40, 34, 56, 18)}`];
  });

  // loose leaves tied with tape, index tabs out along the fore-edge
  flat('flat-wiki', (t, X) => {
    const P = X.PAL, r = X.rng('wiki'), tabs = ['A', 'D', 'H', 'M', 'R', 'W'], cols = [P.ochre, P.parchment, '#8ea0a6', P.ochre, P.parchment, '#8ea0a6'];
    const sheets = [[-4, 0, 0], [3, 1, 1], [-1.2, -1, -1]];
    let shape = '', body = '', tb = '';
    tabs.forEach((c, i) => { const ty = 14 + i * 10.5; tb += `<g transform="rotate(${(r() * 2 - 1).toFixed(1)} 108 ${ty})"><path d="M103 ${ty}h7q2.4 0 2.4 2.4v5.2q0 2.4-2.4 2.4h-7z" fill="${cols[i]}" stroke="${P.ink}" stroke-width=".7"/>${X.letters(c, 'sign', 6, { x: 109, y: ty + 7.3, anchor: 'middle', fill: P.ink })}</g>`; });
    shape = `<path d="M18 9h90v6h4v64h-4v3H18z"/>`;
    sheets.forEach(([a, dx, dy], i) => { body += `<rect x="${20 + dx}" y="${10 + dy}" width="86" height="70" fill="${i === 2 ? P.paper : '#ddcca3'}" stroke="${P.ink}" stroke-width=".8" transform="rotate(${a} 63 45)"/>`; });
    body = body.replace(/<rect[^>]*?\/>$/, (m) => tb + m);
    let lines = ''; for (let i = 0; i < 9; i++) { const ly = 22 + i * 6.2; if (ly > 31 && ly < 52) continue; lines += `M27 ${ly}h${(40 + r() * 26).toFixed(1)}`; }
    const tape = '#d8c79c';
    return [shape, `${body}<g transform="rotate(-1.2 63 45)"><path d="${lines}" stroke="${P.sepia}" stroke-width=".45" opacity=".55"/>
<path d="M18 63.5h91v5H18z" fill="${tape}" stroke="${P.ink}" stroke-width=".6"/><path d="M84 9v72h5V9z" fill="${tape}" stroke="${P.ink}" stroke-width=".6"/>
<path d="M18 66h91M86.5 9v72" stroke="${P.sepia}" stroke-width=".3" stroke-dasharray="1 1"/>
<path d="M86.5 66q-10-9-13 1q5 4 13-1zM86.5 66q12-8 14 2q-6 3-14-2z" fill="${tape}" stroke="${P.ink}" stroke-width=".7"/>
<path d="M86 67q-4 8-10 13M87 67q3 8 9 12" fill="none" stroke="${tape}" stroke-width="2.6"/><path d="M86 67q-4 8-10 13M87 67q3 8 9 12" fill="none" stroke="${P.ink}" stroke-width=".4" opacity=".7"/>
<circle cx="86.5" cy="66" r="2.3" fill="${tape}" stroke="${P.ink}" stroke-width=".7"/>
${label(X, t.title, 30, 33, 46, 17)}</g>`];
  });

  // three ruled exercise books, stacked a little askew; a ribbon from the top one
  flat('flat-notebooks', (t, X) => {
    const P = X.PAL, g = X.uid('fn'), books = [[-8, 56, 49, '#4e3a28'], [5, 70, 41, P.slate], [-2, 62, 45, '#b49b6a']];
    let shape = '', body = '';
    books.forEach(([a, cx, cy, col], i) => {
      const x = cx - 38, y = cy - 28, tr = `transform="rotate(${a} ${cx} ${cy})"`;
      shape += `<rect x="${x}" y="${y}" width="76" height="56" rx="1.5" ${tr}/>`;
      if (i === 2) body += `<path d="M84 ${y + 54}q2 8 6 12l2-4 3 3q-3-5-5-11z" fill="#8a5a24" stroke="${P.ink}" stroke-width=".6" ${tr}/>`;
      body += `<g ${tr}><rect x="${x + 1.2}" y="${y + 1.5}" width="76" height="56" rx="1.5" fill="#e2d2ab" stroke="${P.ink}" stroke-width=".6"/>`
        + `<rect x="${x}" y="${y}" width="76" height="56" rx="1.5" fill="${col}" stroke="${P.ink}" stroke-width="1"/>`
        + `<rect x="${x}" y="${y}" width="9" height="56" fill="#1d1a17" stroke="${P.ink}" stroke-width=".7"/>`
        + (i === 2 ? `<rect x="${x}" y="${y}" width="76" height="56" rx="1.5" fill="url(#${g})"/>` : `<path d="M${x + 9} ${y + 55}H${x + 75}V${y + 1}" fill="none" stroke="${P.ink}" stroke-width="1.2" opacity=".35"/>`) + '</g>';
    });
    return [shape, `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3d0" stop-opacity=".35"/><stop offset=".6" stop-color="#fff3d0" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient></defs>${body}
<g transform="rotate(-2 62 45)"><path d="M41 22h48M41 70h48" stroke="${P.navy}" stroke-width=".4" opacity=".5"/>${label(X, t.title, 39, 31, 52, 22, { rules: true, size: 10 })}</g>`];
  });

  // an almanac: a closed leather book with a ruled strip of 31 days pasted along its fore-edge
  flat('flat-days', (t, X) => {
    const P = X.PAL, g = X.uid('fd'), x = 18, y = 9, w = 94, ht = 72, sx = x + w - 15;
    let ticks = ''; for (let i = 0; i < 31; i++) { const ty = y + 3.5 + i * ((ht - 7) / 30), long = i % 7 === 0; ticks += `M${sx + (long ? 2.5 : 5.5)} ${ty.toFixed(2)}h${long ? 8.5 : 5.5}`; }
    const shape = `<rect x="${x}" y="${y}" width="${w}" height="${ht}" rx="2"/>`;
    return [shape, `<defs>${lit(X, g, '#8a6038', '#4a3220')}</defs>
<rect x="${x}" y="${y}" width="${w}" height="${ht}" rx="2" fill="url(#${g})" stroke="${P.ink}" stroke-width="1.2"/>
<path d="M${x + 13} ${y + 1}v${ht - 2}" stroke="#2a1c12" stroke-width="1.2"/><path d="M${x + 14.4} ${y + 1}v${ht - 2}" stroke="#a87b4c" stroke-width=".6"/>
<path d="M${x + 2} ${y + 14}h10M${x + 2} ${y + 30}h10M${x + 2} ${y + 46}h10M${x + 2} ${y + 62}h10" stroke="#2a1c12" stroke-width="1.4"/><path d="M${x + 2} ${y + 15.2}h10M${x + 2} ${y + 31.2}h10M${x + 2} ${y + 47.2}h10M${x + 2} ${y + 63.2}h10" stroke="#a87b4c" stroke-width=".5"/>
<rect x="${x + 18}" y="${y + 4}" width="${w - 37}" height="${ht - 8}" fill="none" stroke="#2e2014" stroke-width=".7"/><rect x="${x + 20.5}" y="${y + 6.5}" width="${w - 42}" height="${ht - 13}" fill="none" stroke="${P.brass}" stroke-width=".5" opacity=".8"/>
<rect x="${sx}" y="${y + 1.5}" width="14" height="${ht - 3}" fill="${P.paper}" stroke="${P.ink}" stroke-width=".7"/>
<path d="${ticks}" stroke="${P.ink}" stroke-width=".55"/><path d="M${sx + 1} ${y + 2.5}v${ht - 5}" stroke="${P.oxblood}" stroke-width=".4" opacity=".7"/>
<path d="M${x + 1} ${y + ht - 1.3}h${w - 2}V${y + 2}" fill="none" stroke="${P.ink}" stroke-width="1.1" opacity=".45"/>
${label(X, t.title, 36, 35, 40, 18)}`];
  });

  // a rolled chart tied with a ribbon and sealed in oxblood wax
  flat('flat-timeline', (t, X) => {
    const P = X.PAL, g = X.uid('ft'), h = X.uid('fth'), y0 = 30, y1 = 60;
    const shape = `<path d="M10 ${y0}H118a4 15 0 0 1 0 30H10a3 15 0 0 1 0-30z"/><path d="M60 ${y1}q2 12 -4 22l4 2q7-10 5-24zM66 ${y1}q4 10 12 18l3-3q-8-7-10-15z"/>`;
    return [shape, `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8c69c"/><stop offset=".28" stop-color="#f6ecd2"/><stop offset=".62" stop-color="${P.parchment}"/><stop offset="1" stop-color="#9c8458"/></linearGradient>${hatchPat(h, P.sepia, 2, 75, .5)}</defs>
<path d="M60 ${y1 - 1}q2 12 -4 22l4 2q7-10 5-24zM66 ${y1 - 1}q4 10 12 18l3-3q-8-7-10-15z" fill="${P.navy}" stroke="${P.ink}" stroke-width=".7"/>
<path d="M10 ${y0}H118V${y1}H10a3 15 0 0 1 0-30z" fill="url(#${g})" stroke="${P.ink}" stroke-width="1.1"/>
<rect x="10" y="${y1 - 9}" width="108" height="9" fill="url(#${h})" opacity=".55"/>
<path d="M14 ${y0 + 3}q40 -1 100 1" stroke="#fffaf0" stroke-width="1" fill="none" opacity=".8"/>
<path d="M24 ${y0}q-3 15 0 30" fill="none" stroke="${P.ink}" stroke-width=".7" opacity=".6"/>
<path d="M30 ${y0 + 1.2}${Array.from({ length: 14 }, (_, i) => `M${30 + i * 6.3} ${y0 + 1}v${i % 5 ? 2 : 4}`).join('')}" stroke="${P.sepia}" stroke-width=".5"/>
<ellipse cx="118" cy="${(y0 + y1) / 2}" rx="4" ry="15" fill="#efe2bf" stroke="${P.ink}" stroke-width="1.1"/>
<path d="M118 ${y0 + 15}m0 -1.4a1.4 2.8 0 1 1 0 5.6a2.4 6 0 1 1 0-11.2a3 9.5 0 1 1 0 19a3.6 13 0 1 1 0-26" fill="none" stroke="${P.sepia}" stroke-width=".6"/>
<path d="M58 ${y0 - 1}h9v32h-9z" fill="${P.navy}" stroke="${P.ink}" stroke-width=".8"/><path d="M59.5 ${y0}v30" stroke="#5c7392" stroke-width=".7"/>
<path d="M62.5 ${y0 + 6}c4-.6 7.6 2 8.2 5.4c1.6 1.4 1.4 4.6-.4 5.8c-.2 4-4.6 6.6-8.4 5.6c-3.8 .4-7.4-2.6-7.2-6.4c-1.6-2.4-.4-6 2.4-6.8c1.2-2.4 3.2-3.8 5.4-3.6z" fill="${P.oxblood}" stroke="${P.ink}" stroke-width=".9"/>
<circle cx="62.8" cy="${y0 + 14.5}" r="4.4" fill="none" stroke="#4a1512" stroke-width=".9"/><path d="M60.2 ${y0 + 13}q1.4-2 3.6-1.6" stroke="#b5544a" stroke-width=".8" fill="none"/>
${label(X, t.title, 14, y0 + 8, 40, 14, { size: 8 })}`];
  });
})();

export {};
