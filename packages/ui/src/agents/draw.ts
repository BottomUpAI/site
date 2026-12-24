// The warm instruments: pure functions from a reading to markup, drawn as objects (a bezel, glass,
// water, a painted staff, a lamp). Same rules as the flat kit: no style attributes, no script in the
// markup, text in HTML wherever it is a figure, nothing animated, and a missing reading is never
// drawn as zero. What is new is material: gradients, grain and depth, all from the palette's
// variables, so every instrument takes its agent's skin and its day or night from CSS alone.
import { esc, fmtTime, fmtDay, ago, unitWord } from "./text";
export { esc, fmtTime, fmtDay, ago };
// Everything here is deliberately loosely typed at the edge: a reading is whatever a feed gave us, and `guard()` is the gate.
/* eslint-disable @typescript-eslint/no-explicit-any */

export const num = (n: number) => (Math.round(n * 100) / 100).toString();
const nice = (v: number): number => { if (v <= 10) return Math.max(1, Math.ceil(v)); const p = 10 ** Math.floor(Math.log10(v)); for (const k of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (k * p >= v) return k * p;  return v; };
const pol = (cx: number, cy: number, r: number, a: number): [number, number] => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
/** an id or class word that may reach markup: lower-case letters, digits and hyphens only */
export const safeId = (s: any): string => { try { return String(s ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '') || 'house'; } catch { return 'house'; } };
let uid = 0;
const nid = (p: any) => `${p}${++uid}`;
export const AGENTS = ['house', 'rook', 'postern', 'akmon'];

// ---- the shared parts ------------------------------------------------------------------------
// One hidden block of gradients, patterns and filters for each agent's scope. Stops take their
// colour from CSS classes, so the same drawing is iron in Rook's scope, oak in Postern's and brass in Akmon's.
export function defs(a: any) {
  a = safeId(a);
  const g = (id: string, stops: any[], attrs = 'x1="0" y1="0" x2="0" y2="1"') => `<linearGradient id="${id}-${a}" ${attrs}>${stops.map(([o, c, op]: any) => `<stop offset="${o}" class="${c}"${op != null ? ` stop-opacity="${op}"` : ''}/>`).join('')}</linearGradient>`;
  const r = (id: string, stops: any[], attrs = 'cx="0.5" cy="0.5" r="0.5"') => `<radialGradient id="${id}-${a}" ${attrs}>${stops.map(([o, c, op]: any) => `<stop offset="${o}" class="${c}"${op != null ? ` stop-opacity="${op}"` : ''}/>`).join('')}</radialGradient>`;
  return `<svg class="defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>
${g('metal', [[0, 's-mhi'], [0.42, 's-mmid'], [0.62, 's-mmid'], [1, 's-mlo']])}
${g('metal2', [[0, 's-mlo'], [0.5, 's-mmid'], [1, 's-mhi']])}
${g('door', [[0, 's-dlo'], [0.5, 's-dmid'], [1, 's-dhi']], 'x1="0" y1="0" x2="1" y2="0"')}
${r('rivet', [[0, 's-mhi'], [1, 's-mlo']], 'cx="0.35" cy="0.3" r="0.75"')}
${g('wall', [[0, 's-whi'], [1, 's-wlo']], 'x1="0" y1="0" x2="0.4" y2="1"')}
${g('sky', [[0, 's-skyt'], [1, 's-skyb']])}
${g('water', [[0, 's-h2ohi'], [0.35, 's-h2omid'], [1, 's-h2olo']])}
${g('waterT', [[0, 's-h2ohi'], [0.4, 's-h2omid'], [1, 's-h2olo']], 'gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100"')}
${r('lit', [[0, 's-lit'], [0.7, 's-lit'], [1, 's-litedge']], 'cx="0.5" cy="0.6" r="0.7"')}
${r('halo', [[0, 's-halo', 1], [1, 's-halo', 0]])}
${r('shade', [[0.55, 's-black', 0], [1, 's-black', 0.55]])}
${g('gloss', [[0, 's-white', 1], [1, 's-white', 0]], 'x1="0.2" y1="0" x2="0.8" y2="1"')}
${g('track', [[0, 's-black', 0.45], [0.3, 's-black', 0.12], [1, 's-white', 0.18]])}
${g('enamel', [[0, 's-white', 0.55], [0.5, 's-white', 0], [1, 's-black', 0.3]])}
${g('ink', [[0, 's-inkhi'], [1, 's-inklo']])}
<pattern id="stone-${a}" width="200" height="100" patternUnits="userSpaceOnUse"><rect width="200" height="100" class="st-mortar"/><rect x="3" y="3" width="88" height="44" rx="7" class="st-a"/><rect x="97" y="3" width="100" height="44" rx="7" class="st-b"/><rect x="53" y="53" width="88" height="44" rx="7" class="st-b"/><rect x="-47" y="53" width="94" height="44" rx="7" class="st-a"/><rect x="147" y="53" width="94" height="44" rx="7" class="st-a"/></pattern>
<pattern id="grid-${a}" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M50 0H0V50" class="gridline"/></pattern>
<pattern id="hatchT-${a}" width="1.2" height="100" patternUnits="userSpaceOnUse"><line class="hatch-line ne" x1="0" y1="0" x2="0" y2="100" stroke-width="1.4"/></pattern>
<pattern id="hatch-${a}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line class="hatch-line" x1="0" y1="0" x2="0" y2="6" stroke-width="1.6"/></pattern>
<filter id="grain-${a}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n"/><feColorMatrix type="matrix" values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0.9 0.9 0.9 0 -0.9"/></filter>
<filter id="blur-${a}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>
<filter id="blur2-${a}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>
</defs></svg>`;
}

/** A stone slab with its crenellations if asked, grain, a lit top edge and a dark foot. Returns the shape path and the layers. */
function slab(a: string, w: number, h: number, { crenel = false }: { crenel?: boolean } = {}) {
  const top = crenel ? 40 : 0;
  let d;
  if (crenel) {
    const m = 72, gap = 48, n = 5, x0 = (w - (n * m + (n - 1) * gap)) / 2;
    d = `M0 ${top + 24}Q0 ${top} 24 ${top}`;
    d = `M0 ${top + 30}V${top}`;
    d += `H${num(x0 - 0)}`;
    for (let i = 0; i < n; i++) { const xs = x0 + i * (m + gap); d += `V0H${num(xs + m)}V${top}`; if (i < n - 1) d += `H${num(xs + m + gap)}`; }
    d += `H${w}V${h - 26}Q${w} ${h} ${w - 26} ${h}H26Q0 ${h} 0 ${h - 26}Z`;
  } else d = `M0 26Q0 0 26 0H${w - 26}Q${w} 0 ${w} 26V${h - 26}Q${w} ${h} ${w - 26} ${h}H26Q0 ${h} 0 ${h - 26}Z`;
  const id = nid('sl');
  return {
    d, id,
    layers: `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})"><rect width="${w}" height="${h}" fill="url(#stone-${a})"/><rect width="${w}" height="${h}" fill="url(#wall-${a})" opacity=".55"/><rect width="${w}" height="${h}" fill="url(#shade-${a})"/><rect class="grain" width="${w}" height="${h}" filter="url(#grain-${a})"/></g><path d="${d}" class="slab-edge" fill="none" stroke-width="3"/>`,
  };
}
const rivet = (a: string, x: number, y: number, r = 6) => `<circle cx="${num(x)}" cy="${num(y)}" r="${r}" fill="url(#rivet-${a})" class="rivet"/>`;

/** Painted staff: alternating dark and pale blocks, one block per unit (at most 12), x..x+w, from y0 (zero) up to y1. */
function staff(units: any, x: any, w: any, yZero: any, yTop: any, missing: any) {
  const n = Math.min(units, 12), h = (yZero - yTop) / n; let out = '';
  for (let i = 0; i < n; i++) {
    const y = yZero - (i + 1) * h;
    out += missing ? `<rect x="${x + 0.5}" y="${num(y + 0.5)}" width="${w - 1}" height="${num(h - 1)}" class="staff-miss"/>` : `<rect x="${x}" y="${num(y)}" width="${w}" height="${num(h)}" class="${i % 2 === 0 ? 'paint-a' : 'paint-b'}"/>`;
  }
  return out + (missing ? '' : `<rect x="${x}" y="${num(yTop)}" width="${w}" height="${num(yZero - yTop)}" class="staff-edge" fill="none" stroke-width="1.5"/>`);
}
const staffLabels = (units: any, x: any, w: any, yZero: any, yTop: any) => { if (units > 12) return ''; const n = Math.min(units, 12), h = (yZero - yTop) / n; let out = ''; for (let i = 0; i < n; i++) out += `<text x="${x + w / 2}" y="${num(yZero - (i + 0.5) * h + 6.5)}" text-anchor="middle" class="nlabel ${i % 2 === 0 ? 'on-a' : 'on-b'}">${i + 1}</text>`; return out; };
const plate = (x: any, y: any, w: any, h: any, text: any) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" class="plate"/><text x="${num(x + w / 2)}" y="${num(y + h / 2 + 8)}" text-anchor="middle" class="platetext">${text}</text>`;

// ---- frame ----------------------------------------------------------------------------------

const okAt = (s: any) => typeof s === 'string' && Number.isFinite(Date.parse(s));
export function readingLine(r: any, now: number = Date.now()) {
  r = r && typeof r === 'object' ? r : {};
  if (r.state === 'missing' || !okAt(r.at)) return okAt(r.at) ? `last ${fmtTime(r.at)} ET · ${ago(r.at, now)}` : 'no reading yet';
  const when = `${fmtTime(r.at)} ET`;
  return r.state === 'stale' ? `${when} · ${ago(r.at, now)} · ${esc(r.source)}` : `${when} · ${esc(r.source)}`;
}
export function details({ voiceLabel, why, rows, headers }: any) {
  const th = headers ? `<tr>${headers.map((h: any) => `<th scope="col">${esc(h)}</th>`).join('')}</tr>` : '';
  const tr = rows.map((r: any) => `<tr>${r.map((c: any, i: any) => (i === 0 ? `<th scope="row">${esc(c)}</th>` : `<td>${esc(c)}</td>`)).join('')}</tr>`).join('');
  return `<details class="ask"><summary>Why and data</summary>
    ${why ? `<div class="turn small"><span class="label">◆ ${esc(voiceLabel)}</span><p class="said">${esc(why)}</p></div>` : ''}
    <table>${th}${tr}</table></details>`;
}
/** One instrument: a plate with a label and flag, the drawn object, its reading line (also the one control), and for a hero the plain sentence. */
export function frame({ name, state, body, reading, details: det, hero = false, col = false, kind, tag = '', sentence = '', byline = '', aside = '' }: any) {
  const flag = state === 'stale' ? '<span class="flag stale">stale</span>' : state === 'missing' ? '<span class="flag missing">not reported</span>' : '';
  const head = `<header><span class="name">${esc(name)}</span>${tag ? `<span class="flag tag">${esc(tag)}</span>` : byline ? `${flag}<span class="by">◆ ${esc(byline)}</span>` : flag}</header>`;
  const foot = det ? det.replace('<summary>Why and data</summary>', `<summary><span class="reading">${reading}</span><span class="vh"> · why and data</span></summary>`) : `<p class="reading">${reading}</p>`;
  if (hero) return `<figure class="inst hero${body.wide ? ' wide' : ''}" data-kind="${esc(kind)}" data-state="${esc(state)}">
  <div class="stage-object">${body.object}</div>
  <div class="stage-read">${head}<div class="read-body">${body.read}</div>${sentence ? `<p class="sentence">${esc(sentence)}</p>` : ''}${foot}${aside}</div>
</figure>`;
  return `<figure class="inst${col ? ' col' : ''}" data-kind="${esc(kind)}" data-state="${esc(state)}">
  ${head}
  <div class="body">${body}</div>
  ${sentence ? `<p class="sentence">${esc(sentence)}</p>` : ''}
  ${foot}
</figure>`;
}

// ---- dial -----------------------------------------------------------------------------------
// Two heroes share the part. The ring dial (Rook, and every small dial): one lit window for each unit around an iron
// bezel, a glass with water standing at the fraction, a painted staff and its sill. The fan dial (Postern's): a
// fanlight over a door ajar, with a needle that rests where the count stands.

function ringDial(r: any, o: any) {
  const A = o.agent, missing = r.state === 'missing', hero = o.hero, of = r.of, n = Math.min(of, 24);
  const f = missing ? 0 : Math.min(1, r.value / of), lit = missing ? 0 : (r.value > 0 ? Math.max(1, Math.round(f * n)) : 0);
  const cx = 300, cy = 340, big = hero || o.big;
  const S = hero ? slab(A, 600, 640, { crenel: A === 'rook' }) : { layers: '' };
  const yFloor = 500, yTop = 180, yw = yFloor - f * (yFloor - yTop);
  let wins = '', rivets = '';
  const rw = n > 14 ? 8 : n > 10 ? 12 : 17, rh = n > 14 ? 40 : 56, wy = 340 - 230;
  for (let i = 0; i < n; i++) {
    const deg = (i / n) * 360 + 180 / n;
    const on = i < lit;
    const y0 = wy - rh / 2, y1 = wy + rh / 2;
    const path = `M${300 - rw} ${y1}V${y0 + rw}A${rw} ${rw} 0 0 1 ${300 + rw} ${y0 + rw}V${y1}Z`;
    wins += `<g transform="rotate(${num(deg)} ${cx} ${cy})">${on ? `<circle cx="300" cy="${wy}" r="${rh * 0.95}" fill="url(#halo-${A})" class="halo"/>` : ''}<path d="${path}" class="${on ? 'win-lit' : 'win-off'}"${on ? ` fill="url(#lit-${A})"` : ''} stroke-width="3.5"/></g>`;
    const rd = deg - 180 / n; rivets += rivet(A, ...(pol(cx, cy, 267, ((rd - 90) * Math.PI) / 180) as [number, number]), 4.5);
  }
  const surf = `M110 ${num(yw)}Q205 ${num(yw - 7)} 300 ${num(yw)}T490 ${num(yw)}`;
  const water = missing ? '' : `<path d="${surf}V560H110Z" fill="url(#water-${A})" class="water"/>
    <g class="caustics"><path d="M150 ${num(yw)}L210 ${num(yw)}L170 560H100Z"/><path d="M290 ${num(yw)}L330 ${num(yw)}L360 560H310Z"/><path d="M400 ${num(yw)}L430 ${num(yw)}L490 560H440Z"/></g>
    <path d="${surf}" class="surface" fill="none" stroke-width="4"/><path d="${surf}" transform="translate(0 -3)" class="meniscus" fill="none" stroke-width="2"/>`;
  const clip = nid('gl');
  const svg = `<svg class="marks dialsvg" viewBox="${hero ? '0 0 600 640' : '20 60 560 560'}" role="img" aria-label="${esc(o.aria)}">
  ${S.layers}
  <g class="dialshadow"><circle cx="${cx}" cy="${cy + 12}" r="272" class="cast" filter="url(#blur-${A})"/></g>
  <circle cx="${cx}" cy="${cy}" r="274" fill="url(#metal-${A})"/><circle cx="${cx}" cy="${cy}" r="274" class="bezel-edge" fill="none" stroke-width="2.5"/>
  ${rivets}
  <circle cx="${cx}" cy="${cy}" r="262" class="ring"/><circle cx="${cx}" cy="${cy}" r="262" fill="url(#track-${A})"/>
  ${wins}
  <circle cx="${cx}" cy="${cy}" r="198" fill="url(#metal2-${A})"/>
  <circle cx="${cx}" cy="${cy}" r="190" class="${missing ? 'glass-miss' : 'glass-rim'}" fill="url(#sky-${A})" stroke-width="${missing ? 3 : 0}"/>
  <clipPath id="${clip}"><circle cx="${cx}" cy="${cy}" r="188"/></clipPath>
  <g clip-path="url(#${clip})">
    ${missing ? '' : `<rect x="100" y="140" width="400" height="${num(yw - 140)}" fill="url(#sky-${A})"/>`}
    ${water}
    <rect x="100" y="${yFloor}" width="400" height="60" fill="url(#metal-${A})"/><rect x="100" y="${yFloor}" width="400" height="3" class="sill-hi"/>
    ${staff(of, 222, 20, yFloor, yTop, missing)}
    <circle cx="${cx}" cy="${cy}" r="188" fill="url(#shade-${A})"/>
  </g>
  <path d="M142 288A168 168 0 0 1 270 172" class="gloss" fill="none" stroke-width="16" stroke-linecap="round"/><ellipse cx="190" cy="236" rx="38" ry="14" transform="rotate(-42 190 236)" fill="url(#gloss-${A})" class="glossfill"/>
  <circle cx="${cx}" cy="${cy}" r="190" class="glass-line" fill="none" stroke-width="2"/>
  ${missing || !big ? '' : staffLabels(of, 222, 20, yFloor, yTop)}${missing ? '' : `<path d="M204 ${num(yw - 10)}L218 ${num(yw)}L204 ${num(yw + 10)}Z" class="pointer"/>`}
  ${hero && A === 'rook' ? rook() : ''}
</svg>`;
  const fig = missing ? `<div class="figure none" aria-hidden="true">—</div>` : `<div class="figure" aria-hidden="true">${r.value}<span class="of">of ${of}</span></div>`;
  return { svg, fig };
}
// a raven on the middle merlon, Rook's own and nobody else's
const rook = () => `<g class="raven-g" transform="translate(262 -9) scale(1.15)"><path class="raven" d="M2 48C9 38 22 36 36 40C42 30 52 28 60 32L74 30L62 38C60 46 50 52 40 52L44 60H38L34 54C24 56 12 54 2 48Z"/><circle cx="62" cy="33" r="1.6" class="raven-eye"/></g>`;

function fanDial(r: any, o: any) {
  const missing = r.state === 'missing', of = r.of ?? o.scale ?? 10;
  const f = missing ? 0 : Math.min(1, Math.max(0, r.value / of));
  const hero = o.hero, A = o.agent;
  const S = hero ? slab(A, 600, 640) : { layers: '' };
  const cx = 300, cy = 318, R = 196;
  // voussoirs: a ring of stones around the fanlight, drawn as a dashed arc
  const arc = (rr: any) => `M${cx - rr} ${cy}A${rr} ${rr} 0 0 1 ${cx + rr} ${cy}`;
  let ticks = '';
  for (let i = 0; i <= of; i++) {
    const th = Math.PI - (i / of) * Math.PI, major = i === 0 || i === of || i % 5 === 0;
    const p1: [number, number] = [cx + Math.cos(th) * (R - 8), cy - Math.sin(th) * (R - 8)], p2: [number, number] = [cx + Math.cos(th) * (R - (major ? 34 : 22)), cy - Math.sin(th) * (R - (major ? 34 : 22))];
    ticks += `<line x1="${num(p1[0])}" y1="${num(p1[1])}" x2="${num(p2[0])}" y2="${num(p2[1])}" class="tick${major ? ' major' : ''}" stroke-width="${major ? 4 : 2.5}" stroke-linecap="round"/>`;
  }
  const th = Math.PI - f * Math.PI, L = 158, w = hero ? 12 : 15;
  const tip: [number, number] = [cx + Math.cos(th) * L, cy - Math.sin(th) * L], tail: [number, number] = [cx - Math.cos(th) * 34, cy + Math.sin(th) * 34];
  const nx = Math.sin(th), ny = Math.cos(th); // perpendicular
  const needle = missing ? '' : `<g class="needle-g"><polygon points="${num(tip[0])},${num(tip[1])} ${num(cx + nx * w)},${num(cy + ny * w)} ${num(tail[0])},${num(tail[1])} ${num(cx - nx * w)},${num(cy - ny * w)}" class="needle"/></g>`;
  const clip = nid('fl'), clipD = nid('dr');
  const door = `<clipPath id="${clipD}"><rect x="${cx - 120}" y="${cy + 14}" width="240" height="${606 - cy - 14}"/></clipPath>
    <g clip-path="url(#${clipD})"><rect x="${cx - 120}" y="${cy + 14}" width="240" height="260" fill="url(#lit-${A})" class="doorway"/><ellipse cx="${cx - 20}" cy="${cy + 270}" rx="150" ry="40" class="spill"/><circle cx="${cx - 10}" cy="${cy + 150}" r="150" fill="url(#halo-${A})" class="halo"/>
    <path d="M${cx + 20} ${cy + 14}L${cx + 118} ${cy + 36}V${600 - 2}L${cx + 20} ${600}Z" fill="url(#door-${A})" class="leaf"/>
    <path d="M${cx + 20} ${cy + 14}L${cx + 118} ${cy + 36}V${600 - 2}L${cx + 20} ${600}Z" fill="none" class="leaf-edge" stroke-width="3"/>
    ${[60, 120, 180, 240].map((dy: any) => `<path d="M${cx + 20} ${cy + 14 + dy}L${cx + 118} ${cy + 36 + dy * 1.07}" class="plank" stroke-width="2"/>`).join('')}
    <circle cx="${cx + 38}" cy="${cy + 150}" r="5" class="knob"/></g>
    <path d="M${cx - 120} ${cy + 14}V600M${cx + 120} ${cy + 14}V600" class="jamb" stroke-width="10"/>`;
  const stars = [[196, 236, 2.4], [250, 170, 1.8], [352, 176, 2.2], [418, 236, 1.9], [322, 222, 1.5], [226, 276, 1.5], [388, 282, 1.5], [300, 150, 1.5]].map(([x, y, rr]: any) => `<circle cx="${x}" cy="${y}" r="${rr}" class="star"/>`).join('');
  const key = `<g transform="translate(496 372)"><line x1="0" y1="-28" x2="0" y2="-12" class="hook" stroke-width="5" stroke-linecap="round"/><circle cx="0" cy="0" r="14" class="key" fill="none" stroke-width="6"/><path d="M0 14V84M0 62H16M0 78H12" class="key" fill="none" stroke-width="6" stroke-linecap="round"/></g>`;
  const svg = `<svg class="marks dialsvg" viewBox="${hero ? '0 0 600 640' : '70 96 460 270'}" role="img" aria-label="${esc(o.aria)}">
  ${S.layers}
  ${hero ? `<circle cx="${cx}" cy="${cy + 10}" r="${R + 60}" class="cast" filter="url(#blur-${A})"/>
  <path d="${arc(R + 40)}" class="vouss" fill="none" stroke-width="50" stroke-dasharray="48 5"/>` : ''}
  <clipPath id="${clip}"><path d="M${cx - R} ${cy}A${R} ${R} 0 0 1 ${cx + R} ${cy}Z"/></clipPath>
  <path d="M${cx - R - 12} ${cy + 14}V${cy}A${R + 12} ${R + 12} 0 0 1 ${cx + R + 12} ${cy}V${cy + 14}Z" fill="url(#metal-${A})"/>
  <path d="M${cx - R} ${cy}A${R} ${R} 0 0 1 ${cx + R} ${cy}Z" fill="url(#sky-${A})" class="${missing ? 'glass-missing' : ''}"/>
  <g clip-path="url(#${clip})">${stars}<path d="M${cx - R} ${cy}A${R} ${R} 0 0 1 ${cx + R} ${cy}Z" fill="url(#shade-${A})"/>
    ${hero ? `<line x1="${cx}" y1="${cy - R}" x2="${cx}" y2="${cy}" class="astragal" stroke-width="5"/>` : ''}
    ${ticks}
    ${missing || !hero ? '' : [0, of].map((i: any) => { const t2 = Math.PI - (i / of) * Math.PI, rr = R - 44, tx = cx + Math.cos(t2) * rr, ty = cy - 12, pw = String(i).length * 15 + 22; return `<rect x="${num(tx - pw / 2)}" y="${num(ty - 25)}" width="${pw}" height="36" rx="8" class="plate"/><text x="${num(tx)}" y="${num(ty)}" class="svgtext onplate" text-anchor="middle">${i}</text>`; }).join('')}
    <path d="M${cx - 130} ${cy - 40}A150 150 0 0 1 ${cx - 40} ${cy - 130}" class="gloss" fill="none" stroke-width="10" stroke-linecap="round"/>
  </g>
  <path d="M${cx - R} ${cy}A${R} ${R} 0 0 1 ${cx + R} ${cy}" class="${missing ? 'glass-miss' : 'glass-line'}" fill="none" stroke-width="${missing ? 3 : 2}"/>
  ${needle}
  <circle cx="${cx}" cy="${cy}" r="${missing ? 16 : 18}" fill="url(#rivet-${A})" class="pivot"/><circle cx="${cx}" cy="${cy}" r="6" class="pivot-dot"/>
  ${hero ? door + key : ''}
</svg>`;
  const fig = missing ? `<div class="figure none" aria-hidden="true">—</div>` : `<div class="figure" aria-hidden="true">${r.value}<span class="of">of ${of}</span></div>`;
  return { svg, fig };
}


// Akmon's dial: a brass pressure gauge, a cream face with a blue band for how much is used, and a needle.
function gaugeDial(r: any, o: any) {
  const A = o.agent, missing = r.state === 'missing', of = r.of ?? o.scale ?? 10, hero = o.hero;
  const f = missing ? 0 : Math.min(1, Math.max(0, r.value / of));
  const cx = 300, cy = hero ? 300 : 310, R = 214, a0 = (135 * Math.PI) / 180, sweep = (270 * Math.PI) / 180;
  const at = (fr: any, rr: any) => pol(cx, cy, rr, a0 + fr * sweep);
  const arcPath = (fr0: any, fr1: any, rr: any) => { const [x0, y0] = at(fr0, rr), [x1, y1] = at(fr1, rr); return `M${num(x0)} ${num(y0)}A${rr} ${rr} 0 ${(fr1 - fr0) * 270 > 180 ? 1 : 0} 1 ${num(x1)} ${num(y1)}`; };
  let ticks = '';
  const n = of <= 12 ? of : 10;
  for (let i = 0; i <= n; i++) { const [x1, y1] = at(i / n, R - 44), [x2, y2] = at(i / n, R - (i % (n > 6 ? 5 : 1) === 0 ? 82 : 68)); ticks += `<line x1="${num(x1)}" y1="${num(y1)}" x2="${num(x2)}" y2="${num(y2)}" class="tick" stroke-width="${i % 5 === 0 || i === n ? 5 : 3}" stroke-linecap="round"/>`; }
  const tip = at(f, R - 52), tail = at(f + 2 / 3, 40), perp = a0 + f * sweep + Math.PI / 2;
  const needle = missing ? '' : `<polygon points="${num(tip[0])},${num(tip[1])} ${num(cx + Math.cos(perp) * 10)},${num(cy + Math.sin(perp) * 10)} ${num(tail[0])},${num(tail[1])} ${num(cx - Math.cos(perp) * 10)},${num(cy - Math.sin(perp) * 10)}" class="needle"/>`;
  const band = missing ? '' : `<path d="${arcPath(0, Math.max(f, 0.004), R - 40)}" class="usedband" fill="none" stroke-width="12" stroke-linecap="butt"/>`;
  const nums = missing || !hero ? '' : [...Array(n + 1).keys()].filter((i: any) => n <= 6 || i % 5 === 0 || i === n).map((i: any) => { const [px, py] = at(i / n, R - 4); return `<text x="${num(px)}" y="${num(py + 8)}" class="svgtext gauge-num" text-anchor="middle">${i * (of / n)}</text>`; }).join('');
  const panel = hero ? (() => { const id = nid('pn'); return `<clipPath id="${id}"><rect width="600" height="680" rx="26"/></clipPath><g clip-path="url(#${id})"><rect width="600" height="680" fill="url(#wall-${A})"/><rect width="600" height="680" fill="url(#grid-${A})" opacity=".9"/><rect width="600" height="680" fill="url(#shade-${A})"/><rect class="grain" width="600" height="680" filter="url(#grain-${A})"/></g><rect width="600" height="680" rx="26" class="slab-edge" fill="none" stroke-width="3"/>${[[18, 18, 1, 1], [582, 18, -1, 1], [18, 662, 1, -1], [582, 662, -1, -1]].map(([x, y, dx, dy]: any) => `<path d="M${x} ${y + dy * 54}V${y}H${x + dx * 54}" fill="none" class="bracket" stroke-width="9" stroke-linecap="round"/>${rivet(A, x + dx * 9, y + dy * 9, 5)}`).join('')}${plate(190, 588, 220, 50, 'BUILDS USED')}`; })() : '';
  const svg = `<svg class="marks dialsvg" viewBox="${hero ? '0 0 600 680' : '36 46 528 528'}" role="img" aria-label="${esc(o.aria)}">
  ${panel}<circle cx="${cx}" cy="${cy + 10}" r="262" class="cast" filter="url(#blur-${A})"/>
  <circle cx="${cx}" cy="${cy}" r="260" fill="url(#metal-${A})"/><circle cx="${cx}" cy="${cy}" r="260" class="bezel-edge" fill="none" stroke-width="3"/>
  <circle cx="${cx}" cy="${cy}" r="236" fill="url(#metal2-${A})"/>
  <circle cx="${cx}" cy="${cy}" r="226" fill="url(#sky-${A})" class="${missing ? 'glass-miss' : 'gaugeface'}"/>
  ${band}${ticks}
  ${missing ? '' : needle}
  ${nums}
  <circle cx="${cx}" cy="${cy}" r="20" fill="url(#rivet-${A})" class="pivot"/><circle cx="${cx}" cy="${cy}" r="7" class="pivot-dot"/>
  <ellipse cx="372" cy="128" rx="60" ry="18" transform="rotate(34 372 128)" fill="url(#gloss-${A})" class="glossfill"/>
  ${rivet(A, 112, 112, 9)}${rivet(A, 488, 112, 9)}${rivet(A, 112, 508, 9)}${rivet(A, 488, 508, 9)}
</svg>`;
  const fig = missing ? `<div class="figure none" aria-hidden="true">—</div>` : `<div class="figure" aria-hidden="true">${r.value}<span class="of">of ${of}</span></div>`;
  return { svg, fig };
}

const DIAL_OF: Record<string, string> = { rook: 'ring', house: 'ring', postern: 'fan', akmon: 'gauge' };
function dialImpl(r: any, o: any) {
  const hero = o.hero;
  if (r.of == null && o.scale) r.of = o.scale;
  const v = o.variant || DIAL_OF[o.agent] || 'ring';
  const d = v === 'fan' ? fanDial(r, o) : v === 'gauge' ? gaugeDial(r, o) : ringDial(r, { ...o, big: hero });
  if (hero) return { body: { object: d.svg, read: `${d.fig}<div class="word">${esc(o.word)}</div>` }, col: false };
  return { body: `${d.svg.replace('class="marks dialsvg"', 'class="marks dialsvg small"')}<div class="read">${d.fig}<div class="word">${esc(o.word)}</div></div>`, col: false };
}

// ---- level: a sight glass with a painted staff -----------------------------------------------

function levelImpl(r: any, o: any) {
  const A = o.agent, H = o.hero ? 260 : 190, missing = r.state === 'missing', W = 112;
  const scale = r.scale ?? nice(Math.max(r.hi ?? 0, r.value ?? 0, 1) * 1.1);
  const units = scale <= 12 ? scale : 10;
  const top = 14, bot = H - 14, yOf = (v: any) => bot - (v / scale) * (bot - top);
  const tx = 52, tw = 40;
  const clip = nid('lv');
  let water = '';
  if (!missing) {
    const y = Math.min(bot - 3, yOf(r.value));
    water = `<rect x="${tx}" y="${num(y)}" width="${tw}" height="${num(bot - y + 8)}" fill="url(#water-${A})" class="water"/><ellipse cx="${tx + tw / 2}" cy="${num(y)}" rx="${tw / 2}" ry="4.5" class="meniscus-fill"/><path d="M${tx} ${num(y)}Q${tx + tw / 2} ${num(y + 7)} ${tx + tw} ${num(y)}" class="surface" fill="none" stroke-width="2.5"/><rect x="${tx + 5}" y="${num(y + 6)}" width="5" height="${num(Math.max(0, bot - y - 14))}" rx="2.5" class="streak"/>`;
    if (r.hi != null && r.hi > r.value) water += `<line x1="${tx - 6}" x2="${tx + tw + 6}" y1="${num(yOf(r.hi))}" y2="${num(yOf(r.hi))}" class="hiline" stroke-width="2" stroke-dasharray="5 4"/>`;
  }
  const tube = `<rect x="${tx}" y="${top - 4}" width="${tw}" height="${bot - top + 12}" rx="${tw / 2}" fill="url(#sky-${A})" class="${missing ? 'glass-miss' : 'tube'}" stroke-width="${missing ? 2.5 : 0}"/>
    <clipPath id="${clip}"><rect x="${tx}" y="${top - 4}" width="${tw}" height="${bot - top + 12}" rx="${tw / 2}"/></clipPath><g clip-path="url(#${clip})">${water}<rect x="${tx}" y="${top - 4}" width="${tw}" height="${bot - top + 12}" fill="url(#shade-${A})" class="soft-shade"/></g>
    <rect x="${tx + tw - 12}" y="${top + 6}" width="5" height="${bot - top - 8}" rx="2.5" class="glint"/>`;
  const caps = `<rect x="${tx - 8}" y="${top - 12}" width="${tw + 16}" height="14" rx="5" fill="url(#metal-${A})"/><rect x="${tx - 8}" y="${bot + 4}" width="${tw + 16}" height="14" rx="5" fill="url(#metal-${A})"/>`;
  const nums = missing ? '' : [0, scale].map((v: any) => `<text x="${tx + tw + 22}" y="${v === 0 ? bot + 3 : top + 8}" class="svgtext paper">${num(v)}</text>`).join('');
  const pointer = missing ? '' : `<path d="M${tx - 11} ${num(Math.min(bot - 3, yOf(r.value)) - 7)}L${tx - 1} ${num(Math.min(bot - 3, yOf(r.value)))}L${tx - 11} ${num(Math.min(bot - 3, yOf(r.value)) + 7)}Z" class="pointer"/>`;
  const svg = `<svg class="marks levelsvg" viewBox="0 0 ${W + 40} ${H + 8}" width="${(W + 40) * (o.hero ? 1.1 : 0.9)}" role="img" aria-label="${esc(o.aria)}">${tube}${caps}<g>${staff(units, tx - 28, 14, bot, top, missing)}</g>${pointer}${nums}</svg>`;
  const range = r.hi != null && !missing ? `<div class="reading">highest ${num(r.hi)}, lowest ${num(r.lo)} in ${esc(o.windowText || '31 days')}</div>` : '';
  const fig = missing ? `<div class="figure none" aria-hidden="true">—</div>` : `<div class="figure" aria-hidden="true">${num(r.value)}<span class="unit">${esc(o.unit)}</span></div>`;
  const read = `<div class="read">${fig}<div class="word">${esc(o.word || '')}</div>${range}</div>`;
  if (o.hero) return { body: { object: svg, read }, col: false };
  return { body: `${svg}${read}`, col: false };
}

// ---- tide: water in a glass trough, 31 days ---------------------------------------------------

const weekTicks = (n: any) => { let out = ''; for (let i = n - 1; i >= 0; i -= 7) { const x = ((i + 0.5) / n) * 100; out += `<line class="tickline" stroke-width="1.5" x1="${num(x)}%" x2="${num(x)}%" y1="0" y2="${i === n - 1 ? 9 : 5}"/>`; } return `<svg class="axis" width="100%" height="9" aria-hidden="true"><line class="rule" x1="0" x2="100%" y1="0.5" y2="0.5" stroke-width="1"/>${out}</svg>`; };
const extremes = (days: any) => {
  const ok = days.filter((d: any) => d.v != null); if (!ok.length) return 'no days reported';
  const hi = ok.reduce((a: any, b: any) => (b.v > a.v ? b : a)), lo = ok.reduce((a: any, b: any) => (b.v < a.v ? b : a));
  const miss = days.length - ok.length, part = days.filter((d: any) => d.partial).length;
  return `high ${hi.v} on ${fmtDay(hi.date + 'T17:00:00Z')} · low ${lo.v} on ${fmtDay(lo.date + 'T17:00:00Z')}${miss ? ` · hatched: ${miss} not reported` : ''}${part ? ' · hollow: partial day' : ''}`;
};
const tankStaff = (units: any) => { let out = ''; const n = Math.min(units, 12); for (let i = 0; i < n; i++) { const y = (1 - (i + 1) / n) * 100; out += `<rect x="0" y="${num(y)}%" width="100%" height="${num(100 / n)}%" class="${i % 2 === 0 ? 'paint-a' : 'paint-b'}"/>`; } return `<svg class="stafcol" width="12" height="100%" aria-hidden="true">${out}</svg>`; };

const NOT_REPORTED = '<p class="reading none">not reported</p>';
const ROSE = `<svg class="rose" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="34" class="rose-l" fill="none" stroke-width="1.5"/><circle cx="40" cy="40" r="26" class="rose-l" fill="none" stroke-width="1"/><path d="M40 4L46 34L76 40L46 46L40 76L34 46L4 40L34 34Z" class="rose-f"/><path d="M40 14L43 37L66 40L43 43L40 66L37 43L14 40L37 37Z" class="rose-g"/></svg>`;
function tideImpl(r: any, o: any) {
  const A = o.agent;
  if (r.state === 'missing') return { body: `<div class="tidewrap"><div class="plot"><div class="yaxis" aria-hidden="true"><span>—</span><span>—</span></div><div class="tank"><div class="glass">${tankStaff(4)}<svg class="marks tidesvg" width="100%" role="img" aria-label="${esc(o.aria)}" viewBox="0 0 100 100" preserveAspectRatio="none"><rect width="100" height="100" fill="url(#sky-${A})"/><rect x="0.5" y="0.5" width="99" height="99" class="glass-miss ne" fill="none" stroke-width="2"/></svg></div></div></div></div>`, col: true, lead: `<div class="figure none" aria-hidden="true">—</div>`, readout: NOT_REPORTED };
  const days = r.days.slice(-o.window), n = days.length;
  const vals = days.map((d: any) => d.v).filter((v: any) => v != null);
  const max: number = nice(Math.max(...vals, 1) * 1.05);
  const x = (i: any) => ((i + 0.5) / n) * 100, y = (v: any) => 96 - (v / max) * 90;
  let area = "", line = "", hi = "", miss = "", dots = "", clipPts = "", run: [number, number][] = [];
  const flush = () => {
    if (!run.length) return;
    const pts = run.map(([i, v]: any) => `${num(x(i))},${num(y(v))}`);
    const poly = `${num(x(run[0]![0]))},97 ${pts.join(' ')} ${num(x(run.at(-1)![0]))},97`;
    area += `<polygon fill="url(#waterT-${A})" class="water" points="${poly}"/>`; clipPts += `<polygon points="${poly}"/>`;
    line += `<polyline class="surface ne" fill="none" stroke-width="2.25" stroke-linejoin="round" points="${pts.join(' ')}"/>`;
    hi += `<polyline class="meniscus ne" fill="none" stroke-width="1" stroke-linejoin="round" points="${run.map(([i, v]: any) => `${num(x(i))},${num(y(v) - 1.2)}`).join(' ')}"/>`;
    run = [];
  };
  days.forEach((d: any, i: any) => {
    if (d.v == null) { flush(); miss += `<rect class="hatched ne" fill="url(#hatchT-${A})" x="${num(x(i) - 40 / n)}" y="84" width="${num(80 / n)}" height="13"/>`; return; }
    run.push([i, d.v]);
    if (d.partial) dots += `<path class="dot-ring ne" stroke-width="10" d="M${num(x(i))} ${num(y(d.v))}h0" stroke-linecap="round"/><path class="ne dot-hole" stroke-width="5" d="M${num(x(i))} ${num(y(d.v))}h0" stroke-linecap="round"/>`;
  });
  flush();
  const last = n - 1, lastD = days[last];
  const nowDot = lastD && lastD.v != null ? `<path class="dot-ring ne" stroke-width="15" d="M${num(x(last))} ${num(y(lastD.v))}h0" stroke-linecap="round"/><path class="ne dot-now" stroke-width="10" d="M${num(x(last))} ${num(y(lastD.v))}h0" stroke-linecap="round"/>` : '';
  const nowLine = `<line class="nowline ne" stroke-width="4" x1="${num(x(last))}" x2="${num(x(last))}" y1="4" y2="97"/><line class="nowlight ne" stroke-width="1.75" x1="${num(x(last))}" x2="${num(x(last))}" y1="4" y2="97"/>`;
  const cursor = `<line class="cursor nowline ne" stroke-width="1.5" stroke-dasharray="3 3" x1="0" x2="0" y1="4" y2="97" visibility="hidden"/>`;
  const grid = [25, 50, 75].map((g: any) => `<line class="gridline ne" stroke-width="1" x1="0" x2="100" y1="${g}" y2="${g}"/>`).join('');
  const svg = `<svg class="marks tidesvg" width="100%" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="${esc(o.aria)}"><rect width="100" height="100" fill="url(#sky-${A})"/>${grid}${area}${miss}${hi}${line}<line class="floor ne" stroke-width="2" x1="0" x2="100" y1="97.5" y2="97.5"/>${dots}${nowLine}${cursor}${nowDot}</svg>`;
  const tickIdx = [0, Math.round((n - 1) / 3), Math.round(((n - 1) * 2) / 3), n - 1];
  const ticks = `<div class="ticks" aria-hidden="true">${tickIdx.map((i: any) => `<span>${esc(fmtDay(days[i].date + 'T17:00:00Z'))}</span>`).join('')}</div>`;
  const lv = lastD && lastD.v != null ? lastD.v : null;
  const lead = `<div class="figure${lv == null ? ' none' : ''}" aria-hidden="true">${lv == null ? '—' : lv}<span class="unit">${esc(o.unit)} ${lv == null ? '' : 'today'}</span></div>`;
  return { body: `<div class="tidewrap" tabindex="0" data-tide="1" data-days="${esc(days.map((d: any) => `${fmtDay(d.date + 'T17:00:00Z')}|${d.v ?? ''}`).join(';'))}" data-unit="${esc(o.unit)}" aria-describedby="${esc(o.id)}-out">
      <div class="plot"><div class="yaxis" aria-hidden="true"><span>${max}</span><span>0</span></div><div class="tank"><div class="glass">${tankStaff(Math.min(max, 6))}${svg}${o.hero && A === 'akmon' ? ROSE : ''}</div></div></div><div class="under">${weekTicks(n)}${ticks}</div></div>`, col: true, lead, readout: `<p class="reading extremes">${extremes(days)}</p><output class="readout reading" id="${esc(o.id)}-out" aria-live="polite">${lv == null ? 'today: not reported' : `${fmtDay(lastD.date + 'T17:00:00Z')}: ${lv} ${esc(o.unit)}`}</output>` };
}

// ---- strip: columns in a rack ----------------------------------------------------------------

function stripImpl(r: any, o: any) {
  const A = o.agent, H = o.hero ? 150 : 130, s = r.samples || Array(24).fill(null), n = s.length;
  const vals = s.filter((v: any) => v != null), max = nice(Math.max(...vals, 1)), missing = !vals.length;
  let bars = '';
  s.forEach((v: any, i: any) => {
    const x = (i / n) * 100, w = 100 / n;
    if (v == null) { bars += `<rect fill="url(#hatch-${A})" class="hatched" x="${num(x + w * 0.1)}%" y="${H - 11}" width="${num(w * 0.8)}%" height="10"/>`; return; }
    const h = v === 0 ? 3 : Math.max(4, (v / max) * (H - 8));
    bars += `<rect fill="url(#ink-${A})" class="${v === 0 ? 'bar zero' : 'bar'}" x="${num(x + w * 0.14)}%" y="${num(H - 2 - h)}" width="${num(w * 0.72)}%" height="${num(h)}" rx="2.5"/>`;
  });
  const svg = `<svg class="marks stripsvg" width="100%" height="${H}" role="img" aria-label="${esc(o.aria)}"><rect width="100%" height="${H}" rx="6" class="track-bg"/><rect width="100%" height="${H}" rx="6" fill="url(#track-${A})"/><line class="floor" x1="1%" x2="99%" y1="${H - 1}" y2="${H - 1}" stroke-width="2"/>${bars}</svg>`;
  const ticks = `<div class="ticks" aria-hidden="true">${(Array.isArray(o.axis) ? o.axis : [o.t0 ?? '', o.t1 ?? '', o.t2 ?? '', o.t3 ?? '', 'now']).map((t: any) => `<span>${esc(t)}</span>`).join('')}</div>`;
  return { body: `<div class="tidewrap"><div class="plot"><div class="yaxis" aria-hidden="true">${missing ? '<span>—</span><span>—</span>' : `<span>${max}</span><span>0</span>`}</div>${svg}</div><div class="under">${ticks}</div></div>`, col: true, lead: esc(str(o.lead)), readout: missing ? NOT_REPORTED : '' };
}

// ---- tally: enamel segments in a groove --------------------------------------------------------

function tallyImpl(r: any, o: any) {
  const A = o.agent, missing = r.state === 'missing', parts = o.parts;
  const total = parts.reduce((a: any, p: any) => a + (p.n ?? 0), 0);
  const dl = parts.map((p: any) => `<div><dt><span class="key ${p.cls}"></span>${esc(p.label)}</dt><dd${missing ? ' class="none"' : ''}>${missing ? '—' : p.n}</dd></div>`).join('');
  let bar = '';
  const H = 26;
  if (!missing && total > 0) {
    let x = 0;
    for (const p of parts) {
      const w = (p.n / total) * 100; if (!w) continue;
      const g = `<rect x="${num(x)}%" y="3" width="${num(w)}%" height="${H - 6}" `;
      if (p.cls === 'open') bar += `${g}fill="url(#ink-${A})" class="seg-open"/>${g}fill="url(#enamel-${A})"/>`;
      else if (p.cls === 'held') bar += `${g}fill="url(#hatch-${A})" class="seg-held" stroke-width="2"/>`;
      else bar += `${g}class="seg-fin" stroke-width="2"/>${g}fill="url(#enamel-${A})"/>`;
      x += w;
    }
  }
  const rail = missing ? `<rect x="1" y="1.5" width="99.6%" height="${H - 3}" rx="${H / 2 - 1.5}" class="glass-miss" fill="none" stroke-width="2"/>` : `<rect width="100%" height="${H}" rx="${H / 2}" class="groove"/><rect width="100%" height="${H}" rx="${H / 2}" fill="url(#track-${A})"/>`;
  const clip = nid('ty');
  const svg = `<svg class="marks tallysvg" width="100%" height="${H}" role="img" aria-label="${esc(o.aria)}">${missing ? rail : `${rail}<clipPath id="${clip}"><rect width="100%" height="${H}" rx="${H / 2}"/></clipPath><g clip-path="url(#${clip})">${bar}</g>`}</svg>`;
  return { body: `<div class="tidewrap"><dl class="counts">${dl}</dl>${svg}</div>`, col: true };
}

// ---- lamp: a lens in a housing ------------------------------------------------------------------

function lampImpl(r: any, o: any) {
  const A = o.agent, st = r.state === 'missing' ? 'unknown' : (r.s || 'unknown');
  const word = r.state === 'missing' ? '—' : esc(r.word);
  const housing = `<circle cx="32" cy="32" r="30" fill="url(#metal-${A})"/><circle cx="32" cy="32" r="30" class="bezel-edge" fill="none" stroke-width="1.5"/><circle cx="32" cy="32" r="22.5" class="ring"/>`;
  let lens;
  if (st === 'none') lens = `<circle cx="32" cy="32" r="19" fill="url(#sky-${A})" class="lens-clear"/><path d="M32 19v13l9 6" class="hand" fill="none" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="32" r="3" class="pivot-dot"/><path d="M18 26A15 15 0 0 1 30 15" class="gloss" fill="none" stroke-width="3.5" stroke-linecap="round"/>`;
  else if (st === 'unknown') lens = `<circle cx="32" cy="32" r="19" class="lens-off"/><circle cx="32" cy="32" r="14" class="glass-miss" fill="none" stroke-width="2.5"/>`;
  else lens = `<circle cx="32" cy="32" r="25" class="lamp-halo ${st}" filter="url(#blur2-${A})"/><circle cx="32" cy="32" r="19" class="lens ${st}"/><circle cx="32" cy="32" r="19" fill="url(#shade-${A})"/><circle cx="32" cy="33" r="11" fill="url(#gloss-${A})" class="innerglow"/><circle cx="32" cy="32" r="18" class="lens-rim" fill="none" stroke-width="1.5"/><ellipse cx="25.5" cy="23.5" rx="8.5" ry="4.8" transform="rotate(-35 25.5 23.5)" fill="url(#gloss-${A})" class="glossfill"/><circle cx="40" cy="41" r="2" class="spark"/>`;
  const svg = `<svg class="lamp marks" width="60" height="60" viewBox="0 0 64 64" role="img" aria-label="${esc(o.aria)}">${housing}${lens}</svg>`;
  return { body: `<div class="lamp-row">${svg}<div class="figure${r.state === 'missing' ? ' none' : ''}" aria-hidden="true">${word}</div></div>`, col: true };
}

// ---- log: a ledger ------------------------------------------------------------------------------

function logImpl(r: any, o: any) {
  const A = o.agent, rows = r.rows;
  if (r.state === 'missing') return { body: `<div class="tidewrap"><div class="figure none" aria-hidden="true">—</div></div>`, col: true };
  const head = `<div class="figure count" aria-hidden="true">${rows.length}<span class="unit">${esc(unitWord(rows.length, o.unit, o.one))}</span></div>`;
  let items;
  if (o.spans) {
    items = rows.map((x: any) => {
      const t0 = Date.parse(x.opened), t1 = x.closed ? Date.parse(x.closed) : o.now, win = 31 * 86400000, start = o.now - win;
      const a = Math.max(0, (t0 - start) / win) * 100, b = Math.min(100, ((t1 - start) / win) * 100);
      const dur = Math.round((t1 - t0) / 3600000), d = dur >= 48 ? `${Math.round(dur / 24)} d` : `${Math.max(1, dur)} h`;
      return `<li><time datetime="${esc(x.opened)}">${fmtDay(x.opened)}</time><div>${esc(x.id.replaceAll('-', ' '))} · ${x.closed ? `closed after ${d}` : `open ${d}`}${x.postmortem ? ' · postmortem filed' : ''}<svg class="span marks" width="100%" height="14" aria-hidden="true"><rect y="3" width="100%" height="8" rx="4" class="groove"/><rect y="3" width="100%" height="8" rx="4" fill="url(#track-${A})"/><rect fill="url(#ink-${A})" class="seg-open" x="${num(a)}%" y="3" width="${num(Math.max(2.4, b - a))}%" height="8" rx="4"/>${x.closed ? '' : `<rect class="cap" x="${num(b - 1.1)}%" y="0" width="1.1%" height="14" rx="2"/>`}</svg></div></li>`;
    }).join('');
  } else items = rows.map((x: any) => `<li><time datetime="${esc(x.at)}">${fmtTime(x.at)}</time><span>${esc(x.text)}</span></li>`).join('');
  const axis = o.spans ? `<div class="ticks logaxis" aria-hidden="true"><span>${fmtDay(new Date(o.now - 31 * 86400000).toISOString())}</span><span>${fmtDay(new Date(o.now - 21 * 86400000).toISOString())}</span><span>${fmtDay(new Date(o.now - 10 * 86400000).toISOString())}</span><span>now</span></div>` : '';
  return { body: `<div class="tidewrap">${head}${axis}<ol class="log" aria-label="${esc(o.aria)}">${items}</ol></div>`, col: true };
}

// ---- the guard ---------------------------------------------------------------------------------
// Every instrument is called through one gate. Whatever arrives (nothing, null, a null-prototype object, an array, a
// getter that throws, a number where a list is meant) is copied to a plain object, checked against what the drawing
// needs, and a reading that cannot be drawn becomes a missing one: hatched, "not reported", no digit. The state flag
// can only make a reading more missing, never less. Strings in options are text, never markup; esc() sees them all.
const plain = (x: any) => {
  const out: Record<string, any> = {};
  if (!x || typeof x !== 'object' || Array.isArray(x)) return out;
  try { for (const k of Object.keys(x)) { try { out[k] = x[k]; } catch { /* a getter that throws is a missing field */ } } } catch { /* a proxy that throws is an empty object */ }
  return out;
};
const fin = (v: any) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const LEVEL_MAX = 1e6;
const str = (v: any, d = ''): string => (typeof v === 'string' ? v : v == null || typeof v === 'object' || typeof v === 'function' ? d : String(v));
// a real calendar day: Date.parse rolls '2026-02-31' over to March 3, so the day must come back as written
const isDayStr = (s: any) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(`${s}T12:00:00Z`)) && new Date(`${s}T12:00:00Z`).toISOString().slice(0, 10) === s;
const objs = (a: any) => Array.isArray(a) && a.every((x: any) => x && typeof x === 'object' && !Array.isArray(x));
const STATES = ['ok', 'warn', 'bad', 'none', 'unknown'];
const CLASSES = ['open', 'held', 'finished'];

