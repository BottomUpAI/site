// render.js: the builds wall as static HTML, made at build time (sites/apex/src/pages/builds/index.astro calls it).
// It is the prototype's wall.js (research/prototypes/cabinet/src/wall.js) turned from DOM building into strings: the same
// `hang()` for every thing, the same tiers and drawers from logic.js `plan()`, the same drawings (ART[key].draw, which
// return SVG strings). What the prototype did in script is markup and CSS here:
//   - every thing is a real <a href> (the tide gauge, which links nowhere, a focusable picture); its name says its maker
//   - a drawer is <details>/<summary>, so its things are reachable with no script
//   - waking (hover, focus, and the class `on` that enhance.js sets for touch) is CSS (wall.css)
//   - the large frames' columns and the hooks' even rows are container queries (wall-layout.css), not a resize handler
// The page adds no words of its own: the names, lines and notes are the data's; the sr-only headings and the labels are
// the prototype's. No script is needed to reach or read any link or any fact.
import { GLYPHS } from './glyphs.js';
import { PAL, ART, rng, hash, uid, resetUid, esc, letters, measure, makerOf, madeBy, named, joinS, dayText, labelFor, shared, takeShared, useGlyphs, lettering, glyphDefs } from './core.js';
import { tideAt, extremes } from './tide.js';
import { plan, rowsFor } from './logic.js';
import './art-games.js';
import './art-things.js';
import './art-papers.js';
import './art-specimens.js';
import './art-specimens-a.js';
import './art-specimens-b.js';
import './art-tide.js';

// site: the table holds every character the font draws that a title may hold (tools/glyphs.py); core.js `fit` handles the rest.
export const FONTS = GLYPHS;

/** The X the drawings are given at build: the time is the build's; nothing ticks. */
export const buildX = (now) => ({
  PAL, letters, measure, rng, hash, uid, esc, reduced: false, tideAt, extremes,
  tick: () => {}, every: () => () => {}, now: () => now, IMG: () => ({}),
});

// ---- generic objects (the prototype's): a thing of a new kind still hangs, as a small lettered tag, until someone draws it
for (const [k, view] of [['L', [340, 200]], ['M', [84, 150]], ['S', [30, 120]], ['C', [110, 70]], ['F', [130, 90]]]) ART['generic-' + k] = { view, draw: (t) => {
  const [w, h] = view, r = rng(t.id), hue = 20 + Math.floor(r() * 40);
  return `<rect x="${w * .1}" y="${h * .08}" width="${w * .8}" height="${h * .84}" rx="3" fill="hsl(${hue} 30% 22%)" stroke="${PAL.brass}" stroke-width="1.5"/>` + letters(t.title, 'sign', Math.min(w, h) * .12, { x: w / 2, y: h / 2, anchor: 'middle', fill: PAL.parchment, maxW: w * .7 }); } };
ART['generic-K'] = ART['spec-generic'];   // a study whose own drawing fails still hangs, as the folio
const artOf = (t, tier) => ART[t.art] || ART[t.kind] || ART['generic-' + tier];
// a build with no drawing of its own hangs its own picture in the frame (site: facts.picture, the Builds page's picture)
const pictureOf = (t, tier) => (tier === 'L' && !ART[t.art] && !ART[t.kind] && typeof t.facts?.picture === 'string' && /^\/[^/]/.test(t.facts.picture) ? t.facts.picture : null);

