// live.js: the wall's live drawings, loaded by enhance.js only when one comes near the screen. For each thing it is given:
// a drawing whose picture depends on the time (data-clock: the sky, the supper, the booth's clock, the tide) is drawn
// again with the browser's time, in the same box, so nothing moves but the picture; then its live behaviour runs
// (ART[key].live): the prototype's shared clock, ticking only for drawings on screen, while the tab is shown, and never
// under reduced motion. The lettering is the page's sprite (<use>), so this module needs only the letters' widths.
// The ids it draws with are its own (c…), so a redrawn picture never takes an id the build gave another.
import { PAL, ART, rng, hash, uid, resetUid, esc, letters, measure, useGlyphs } from './core.js';
import { tideAt, extremes } from './tide.js';
import { WIDTHS } from './glyphs-live.js';
import { again } from './again.js';
// each file of drawings loads when the first of its things nears the screen (a phone that never scrolls to the bell
// never loads the studies' or the bell's file)
const FILES = { games: () => import('./art-games.js'), things: () => import('./art-things.js'), papers: () => import('./art-papers.js'), tide: () => import('./art-tide.js') };
const fileOf = (key) => (key.startsWith('game-') ? 'games' : key.startsWith('paper-') ? 'papers' : key === 'tide' || key.startsWith('flat-') ? 'tide' : 'things');

useGlyphs(WIDTHS); resetUid('c');           // the browser's ids are its own (c…), never the build's
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
// One page at rest costs close to nothing (a repaint of a drawing costs many frames of a phone with no graphics chip): a drawing's
// ticks run only while it is awake (hover, focus, a tap), or for a few seconds after the middle band woke it, and never off screen.
// A tick that returns true says it is not done (a needle still settling) and gets another frame.
const BAND_MS = 3000;
const st = new Map(); let raf = 0, last = 0;       // node -> { vis, fn, run, until, busy, ons }
const catchUp = (k) => k.ons.forEach((f) => { try { f(); } catch (e) { console.warn(e); } });
const io = new IntersectionObserver((es) => es.forEach((e) => { const k = st.get(e.target); if (!k) return; k.vis = e.isIntersecting; if (k.vis) catchUp(k); wakeLoop(); }), { rootMargin: '80px' });
const watch = (node) => { let k = st.get(node); if (!k) { k = { vis: false, fn: null, run: false, until: 0, busy: false, ons: [] }; st.set(node, k); io.observe(node); } return k; };
const live = (k, t) => k.vis && (k.run && (!k.until || t < k.until) || k.busy);
function loop(t) {
  raf = 0; const dt = Math.min(0.1, (t - last) / 1000); last = t; let any = false;
  for (const k of st.values()) if (k.fn && live(k, t)) { any = true; try { k.busy = !!k.fn(dt, t / 1000); } catch (e) { k.busy = false; console.warn(e); } }
  if (any && !document.hidden) raf = requestAnimationFrame(loop);
}
function wakeLoop() { if (!raf && !reduced && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); } }
document.addEventListener('visibilitychange', () => { if (!document.hidden) st.forEach((k) => k.vis && catchUp(k)); wakeLoop(); });
const tick = (node, fn) => { if (reduced) return; watch(node).fn = fn; };
/** A drawing is awake (`on`) or not; `band` is the page's middle band doing it (a few seconds), not a hand or a finger. */
const awake = (node, on, band) => {
  const k = st.get(node); if (!k) return; k.run = on; k.until = on && band ? performance.now() + BAND_MS : 0;
  if (!on) k.busy = true;      // one more look, so a needle let go mid-swing settles
  wakeLoop();
};
// a slow job (a clock redrawn each minute) runs only while its drawing is on screen, and once when it comes back
const every = (ms, fn, node) => {
  fn(); const k = watch(node); let stale = false;
  const go = () => { stale = false; fn(); };
  k.ons.push(() => stale && go());
  setInterval(() => { if (k.vis && !document.hidden) go(); else stale = true; }, ms);
};
const X = { PAL, letters, measure, rng, hash, uid, esc, reduced, tideAt, extremes, tick, now: () => Date.now(), IMG: () => ({}) };

/** Wake one thing's drawing (li[data-art]); `register(a, attend)` hands its attend(on) to the page's waking. */
export async function wake(li, register) {
  const key = li.dataset.art || '';
  await again(FILES[fileOf(key)]);
  const A = ART[key], a = li.querySelector('.thing'), svg = li.querySelector('svg.art');
  if (!A || !a || !svg || typeof A.live !== 'function') return;
  let t; try { t = JSON.parse(li.dataset.t || '{}'); } catch { return; }
  if (li.hasAttribute('data-clock')) {
    try { svg.innerHTML = A.draw(t, X); } catch (e) { console.warn('wall: could not redraw', t.id, e); }   // the build's picture stays
  }
  let was = false; try { const L = A.live(svg, t, { ...X, every: (ms, fn) => every(ms, fn, svg) }, a); register(a, (on, band) => { if (L && L.attend && on !== was) L.attend(on); was = on; awake(svg, on, band); }); } catch (e) { console.warn('wall: live failed for', t.id, e); }
}
