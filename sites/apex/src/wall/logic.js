import { rng } from './core.js';
// logic.js (copied from the wall prototype; site: ES module, see docs/builds-wall.md): which things hang where. Pure: no DOM. Tier comes from the data, else from the kind. Newest first; what overflows goes to the attic drawer. site: a study (kind 'paper') hangs on no tier and in no drawer: all the studies go to one list, `studies` (newest first, never capped here), for the research case, so a new study never moves a game or a page off the wall.
const KIND_TIER = { game: 'L', piece: 'L', tool: 'M', key: 'M', book: 'S' };
const CAPS = { L: 9, M: 24, S: 30 };
const hasKey = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const tierOf = (t) => (['L', 'M', 'S'].includes(t.tier) ? t.tier : hasKey(KIND_TIER, t.kind) ? KIND_TIER[t.kind] : 'S');
const dateOf = (t) => String(t.date == null ? '' : t.date);
function plan(data, caps = CAPS) {
  const tiers = { L: [], M: [], S: [] }, studies = [], drawers = new Map((data && Array.isArray(data.drawers) ? data.drawers : []).map((d) => [d.id, { ...d, items: [] }])), seen = new Set();
  (data && Array.isArray(data.things) ? data.things : []).forEach((t, i) => {
    if (!t || typeof t !== 'object' || !t.id || !t.title || seen.has(t.id)) return; seen.add(t.id);           // a thing with no id or name, or a repeat, does not hang
    if (t.kind === 'paper') { studies.push({ t, i }); return; }
    if (t.drawer) { if (!drawers.has(t.drawer)) drawers.set(t.drawer, { id: t.drawer, label: String(t.drawer).replace(/^./, (c) => c.toUpperCase()), items: [] }); drawers.get(t.drawer).items.push(t); }
    else tiers[tierOf(t)].push({ t, i });
  });
  const attic = [];
  for (const k of ['L', 'M', 'S']) {
    // a `first` thing (the decorative tide gauge) hangs first and outside the cap: the cap is for the rest
    const sorted = tiers[k].sort((a, b) => (b.t.first ? 1 : 0) - (a.t.first ? 1 : 0) || dateOf(b.t).localeCompare(dateOf(a.t)) || a.i - b.i).map((x) => x.t);
    const firsts = sorted.filter((t) => t.first), rest = sorted.filter((t) => !t.first);
    tiers[k] = [...firsts, ...rest.slice(0, caps[k])]; attic.push(...rest.slice(caps[k]));
  }
  const out = [...drawers.values()]; if (attic.length) out.push({ id: 'attic', label: 'Attic', items: attic, attic: true });
  studies.sort((a, b) => dateOf(b.t).localeCompare(dateOf(a.t)) || (Number(b.t.facts?.n) || 0) - (Number(a.t.facts?.n) || 0) || a.i - b.i);
  return { L: tiers.L, M: tiers.M, S: tiers.S, studies: studies.map((x) => x.t), drawers: out.filter((d) => d.items.length) };
}
// the ?n= demo: the first n things of the data plus invented ones past the end (never in the real page)
function demoData(data, n) {
  const real = data.things.filter((t) => !t.drawer), cards = data.things.filter((t) => t.drawer);
  const mix = (k) => real.filter((t) => t.kind === k); let things;
  if (n <= data.things.length) { // twelve, forty: a spread of every kind, in the order the data gives
    const kinds = ['game', 'paper', 'tool', 'key', 'book']; things = [];
    for (let j = 0; things.length < n && j < 60; j++) for (const k of kinds) { const m = mix(k)[j]; if (m && things.length < n) things.push(m); }
    if (n > 20) things.push(...cards.slice(0, Math.max(0, n - things.length)));
  } else {
    things = [...data.things]; const r = rng('demo'); const names = ['Lantern', 'Almanac', 'Sextant', 'Barometer', 'Orrery', 'Ledger', 'Spyglass', 'Astrolabe', 'Compass', 'Sounding', 'Chronometer', 'Logbook'];
    for (let i = 0; things.length < n; i++) {
      const k = ['game', 'paper', 'key', 'book', 'book', 'tool'][Math.floor(r() * 6)], d = `2026-${String(1 + Math.floor(r() * 12)).padStart(2, '0')}-${String(1 + Math.floor(r() * 27)).padStart(2, '0')}`;
      const m = { id: 'demo-' + i, kind: k, title: names[Math.floor(r() * names.length)] + ' ' + (i + 1), url: '#', date: d, demo: true, facts: { cells: 30 + Math.floor(r() * 250), topic: 'Demo', stance: ['ceiling', 'void', 'suggestive'][i % 3], open: i % 2 === 0 } };
      if (k === 'game') m.art = ['game-sky', 'game-supper', 'game-booth', 'game-relay'][i % 4]; if (k === 'tool') { m.tier = 'M'; m.art = 'bell'; }
      things.push(m);
    }
  }
  return { ...data, things };
}
// layout counts (pure): columns of large frames for a width, and hooks per rail row
// as many 300px frames as fit; one column fewer if that leaves fewer empty places in the last row and frames stay under 480px. A short last row is centred.
function colsFor(n, w, gap = 30, min = 300, max = 480) {
  const fit = Math.max(1, Math.floor((w + gap) / (min + gap))), empty = (k) => (k - (n % k)) % k;
  return fit > 1 && (w - (fit - 2) * gap) / (fit - 1) <= max && empty(fit - 1) < empty(fit) ? fit - 1 : fit;
}
// hooks: as few rows as fit, the hooks shared out evenly (13 in rows of 4 -> 4,3,3,3; never 9 and a lonely 4)
function rowsFor(n, cell, w) {
  const per = Math.max(1, Math.floor(w / cell)), rows = Math.ceil(n / per) || 1, base = Math.floor(n / rows);
  return Array.from({ length: rows }, (_, i) => base + (i < n % rows ? 1 : 0));
}

export { KIND_TIER, CAPS, tierOf, plan, demoData, colsFor, rowsFor };