const r1 = (n) => Math.round(n * 10) / 10;
// the maker's mark: a lozenge for machine work (as the site marks it, ◆), a pencil for Nathan's own. Only an explicit machine:false earns the pencil;
// a missing or odd flag is taken as machine work
const markOf = (t) => { const by = makerOf(t); return by ? { by, machine: t.machine !== false } : null; };
const mark = (mk, x, y, fill, stroke) => (mk.machine ? `<path d="M${r1(x)} ${r1(y - 4.2)}L${r1(x + 2.8)} ${r1(y)}L${r1(x)} ${r1(y + 4.2)}L${r1(x - 2.8)} ${r1(y)}Z"` : `<path d="M${r1(x - 1.3)} ${r1(y - 4.6)}L${r1(x + 1.3)} ${r1(y - 4.6)}L${r1(x + 1.3)} ${r1(y + 2.2)}L${r1(x)} ${r1(y + 4.6)}L${r1(x - 1.3)} ${r1(y + 2.2)}Z" transform="rotate(35 ${r1(x)} ${r1(y)})"`)
  + ` fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width=".7"` : ''}/>`;
// site: one brass gradient in the sprite for every plate and stamp (the prototype drew one per plate)
const brass = () => shared('brass', (id) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${PAL.brassHi}"/><stop offset=".5" stop-color="${PAL.brass}"/><stop offset="1" stop-color="${PAL.brassLo}"/></linearGradient>`);
// a brass plate; a name too long for it goes on two lines before it shrinks. data-fs is the drawn letter size.
// site: with `most` over 2 (a study's plate), the name is word-wrapped to at most that many lines, at the largest size from
// `size` down to `least` at which it fits; data-lines is the count
const wrapAt = (words, tw, z, maxW) => { const out = []; let cur = '';
  for (const w of words) { const n = cur ? cur + ' ' + w : w; if (cur && tw(n, z) > maxW) { out.push(cur); cur = w; } else cur = n; }
  if (cur) out.push(cur); return out; };
const plateSvg = (title, size = 13, maxW = 400, mk = null, most = 2, least = size) => {
  const tw = (s, z = size) => measure(s, 'sign', z, .4), words = String(title).split(' '); let lines = [String(title)], z0 = size;
  if (most > 2 && tw(title) > maxW && words.length > 1) {
    let found = false;
    for (let z = size; z >= least - 1e-9 && !found; z -= .5) { const ls = wrapAt(words, tw, z, maxW); if (ls.length <= most && ls.every((l) => tw(l, z) <= maxW)) { lines = ls; z0 = z; found = true; } }
    if (!found) { z0 = least; lines = wrapAt(words, tw, least, maxW); }
  } else if (tw(title) > maxW && words.length > 1) { let best = Infinity; for (let i = 1; i < words.length; i++) { const a = words.slice(0, i).join(' '), b = words.slice(i).join(' '), m = Math.max(tw(a), tw(b)); if (m < best) best = m, lines = [a, b]; } }
  const n = lines.length, fs = Math.min(z0, ...lines.map((l) => z0 * maxW / tw(l, z0))), lw = Math.ceil(Math.max(...lines.map((l) => tw(l, fs)))), pl = mk ? (n > 1 ? 14 : 9) : 6, w = lw + pl + 6, h = Math.round(fs * (n === 1 ? 1 : 1 + (n - 1) * 1.15) + 10);
  const txt = lines.map((l, i) => letters(l, 'sign', fs, { x: pl + lw / 2, y: h / 2 + fs * .35 + fs * (i - (n - 1) / 2) * 1.1, anchor: 'middle', fill: PAL.ink, track: .4 })).join('');
  return `<svg class="plate" data-fs="${r1(fs)}"${most > 2 ? ` data-lines="${n}"` : ''} viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true" focusable="false"><rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="2" fill="url(#${brass()})" stroke="${PAL.ink}" stroke-opacity=".7"/>${mk ? mark(mk, 4.6, h / 2, PAL.ink) : `<circle cx="3.5" cy="${h / 2}" r="1.2" fill="${PAL.brassLo}"/>`}<circle cx="${w - 3.5}" cy="${h / 2}" r="1.2" fill="${PAL.brassLo}"/>${txt}</svg>`; };
// a large thing's stamp: a small oval of brass on the frame, the mark and the maker's name
const stampSvg = (mk, maxW = 150) => { const fs = Math.min(12, 12 * maxW / measure(mk.by, 'sign', 12, .4)), lw = Math.ceil(measure(mk.by, 'sign', fs, .4)), w = lw + 24, h = 20;
  return `<svg class="stamp" data-fs="${r1(fs)}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true" focusable="false"><rect x=".6" y=".6" width="${w - 1.2}" height="${h - 1.2}" rx="${h / 2 - .6}" fill="url(#${brass()})" stroke="${PAL.ink}" stroke-opacity=".75"/>${mark(mk, 10, h / 2, PAL.ink)}${letters(mk.by, 'sign', fs, { x: 17, y: h / 2 + fs * .35, fill: PAL.ink, track: .4 })}</svg>`; };
