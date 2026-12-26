// live.js: the wall's live drawings, loaded by enhance.js only when one comes near the screen. For each thing it is given:
// a drawing whose picture depends on the time (data-clock: the sky, the supper, the booth's clock, the tide) is drawn
// again with the browser's time, in the same box, so nothing moves but the picture; then its live behaviour runs
// (ART[key].live): the prototype's shared clock, ticking only for drawings on screen, while the tab is shown, and never
// under reduced motion. The lettering is the page's sprite (<use>), so this module needs only the letters' widths.
// The ids it draws with are its own (c…), so a redrawn picture never takes an id the build gave another.
import { PAL, ART, rng, hash, uid, resetUid, esc, letters, measure, useGlyphs } from './core.js';
import { tideAt, extremes } from './tide.js';
import { WIDTHS } from './glyphs-live.js';
// each file of drawings loads when the first of its things nears the screen (a phone that never scrolls to the bell
// never loads the studies' or the bell's file)
const FILES = { games: () => import('./art-games.js'), things: () => import('./art-things.js'), papers: () => import('./art-papers.js'), tide: () => import('./art-tide.js') };
const fileOf = (key) => (key.startsWith('game-') ? 'games' : key.startsWith('paper-') ? 'papers' : key === 'tide' || key.startsWith('flat-') ? 'tide' : 'things');

useGlyphs(WIDTHS); resetUid('c');           // the browser's ids are its own (c…), never the build's
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ticks = new Map(); let raf = 0, last = 0;
const io = new IntersectionObserver((es) => es.forEach((e) => { const k = ticks.get(e.target); if (k) k.vis = e.isIntersecting; wakeLoop(); }), { rootMargin: '80px' });
function loop(t) {
  raf = 0; const dt = Math.min(0.1, (t - last) / 1000); last = t; let any = false;
  for (const k of ticks.values()) if (k.vis) { any = true; try { k.fn(dt, t / 1000); } catch (e) { console.warn(e); } }
  if (any && !document.hidden) raf = requestAnimationFrame(loop);
}
function wakeLoop() { if (!raf && !reduced && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); } }
document.addEventListener('visibilitychange', wakeLoop);
const tick = (node, fn) => { if (reduced) return; ticks.set(node, { fn, vis: false }); io.observe(node); };
const every = (ms, fn) => { fn(); const id = setInterval(() => !document.hidden && fn(), ms); return () => clearInterval(id); };
const X = { PAL, letters, measure, rng, hash, uid, esc, reduced, tideAt, extremes, tick, every, now: () => Date.now(), IMG: () => ({}) };

/** Wake one thing's drawing (li[data-art]); `register(a, attend)` hands its attend(on) to the page's waking. */
export async function wake(li, register) {
  const key = li.dataset.art || '';
  await FILES[fileOf(key)]();
  const A = ART[key], a = li.querySelector('.thing'), svg = li.querySelector('svg.art');
  if (!A || !a || !svg || typeof A.live !== 'function') return;
  let t; try { t = JSON.parse(li.dataset.t || '{}'); } catch { return; }
  if (li.hasAttribute('data-clock')) {
    try { svg.innerHTML = A.draw(t, X); } catch (e) { console.warn('wall: could not redraw', t.id, e); }   // the build's picture stays
  }
  try { const L = A.live(svg, t, X, a); if (L && L.attend) register(a, (on) => L.attend(on)); } catch (e) { console.warn('wall: live failed for', t.id, e); }
}