function cleanOptions(o: any) {
  o = plain(o);
  o.now = Number.isFinite(o.now) ? o.now : Date.now();
  o.agent = safeId(o.agent); o.id = safeId(o.id === undefined ? 'x' : o.id);
  o.unit = str(o.unit); o.one = str(o.one); o.aria = str(o.aria); o.word = str(o.word);
  o.hero = o.hero === true; o.window = Number.isInteger(o.window) && o.window >= 1 && o.window <= 400 ? o.window : 31;
  if (o.windowText !== undefined) o.windowText = str(o.windowText) || undefined;
  return o;
}
const missingOf = (r: any): Record<string, any> => ({ state: 'missing', at: typeof r.at === 'string' ? r.at : null, source: str(r.source, 'sample') });

function cleanReading(kind: any, r: any, o: any) {
  r = plain(r);
  const m = r.state === 'missing', base = { state: r.state === 'stale' ? 'stale' : 'ok', at: r.at, source: str(r.source, 'sample') };
  const gone = () => missingOf(r);
  switch (kind) {
    case 'dial': {
      const of = r.of == null ? o.scale : r.of; // a reading's own scale, if it gives one and it is bad, is a bad reading; only an absent one falls back to the page's
      const okOf = Number.isInteger(of) && of >= 1 && of <= 100;
      if (m || !Number.isInteger(r.value) || !fin(r.value) || !okOf || r.value > of) { o.word = 'not reported'; return { ...gone(), of: okOf ? of : Number.isInteger(o.scale) && o.scale >= 1 && o.scale <= 100 ? o.scale : 1 }; }
      if (!o.word) o.word = 'ready';
      return { ...base, value: r.value, of, change: r.change };
    }
    case 'level': {
      // a level is read on its glass: over the glass's scale, or past any sane top (1e6), is not a reading
      const scaleOk = r.scale == null || (Number.isFinite(r.scale) && r.scale > 0 && r.scale <= LEVEL_MAX);
      if (m || !fin(r.value) || !scaleOk || r.value > (r.scale ?? LEVEL_MAX)) return { ...gone(), value: null, hi: null };
      const out: Record<string, any> = { ...base, value: r.value };
      if (r.scale != null) out.scale = r.scale;
      const top = out.scale ?? LEVEL_MAX;
      if (fin(r.hi) && fin(r.lo) && r.lo <= r.hi && r.hi <= top) { out.hi = r.hi; out.lo = r.lo; }
      return out;
    }
    case 'tide': {
      const days = Array.isArray(r.days) && r.days.length && r.days.length <= 400 && objs(r.days) && r.days.every((d: any) => isDayStr(d.date) && (d.v == null || fin(d.v))) ? r.days : null;
      // no figure in the drawn window is the missing drawing, as strip has it: no axis digits over an empty tank
      if (m || !days || !days.slice(-o.window).some((d: any) => d.v != null)) return gone();
      return { ...base, days: days.map((d: any) => ({ date: d.date, v: d.v ?? null, partial: d.partial === true })) };
    }
    case 'strip': {
      const s = Array.isArray(r.samples) && r.samples.length >= 1 && r.samples.length <= 200 && r.samples.every((v: any) => v == null || fin(v)) ? r.samples : null;
      if (m || !s) return { ...gone(), samples: null };
      return { ...base, samples: s.map((v: any) => v ?? null) };
    }
    case 'tally': {
      let parts = Array.isArray(r.parts) ? r.parts : Array.isArray(o.parts) ? o.parts : [r.open, r.held, r.finished].some((v: any) => v !== undefined) ? [{ label: 'open', n: r.open, cls: 'open' }, { label: 'held', n: r.held, cls: 'held' }, { label: 'finished', n: r.finished, cls: 'finished' }] : null;
      if (parts && (parts.length < 1 || parts.length > 8 || !objs(parts))) parts = null;
      const okParts = parts && parts.every((p: any) => typeof p.label === 'string' && p.label.trim() && fin(p.n));
      const cls = (p: any) => (CLASSES.includes(p.cls) ? p.cls : 'open');
      if (m || !okParts) {
        const names = parts && parts.every((p: any) => typeof p.label === 'string' && p.label.trim()) ? parts : [{ label: 'open', cls: 'open' }, { label: 'held', cls: 'held' }, { label: 'finished', cls: 'finished' }];
        return { ...gone(), parts: names.map((p: any) => ({ label: p.label, cls: cls(p), n: null })) };
      }
      return { ...base, parts: parts.map((p: any) => ({ label: p.label, cls: cls(p), n: p.n })) };
    }
    case 'lamp': {
      if (m || typeof r.word !== 'string' || !r.word.trim()) return { ...gone(), s: 'unknown' };
      return { ...base, word: r.word, s: STATES.includes(r.s) ? r.s : 'unknown' };
    }
    case 'log': {
      const rows = Array.isArray(r.rows) && r.rows.length <= 500 && objs(r.rows) ? r.rows : null;
      const good = (x: any) => (o.spans ? typeof x.id === 'string' && okAt(x.opened) && (x.closed == null || okAt(x.closed)) : okAt(x.at) && typeof x.text === 'string');
      if (m || !rows || !rows.every(good)) return gone();
      return { ...base, rows };
    }
    default: return gone();
  }
}