// what the drawing shows, in its own words (at build these name the thing only: nothing said of the present)
const wordsOf = (t, A, X) => { try { return String((A && A.label && A.label(t, X)) || ''); } catch { return ''; } };
// the label (core.js labelFor): name (site: with the build's line, note, access, built day and host), the drawing's words, the maker
const labelOf = (t, A, X) => labelFor(t, wordsOf(t, A, X));
const attr = (s) => esc(s).replace(/'/g, '&#39;');
const safeId = (s) => String(s).replace(/[^a-z0-9_-]/gi, '-');

/** What the browser needs to wake a thing's drawing (enhance.js, live.js): only the fields the drawings read. */
const liveData = (t) => JSON.stringify({ id: t.id, kind: t.kind, title: t.title, date: t.date, art: t.art, by: makerOf(t), machine: t.machine, facts: t.facts || {} });
// a drawing whose picture depends on the time (the sky, the supper, the booth's clock, the tide) is drawn again in the browser
const ids = (s) => s.replace(/\b(id="|url\(#|href="#)[a-z0-9-]*?\d+/gi, '$1');
const clocked = (A, t, X, now) => { try { const a = A.draw(t, { ...X, now: () => now }); const b = A.draw(t, { ...X, now: () => now + 5.3 * 36e5 }); return ids(a) !== ids(b); } catch { return false; } };

/**
 * One thing, as the prototype's hang(t, tier) builds it: <li class="obj tX"> holding the link (or, with no https link,
 * a focusable picture) with its drawing, its frame and stamp (large things), its plate, and its maker's mark.
 */
function hang(t, tier, ctx, opts = {}) {
  const { X, pics, now } = ctx;
  lettering(t.id + ' (' + t.title + ')');
  let A = artOf(t, tier), body;
  const picture = pictureOf(t, tier);
  if (picture) A = { view: [340, 200], label: null };
  else {
    try { body = A.draw(t, X); } catch (e) { console.warn('wall: art failed for', t.id, e); A = ART['generic-' + tier]; body = A.draw(t, X); }
  }
  const [w, h] = A.view, linked = /^https:\/\//i.test(t.url || '');
  const live = !picture && tier !== 'K' && (typeof A.live === 'function');
  const clock = !picture && live && clocked(A, t, X, now);
  const key = Object.keys(ART).find((k) => ART[k] === A) || '';
  const liAttrs = `class="obj t${tier}" data-id="${attr(t.id)}" data-kind="${attr(t.kind)}"`
    + (live ? ` data-art="${attr(key)}" data-tier="${tier}" data-t="${attr(liveData(t))}"` : '') + (clock ? ' data-clock=""' : '');
  const label = attr((tier === 'K' && typeof t.facts?.n === 'number' ? `Study ${t.facts.n}: ` : '') + labelOf(t, picture ? null : A, X));
  const open = linked ? `<a class="thing" href="${attr(t.url)}" aria-label="${label}">` : `<div class="thing" tabindex="0" role="img" aria-label="${label}">`;
  const close = linked ? '</a>' : '</div>';
  const fr = tier === 'L' && A.frame !== false;
  const svg = picture
    ? `<img class="pic" src="${attr(picture)}" alt="" width="640" height="336" loading="lazy" decoding="async">`
    : `<svg class="art" viewBox="0 0 ${w} ${h}"${tier === 'L' && A.frame !== false ? ' preserveAspectRatio="xMidYMid slice"' : ''}${tier === 'L' || tier === 'K' ? '' : ` width="${Math.ceil(w * (tier === 'S' ? 1.3 : 1))}" height="${Math.ceil(h * (tier === 'S' ? 1.3 : 1))}"`} aria-hidden="true" focusable="false">${body}</svg>`;
  const mk = markOf(t), st = mk && tier === 'L' ? stampSvg(mk) : '', plate = A.plate !== false;
  const eager = ctx.eager > 0 && tier === 'L' && fr; if (eager) ctx.eager--;
  const frameImg = `<img class="frimg" alt="" src="${attr(pics.frame.src)}" srcset="${attr(pics.frame.srcset)}" sizes="${pics.frame.sizes}" width="${pics.frame.w}" height="${pics.frame.h}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
  // the build's own words and facts, as the Builds page printed them (its one line, an app's note, who may use it, the day
  // it was built, its host): always in the page's text; shown as a slip tucked in the frame when it wakes. A thing that
  // links nowhere (the tide gauge) says what it is on its slip, in its drawing's own words
  const f = t.facts || {}, built = typeof f.access === 'string' ? dayText(t.date) : '', own = !linked && tier === 'L' ? wordsOf(t, A, X) : '';
  const bits = (typeof f.line === 'string' ? `<span class="line">${esc(f.line)}</span>` : '') + (typeof f.note === 'string' ? `<span class="note">${esc(f.note)}</span>` : '')
    + (typeof f.access === 'string' ? `<span class="access">${esc(f.access)}</span>` : '') + (built ? `<span class="log">Built <time datetime="${attr(t.date)}">${built}</time></span>` : '')
    + (typeof f.host === 'string' ? `<span class="host">${f.host.split('.').map((l) => `<span>${esc(l)}</span>`).join('.<wbr>')}</span>` : '') + (own ? `<span class="line">${esc(own)}</span>` : '');
  const slip = bits ? `<span class="slip">${bits}</span>` : '';
  // site: a thing in the research case has no plate: its name is a paper tag, in the page's own type (a phone can read it), the study's number above it
  const tag = tier === 'K' ? `<span class="tag">${typeof t.facts?.n === 'number' ? `<span class="tn">Study ${t.facts.n}</span>` : ''}<span class="tt">${esc(t.title)}</span></span>` : '';
  const stampIn = st || (opts.stamp && mk ? stampSvg(mk, 66) : '');
  const inner = (fr ? `<span class="fr">${svg}${frameImg}${stampIn}${tier === 'L' ? slip : ''}</span>` : `<span class="fr bare">${svg}${stampIn}${tier === 'L' ? slip : ''}</span>`)
    + tag
    + (tier === 'K' ? '' : plate ? plateSvg(t.title, tier === 'L' ? 15 : 12, tier === 'L' ? 280 : tier === 'M' ? 73 : 130, mk) : '')
    + (mk && !plate && tier !== 'K' && !stampIn && tier !== 'L' ? `<svg class="mk" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">${mark(mk, 6, 6, PAL.brassHi, PAL.ink)}</svg>` : '')
    + (tier === 'L' ? '' : slip);
  return `<li ${liAttrs.replace('obj t' + tier, 'obj t' + tier + (opts.wide ? ' wide' : ''))}>${open}${inner}${close}</li>`;
}

// the hooks hang in even rows (13 in rows of 4 -> 4,3,3,3): for each number of hooks a row can hold (p), where the rows
// break and how wide the rail is. wall-layout.css shows the breaks for the p the section's width allows.
export const HOOK = 88, HOOK_PERS = 17;
// site: the shelf hangs in even rows too, by the same breaks: its books are of many widths, so the rows are worked out for
// each step of SHELF px of the section's width (p steps), as few rows as fit, shared out so the widest is as narrow as it can be
export const SHELF = 32, SHELF_PERS = 49, SHELF_GAP = 2;
function hookRows(items) {
  const n = items.length, breaks = new Map(), widths = [];
  for (let p = 1; p <= HOOK_PERS; p++) {
    const rows = rowsFor(n, HOOK, p * HOOK); let k = 0;
    rows.slice(0, -1).forEach((r) => { k += r; if (!breaks.has(k)) breaks.set(k, []); breaks.get(k).push(p); });
    widths.push(`--w${p}:${rows[0] * HOOK}px`);
  }
  return { html: items.map((s, i) => s + (breaks.has(i + 1) ? `<li class="brk" aria-hidden="true" data-p="${breaks.get(i + 1).join(' ')}"></li>` : '')).join(''), style: widths.join(';') };
}

// as few rows as greedy filling of width W makes, split so the widest row is narrowest (rows in order, widths with gaps)
export function evenRows(ws, W, gap = SHELF_GAP) {
  const n = ws.length; if (!n) return [];
  let rows = 1, cur = 0; for (const w of ws) { if (cur && cur + gap + w > W) { rows++; cur = w; } else cur = cur ? cur + gap + w : w; }
  const span = (i, j) => { let s = 0; for (let k = i; k < j; k++) s += ws[k]; return s + gap * (j - i - 1); };
  // best[r][j]: the least widest row putting the first j in r rows; cut[r][j] where the last row starts
  const best = Array.from({ length: rows + 1 }, () => new Array(n + 1).fill(Infinity)), cut = Array.from({ length: rows + 1 }, () => new Array(n + 1).fill(0));
  best[0][0] = 0;
  for (let r = 1; r <= rows; r++) for (let j = 1; j <= n; j++) for (let i = r - 1; i < j; i++) { const m = Math.max(best[r - 1][i], span(i, j)); if (m < best[r][j]) { best[r][j] = m; cut[r][j] = i; } }
  const out = []; for (let r = rows, j = n; r > 0; r--) { const i = cut[r][j]; out.unshift(j - i); j = i; }
  return out;
}
function shelfRows(items) {
  const ws = items.map((s) => +(/<svg class="art"[^>]*? width="(\d+)"/.exec(s) || [0, 30])[1]), breaks = new Map(), widths = [];
  for (let p = 1; p <= SHELF_PERS; p++) {
    const rows = evenRows(ws, p * SHELF); let k = 0, wide = 0;
    rows.forEach((r, i) => { const sp = ws.slice(k, k + r).reduce((a, b) => a + b, 0) + SHELF_GAP * (r - 1); wide = Math.max(wide, sp); k += r; if (i < rows.length - 1) { if (!breaks.has(k)) breaks.set(k, []); breaks.get(k).push(p); } });
    widths.push(`--s${p}:${wide}px`);
  }
  return { html: items.map((s, i) => s + (breaks.has(i + 1) ? `<li class="brk" aria-hidden="true" data-s="${breaks.get(i + 1).join(' ')}"></li>` : '')).join(''), style: widths.join(';') };
}

const section = (cls, name, items, tier, ctx) => {
  const hung = items.map((t) => { try { return hang(t, tier, ctx); } catch (e) { console.warn('wall: could not hang', t && t.id, e); return ''; } }).filter(Boolean);
  const hid = `wall-h-${cls}`;
  if (cls === 'hooks') { const r = hookRows(hung); return `<section class="tier hooks" aria-labelledby="${hid}"><h2 class="sr" id="${hid}">${name}</h2><ul class="hooked" style="${r.style}">${r.html}</ul></section>`; }
  if (cls === 'shelf') { const r = shelfRows(hung); return `<section class="tier shelf" aria-labelledby="${hid}"><h2 class="sr" id="${hid}">${name}</h2><ul class="plank" style="${r.style}">${r.html}</ul></section>`; }
  return `<section class="tier ${cls}" aria-labelledby="${hid}"><h2 class="sr" id="${hid}">${name}</h2><ul${cls === 'big' ? ` data-n="${hung.length}"` : ''}>${hung.join('')}</ul></section>`;
};

// ---- the research case: one painted specimen case on the wall for all the studies (site: docs/builds-wall.md). The studies that have a
// large drawing of their own (art-papers.js, at most CASE_FEATURES, newest first) lie wide across its top; every other study is
// a small object in a compartment (art-specimens.js), the newest CASE_SPECIMENS of them, and what does not fit is one compartment
// that says how many more there are and opens Research. The case's name plate opens Research too, and so does the rest of its frame.
export const CASE_FEATURES = 3, CASE_SPECIMENS = 12;
const warned = new Set();
export const specOf = (t) => {
  const named = t.facts && t.facts.specimen; if (named && !ART['spec-' + named] && !warned.has(t.id)) { warned.add(t.id); console.warn(`wall: study ${t.id} names an object (${named}) that is not drawn; its chart's object hangs instead`); }
  const o = t.facts && t.facts.specimen, c = t.facts && t.facts.chart; return ART['spec-' + o] ? 'spec-' + o : ART['spec-' + c] ? 'spec-' + c : 'spec-generic'; };
export const studyOf = (t) => String(t.id).replace(/^study-/, '');
// the studies the case draws large: the newest CASE_FEATURES that have a drawing of their own (the research page's stages choose the same way)
export const drawnLarge = (studies) => studies.filter((t) => ART['paper-' + studyOf(t)]).slice(0, CASE_FEATURES);
function caseSection(studies, site, ctx) {
  const byN = (a, b) => (Number(a.facts?.n) || 0) - (Number(b.facts?.n) || 0) || String(a.date).localeCompare(String(b.date));
  const url = new URL('/research/', site).href, drawn = drawnLarge(studies);
  const rest = studies.filter((t) => !drawn.includes(t)), shown = rest.slice(0, CASE_SPECIMENS), more = rest.length - shown.length;
  const hung = (t, art, wide) => { try { return hang({ ...t, art }, 'K', ctx, { wide }); } catch (e) { console.warn('wall: could not hang', t && t.id, e); return ''; } };
  // read as a numbered series, oldest first: the large drawings, then (when some are not shown) one compartment for the gap, then the newest
  const lis = [...[...drawn].sort(byN).map((t) => hung(t, 'paper-' + studyOf(t), true))].filter(Boolean), tail = [...shown].sort(byN).map((t) => hung(t, specOf(t), false)).filter(Boolean);
  if (more > 0) lis.push(`<li class="obj tK more" data-id="research-more" data-kind="more"><a class="thing" href="${attr(url)}" aria-label="${more} more ${more === 1 ? 'study' : 'studies'} in Research"><span class="fr bare"><svg class="art" viewBox="0 0 120 84" aria-hidden="true" focusable="false">${ART['spec-more'].draw({ id: 'more', facts: { more } }, ctx.X)}</svg></span><span class="tag"><span class="tn">${more} more</span><span class="tt">${more === 1 ? 'study' : 'studies'} in Research</span></span></a></li>`);
  lis.push(...tail);
  const n = studies.length, mk = { by: 'Council', machine: true };
  const badge = `<svg class="cnt" viewBox="0 0 60 32" aria-hidden="true" focusable="false"><rect x="1" y="1" width="58" height="30" rx="3" fill="${PAL.brass}" stroke="${PAL.ink}" stroke-width="1.6"/><rect x="4" y="4" width="52" height="24" rx="1.5" fill="${PAL.paper}" stroke="${PAL.brassLo}"/>${letters(String(n), 'sign', 26, { x: 30, y: 22.5, anchor: 'middle', fill: PAL.ink, maxW: 48 })}</svg>`;
  const name = `<a class="casename" href="${attr(url)}" aria-label="${attr(`Research: ${n} ${n === 1 ? 'study' : 'studies'}, all of them. Made by Council`)}">${plateSvg('Research', 22, 200, mk)}${badge}</a>`;
  return `<section class="tier case" aria-labelledby="wall-h-case"><h2 class="sr" id="wall-h-case">The research case</h2><div class="specase">${name}<ul class="specs" data-n="${lis.length}">${lis.join('')}</ul></div></section>`;
}

// drawer contents: a card or a flat thing (flat drawings are seen from above); the attic holds everything as cards
// site: an attic card keeps its maker's stamp (the ◆ and the name, as on a frame), so machine work stays marked below the turn
const cardFor = (t, attic, ctx) => { const flat = !attic && t.art && ART[t.art] && ART[t.art].view[0] <= 140; return hang(flat ? t : { ...t, art: 'card' }, flat ? 'F' : 'C', ctx, { stamp: !!attic }); };

function counter(drawers, ctx) {
  const row = drawers.map((d, i) => {
    const id = 'dr-' + safeId(d.id) + '-' + i, n = d.items.length;
    const items = d.items.map((t) => { try { return cardFor(t, d.attic, ctx); } catch (e) { console.warn(e); return ''; } }).join('');
    lettering('drawer ' + d.label);
    return `<details class="drawer" id="${id}"><summary class="pull"><span class="sr">${esc(d.label)}, ${n} ${n === 1 ? 'thing' : 'things'}</span><span class="front" aria-hidden="true"><svg viewBox="0 0 100 33" aria-hidden="true" focusable="false">${letters(d.label, 'sign', 21, { x: 50, y: 23, anchor: 'middle', fill: PAL.parchment, stroke: PAL.ink, sw: 2.2, maxW: 94 })}</svg><svg class="cue" viewBox="0 0 20 12" aria-hidden="true" focusable="false"><path d="M3 3l7 6 7-6" fill="none" stroke="${PAL.brassHi}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" opacity=".75"/></svg><svg class="cnt" viewBox="0 0 60 32" aria-hidden="true" focusable="false"><rect x="1" y="1" width="58" height="30" rx="3" fill="${PAL.brass}" stroke="${PAL.ink}" stroke-width="1.6"/><rect x="4" y="4" width="52" height="24" rx="1.5" fill="${PAL.paper}" stroke="${PAL.brassLo}"/>${letters(String(n), 'sign', 26, { x: 30, y: 22.5, anchor: 'middle', fill: PAL.ink, maxW: 48 })}</svg></span></summary><div class="tray"><ul class="${d.id === 'record' ? 'flatlay' : 'cards'}">${items}</ul></div></details>`;
  }).join('');
  // one warm lamp over the lower half: a still pool of light
  return `<section class="counter" id="counter" aria-labelledby="wall-h-counter"><div class="lamp" aria-hidden="true"></div><h2 class="sr" id="wall-h-counter">The counter, with drawers</h2><div class="drawers">${row}</div></section>`;
}

// site: a gradient, pattern or clip that two pictures draw alike is drawn once, in the sprite, and both refer to it there
const DEF = /<(linearGradient|radialGradient|pattern|clipPath|mask|filter) id="([^"]+)"([^>]*>[\s\S]*?<\/\1>)/g;
// `shared` is the sprite's own defs (named by core.js `shared`, which the browser's redrawn pictures use by name): a picture's
// def drawn alike is dropped for it, and the shared one keeps its name
function dedupe(parts, shared) {
  const sprite = [], known = new Map(); let n = 0;
  for (const m of shared.matchAll(DEF)) known.set(m[1] + m[3], m[2]);
  for (let pass = 0; pass < 4; pass++) {
    const count = new Map();
    for (const p of parts) for (const m of p.matchAll(DEF)) { const k = m[1] + m[3]; count.set(k, (count.get(k) || 0) + 1); }
    const fresh = new Map(), rename = new Map();
    for (const [k, c] of count) if (known.has(k)) fresh.set(k, known.get(k)); else if (c > 1) fresh.set(k, 'w-d' + (++n));
    if (!fresh.size) break;
    parts = parts.map((p) => p.replace(DEF, (all, tag, id, rest) => { const nid = fresh.get(tag + rest); if (!nid) return all; rename.set(id, nid); return ''; }));
    for (const [k, nid] of fresh) { if (known.has(k)) continue; const tag = k.match(/^\w+/)[0]; sprite.push(`<${tag} id="${nid}"${k.slice(tag.length)}`); }
    const ref = (s) => s.replace(/(url\(#|href="#)([^)"]+)/g, (all, pre, id) => (rename.has(id) ? pre + rename.get(id) : all));
    parts = parts.map(ref); for (let i = 0; i < sprite.length; i++) sprite[i] = ref(sprite[i]);
  }
  return { parts: parts.map((p) => p.replace(/<defs><\/defs>/g, '')), sprite: sprite.join('') };
}

// site: a shape two pictures draw alike (a key's hook, a tag's rim, the maker's mark) is drawn once, in the sprite, and
// each picture shows it with <use>. Only plain shapes: nothing a stylesheet or a live drawing finds by class or key, and
// nothing inside a clip or mask.
const SHAPE = /<(?:path|rect|circle|ellipse|polygon|line)\b[^>]*\/>/g;
function shareShapes(parts) {
  const count = new Map(), inClip = (p, i) => { const a = Math.max(p.lastIndexOf('<clipPath', i), p.lastIndexOf('<mask', i)); return a >= 0 && a > Math.max(p.lastIndexOf('</clipPath>', i), p.lastIndexOf('</mask>', i)); };
  const ok = (e) => e.length > 70 && !/\b(class|id|data-k|style)=/.test(e);
  for (const p of parts) for (const m of p.matchAll(SHAPE)) if (ok(m[0]) && !inClip(p, m.index)) count.set(m[0], (count.get(m[0]) || 0) + 1);
  const ids = new Map(); let n = 0, sprite = '';
  for (const [e, c] of count) if (c > 1) { const id = 'w-s' + (++n); ids.set(e, id); sprite += e.replace(/^<(\w+)/, `<$1 id="${id}"`); }
  return { parts: parts.map((p) => p.replace(SHAPE, (e, i) => (ids.has(e) && !inClip(p, i) ? `<use href="#${ids.get(e)}"/>` : e))), sprite };
}

// site: numbers in the drawings' geometry lose their leading zero (0.5 -> .5, -0.5 -> -.5): the same drawing, in fewer bytes
const GEOM = /\s(d|transform|patternTransform|points|viewBox|x|y|x1|y1|x2|y2|cx|cy|r|rx|ry|width|height|offset|opacity|stroke-width|stroke-opacity|fill-opacity|stop-opacity|stroke-dasharray)="([^"]*)"/g;
const trimZeros = (html) => html.replace(GEOM, (all, k, v) => ` ${k}="${v.replace(/(^|[^\d.])0\.(?=\d)/g, '$1.')}"`);

/** The sign: the stage's painted sign (the site's name, a picture: decoration) on two chains from the wall's top edge, and the page's heading,
 *  "Builds", on a small brass plate under it. The <h1> says the section's name once; the plate's letters are not read. */
const signOf = (heading, pics) => `<div class="hang"><i class="chain l"></i><i class="chain r"></i><img class="signpic" src="${attr(pics.sign.src)}" srcset="${attr(pics.sign.srcset)}" sizes="${pics.sign.sizes}" width="${pics.sign.w}" height="${pics.sign.h}" alt="" fetchpriority="high" decoding="async"></div><h1 class="nameplate">${plateSvg(heading, 20, 200)}<span class="sr">${esc(heading)}</span></h1>`;

/**
 * The wall, as HTML pieces the page puts in its layout:
 *   defs   the shared sprite (one <svg> of gradients and patterns every picture refers to)
 *   sign   the painted sign on its chains, and the <h1> on a brass plate
 *   upper  the large things and the things on hooks (machine-made: the page wraps them in one ◆ turn)
 *   lower  the shelf and the counter with its drawers (Nathan's notebooks, learning and record; unmarked, as his are)
 * `pics` are the painted boards' built addresses ({frame, sign}: {src, srcset, sizes, w, h}); `now` the build's time (ms).
 * `onChar(font, ch)` (optional) is told every character lettered. `onFallback({ about, ch, cp, font })` (optional) is told of
 * each character the font lacks (once per thing); without it the build warns on the console.
 * @typedef {{ src: string, srcset: string, sizes: string, w: number, h: number }} Pic
 * @param {{ site: { name: string, url: string }, drawers: { id: string, label: string }[], things: object[] }} wall
 * @param {{ pics: { frame: Pic, sign: Pic }, now?: number, heading?: string, onChar?: ((font: string, ch: string) => void) | null, onFallback?: ((f: { about: string, ch: string, cp: string, font: string }) => void) | null, glyphs?: object }} opts
 */
export function renderWall(wall, { pics, now = Date.now(), heading = 'Builds', onChar = null, onFallback = null, glyphs = FONTS } = {}) {
  // every glyph lettered goes in the sprite once; the figures and the colon always do, for the times the browser letters
  const used = new Set();
  for (const font of ['sign', 'ital']) for (const ch of '0123456789:') used.add(font + ch);
  // a character the font lacks is lettered as a fallback (core.js `fit`); say so once per thing and character, never fail
  const told = new Set(), miss = (font, ch, about) => {
    const k = about + '\u0000' + ch; if (told.has(k)) return; told.add(k);
    const cp = 'U+' + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
    if (onFallback) onFallback({ about, ch, cp, font }); else console.warn(`wall: ${about || 'lettering'} has ${JSON.stringify(ch)} (${cp}), which the font lacks: lettered as a fallback`);
  };
  useGlyphs(glyphs, (font, ch) => { used.add(font + ch); if (onChar) onChar(font, ch); }, miss); resetUid();
  const X = buildX(now), P = plan(wall), ctx = { X, pics, now, eager: 1 };
  const sign = signOf(heading, pics);
  const upper = (P.L.length ? section('big', 'Large things', P.L, 'L', ctx) : '') + (P.studies.length ? caseSection(P.studies, (wall.site && wall.site.url) || 'https://bottomuplabs.ai/', ctx) : '') + (P.M.length ? section('hooks', 'Things on hooks', P.M, 'M', ctx) : '');
  const lower = (P.S.length ? section('shelf', 'Things on the shelf', P.S, 'S', ctx) : '') + (P.drawers.length ? counter(P.drawers, ctx) : '');
  const kit = trimZeros(takeShared()), d = dedupe([upper, lower].map(trimZeros), kit), sh = shareShapes(d.parts), [up, low] = sh.parts;
  const defs = `<svg class="wall-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>${glyphDefs(used)}${kit}${d.sprite}${sh.sprite}</defs></svg>`;
  useGlyphs(glyphs, null);
  return { defs, sign, upper: up, lower: low, plan: P, html: defs + sign + up + low };
}
