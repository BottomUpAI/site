// core.js: palette, small helpers, lettering drawn as paths (glyph outlines from glyphs.js), the art registry.
// Copied from the wall prototype (research/prototypes/cabinet/src/core.js); see docs/builds-wall.md for what the site
// changed (every change is marked `site:`). The prototype joins its modules into one scope; here they are ES modules.
const PAL = { ink: '#14202e', navy: '#1b2c44', slate: '#5a6b7b', sepia: '#6a4a2c', brass: '#b58a3c', brassHi: '#e2bd6a', brassLo: '#6e5120',
  ochre: '#c79a3a', parchment: '#ead9b4', paper: '#efe3c4', oxblood: '#7a2a24', lamp: '#ffd98a', night: '#0c1624', blueGrey: '#3d5568', oak: '#3a2a1c' };
const ART = {};                                    // art key -> { view:[w,h], draw(thing, X) -> svg string, live?(svg, thing, X) -> {attend(on)} }
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = (seed) => { let a = typeof seed === 'string' ? hash(seed) : seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
let _uid = 0, _pre = ''; const uid = (p = 'u') => _pre + p + (++_uid);
// site: the renderer starts every page at 0 (the same data gives the same markup); the browser's ids get their own prefix
const resetUid = (pre = '') => { _uid = 0; _pre = pre; };
// site: defs that many pictures share (brass, hatching, grain) are drawn once in the page's sprite; `shared` names one,
// and the renderer collects what was named. In the browser the sprite is already on the page, so only the id is used.
const SHARED = new Map();
const shared = (key, make) => { const id = 'w-' + key; if (!SHARED.has(id)) SHARED.set(id, make(id)); return id; };
const takeShared = () => { const out = [...SHARED.values()].join(''); SHARED.clear(); return out; };
// a sentence's parts, each ended once: 'A line.' + 'B' -> 'A line. B' (site: the build's line and note end in their own stop)
const joinS = (...parts) => parts.filter(Boolean).map(String).reduce((a, b) => (a ? a + (/[.!?:]$/.test(a) ? ' ' : '. ') + b : b), '');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const r1 = (n) => Math.round(n * 10) / 10;
// the maker's name, as data gives it: any value made a string, controls and direction marks dropped, spaces closed up, held to 80 letters; blank is no maker
const makerOf = (t) => (t && t.by != null && typeof t.by !== 'object' ? String(t.by) : t && Array.isArray(t.by) ? t.by.join(', ') : '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).trim();
const madeBy = (t) => { const by = makerOf(t); return by ? ', made by ' + by : ''; };   // the maker, said at the end of every label
// site: the one tooltip every thing has (docs/builds-wall.md), the same parts in the same order: the full title; one line on what it
// is; who made it, and when; and, only where it matters, who may come in. The link's accessible name says the same, with what the
// drawing shows (its own words, the title not said twice) after the line.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayText = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '')); return m && MONTHS[+m[2] - 1] ? `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : ''; };
// the name a thing hangs by: its `short`; else, for a build or a drawn page, what comes before the first colon or dash; any other title is its own name (Nathan's are never shortened)
const shortOf = (t) => { const ti = String(t.title); if (t.short) return String(t.short); if (t.kind !== 'game' && t.kind !== 'piece') return ti; return ti.split(/:\s|\s[\u2013\u2014-]\s/)[0].trim() || ti; };
/** @returns {{ name: string, what: string, made: string, who: string }} the tooltip's four parts (an empty one is left out); `own` is what a thing that links nowhere says of itself */
const tipOf = (t, own = '') => {
  const f = (t && t.facts) || {}, by = makerOf(t), day = dayText(t.date), str = (v) => (typeof v === 'string' ? v : '');
  return { name: String(t.title), what: str(f.what) || str(f.line) || (own && !/[.!?]$/.test(own) ? own + '.' : own),
    made: by && (by !== t.title || t.kind !== 'key') ? 'Made by ' + (by === 'Council' ? 'the Council' : by) + (day ? ', ' + day : '') : '', who: str(f.note) };
};
// a thing's whole label, the same at build and when a live drawing rewrites it
const labelFor = (t, words) => {
  let w = String(words || ''); const ti = String(t.title), p = tipOf(t);
  if (ti && w.startsWith(ti)) w = w.slice(ti.length).replace(/^[\s:.,;]+/, '').replace(/^\p{Ll}/u, (c) => c.toUpperCase());
  const said = (x) => String(x).toLowerCase().replace(/[.\s]+$/, '');
  if (w && p.what && said(p.what).includes(said(w))) w = '';        // what the line already says is not said twice
  // what the tag or plate says is in the name (a voice user says what they read): a short name the title does not hold goes first
  const sh = shortOf(t), n = t.kind === 'paper' && t.facts && typeof t.facts.n === 'number' ? `Study ${t.facts.n}: ` : '';
  const pre = (n + (sh !== ti && !ti.toLowerCase().includes(sh.toLowerCase()) ? sh : '')).trim();
  return joinS(pre, p.name, p.what, w, p.who, p.made);
};
const named = (t) => String(t.title);

// ---- lettering as paths. fonts: 'sign' (heavy display) and 'ital' (light italic). Text is never set in a live font.
// site: the outlines are given, not imported: the build has them all (glyphs.js), the browser only those its live pictures
// letter (glyphs-live.js). `seen` (build only) is told every character lettered, for the live set's check.
let GLYPHS = null, seen = null, miss = null, about = ''; const _tok = {};
const useGlyphs = (g, onChar = null, onMiss = null) => { GLYPHS = g; seen = onChar; miss = onMiss; about = ''; for (const k in _tok) delete _tok[k]; };
/** Names what is being lettered (a thing's id, a drawer), so a fallback character is reported with it. Build only. */
const lettering = (what) => { about = what ? String(what) : ''; };
// site: the characters a title may hold are not all in the font, so a title is made to fit the table before it is lettered:
//  - NFC first (e + combining acute is one é); every Unicode space (no-break, thin, ideographic...) is a plain space; the soft
//    hyphen, zero-width characters, direction marks, variation selectors and other controls are dropped (they draw nothing);
//  - a straight " becomes the font's “ or ” (opening after a space, bracket or dash, or at the start; closing otherwise),
//    a straight ' becomes ‘ (opening) or ’ (apostrophe and closing): the painted look wants the curly forms;
//  - a character the font lacks is drawn as its base letter when it is an accented letter (NFD, the mark lost), else as the
//    font's square □ (U+25A1), the plain "missing" mark; either way the build is told (onMiss(font, char, about)) and warns.
const SPACES = /[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000\t\r\n\u2028\u2029]/g, SILENT = /[\u00ad\u200b-\u200f\u2060-\u2064\u202a-\u202e\u2066-\u2069\ufe00-\ufe0f\ufeff\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g;
const OPEN_AFTER = /[\s(\[{<\u2014\u2013\u2018\u201c\u00ab\u2026\/-]/;
const fit = (font, text) => {
  const t = String(text).normalize('NFC').replace(SPACES, ' ').replace(SILENT, ''), g = GLYPHS[font].g; let out = '', prev = '';
  for (let ch of t) {
    if (ch === '"') ch = !prev || OPEN_AFTER.test(prev) ? '\u201c' : '\u201d';
    else if (ch === "'") ch = !prev || /[\s(\[{\u2014\u2013\u201c]/.test(prev) ? '\u2018' : '\u2019';
    prev = ch;
    if (!g[ch]) {
      const base = [...ch.normalize('NFD')][0];
      if (/\p{M}/u.test(ch)) { if (miss) miss(font, ch, about); continue; }     // a bare combining mark: nothing to draw, but say so
      const to = base !== ch && g[base] ? base : '\u25a1';
      if (miss) miss(font, ch, about);
      ch = g[to] ? to : '?';
    }
    out += ch;
  }
  return out;
};
const glyphKey = (font, ch) => (GLYPHS[font].g[ch] ? ch : '?');
const glyphTokens = (font, ch) => {
  const k = font + ch; if (_tok[k]) return _tok[k];
  const g = GLYPHS[font].g[ch] || GLYPHS[font].g['?'] || [300, '']; const toks = [];
  g[1].replace(/([MLQCVHZ])([^MLQCVHZ]*)/g, (_, c, a) => { toks.push([c, (a.match(/-?\d+(?:\.\d+)?/g) || []).map(Number)]); });
  return (_tok[k] = { w: g[0], toks, key: glyphKey(font, ch), ink: g[1] !== '' });
};
const measure = (text, font, size, track = 0) => { text = fit(font, text); let w = 0; const n = [...text].length; for (const ch of text) w += glyphTokens(font, ch).w + track; return (w - (n ? track : 0)) * size / 500; };
// site: a glyph is drawn once, in the page's sprite (render.js glyphDefs: <path id="_s65">, the outline in font units),
// and a word is a <g> of <use>s placed in font units, so the same letter costs a few bytes each time, not its outline.
const GID = { sign: '_s', ital: '_i' };
const glyphId = (font, ch) => GID[font] + ch.codePointAt(0);
const r3 = (n) => Math.round(n * 1000) / 1000;
// letters(text, font, size, {x, y (baseline), anchor: start|middle|end, fill, track, maxW, stroke, sw, opacity}) -> '<g ...><use .../>…</g>'
const letters = (text, font, size, o = {}) => {
  text = fit(font, text); let tr = o.track || 0;
  if (o.maxW) { const w = measure(text, font, size, tr); if (w > o.maxW) size *= o.maxW / w; }
  const s = size / 500, w = measure(text, font, size, tr), x = (o.x || 0) - (o.anchor === 'middle' ? w / 2 : o.anchor === 'end' ? w : 0), y = o.y || 0;
  let u = '', fu = 0;
  for (const ch of text) {
    const g = glyphTokens(font, ch);
    if (g.ink) { if (seen) seen(font, g.key); u += `<use href="#${glyphId(font, g.key)}"${fu ? ` x="${Math.round(fu)}"` : ''}/>`; }
    fu += g.w + tr;
  }
  return `<g transform="translate(${r1(x)} ${r1(y)}) scale(${r3(s)})" fill="${o.fill || PAL.ink}"${o.stroke ? ` stroke="${o.stroke}" stroke-width="${r1((o.sw || 1) / s)}" stroke-linejoin="round" paint-order="stroke"` : ''}${o.opacity ? ` opacity="${o.opacity}"` : ''}>${u}</g>`;
};
/** The sprite's glyphs: each (font, character) lettered, once, as an outline in font units. */
const glyphDefs = (used) => [...used].sort().map((fc) => { const font = fc.slice(0, 4), ch = fc.slice(4); const g = GLYPHS[font].g[ch]; return g && g[1] ? `<path id="${glyphId(font, ch)}" d="${relPath(g[1])}"/>` : ''; }).join('');
// an outline's commands made relative (the same shape, in fewer bytes: small differences instead of coordinates)
function relPath(d) {
  let out = '', cx = 0, cy = 0, sx = 0, sy = 0, last = '';
  const put = (c, vals) => {
    let t = c === last && c !== 'm' ? '' : c; last = c;
    for (const v of vals) { const x = String(Math.round(v * 100) / 100); t += (t === '' ? (/[\d.]$/.test(out) && x[0] !== '-' ? ' ' : '') : /[a-z]$/.test(t) || x[0] === '-' ? '' : ' ') + x; }
    out += t;
  };
  d.replace(/([MLQCVHZ])([^MLQCVHZ]*)/g, (_, c, a) => {
    const n = (a.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
    if (c === 'Z') { out += 'z'; last = 'z'; cx = sx; cy = sy; return ''; }
    if (c === 'H') { put('h', [n[0] - cx]); cx = n[0]; return ''; }
    if (c === 'V') { put('v', [n[0] - cy]); cy = n[0]; return ''; }
    const per = c === 'M' || c === 'L' ? 2 : c === 'Q' ? 4 : 6;
    for (let i = 0; i < n.length; i += per) {
      const rel = []; for (let j = 0; j < per; j += 2) rel.push(n[i + j] - cx, n[i + j + 1] - cy);
      const cmd = c === 'M' ? (i === 0 ? 'm' : 'l') : c.toLowerCase();
      put(cmd, rel); cx = n[i + per - 2]; cy = n[i + per - 1]; if (c === 'M' && i === 0) { sx = cx; sy = cy; }
    }
    return '';
  });
  return out;
}

export { PAL, ART, hash, rng, uid, resetUid, shared, takeShared, joinS, esc, r1, makerOf, madeBy, named, dayText, shortOf, tipOf, labelFor, useGlyphs, lettering, fit, glyphTokens, glyphId, glyphDefs, measure, letters };