const hole = (kind: any, r: any, o: any) => {
  // the drawing of last resort: a hatched frame with a dash for a figure, whatever went wrong
  const m = missingOf(plain(r));
  if (kind === 'dial') { o.word = 'not reported'; m.of = 1; }
  if (kind === 'level') { m.value = null; m.hi = null; }
  if (kind === 'tally') o.parts = m.parts = ['open', 'held', 'finished'].map((l: any) => ({ label: l, cls: l, n: null }));
  if (kind === 'strip') m.samples = null;
  if (kind === 'lamp') m.s = 'unknown';
  return impl[kind]!(m, o);
};
const impl: Record<string, (r: any, o: any) => any> = { dial: dialImpl, level: levelImpl, tide: tideImpl, strip: stripImpl, tally: tallyImpl, lamp: lampImpl, log: logImpl };
const guard = (kind: any) => (r: any, o: any) => {
  const opts = cleanOptions(o);
  try { const rr = cleanReading(kind, r, opts); if (kind === 'tally') opts.parts = (rr as any).parts; return impl[kind]!(rr, opts); } catch { return hole(kind, r, cleanOptions(o)); }
};
export const dial = guard('dial'), level = guard('level'), tide = guard('tide'), strip = guard('strip'), tally = guard('tally'), lamp = guard('lamp'), log = guard('log');
export const KINDS = { dial, level, tide, strip, tally, lamp, log };
