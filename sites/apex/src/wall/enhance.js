// enhance.js: the builds wall's script, small and deferred (the page works without it: every link is in the markup and
// waking is CSS). From the prototype's wall.js, it adds only what CSS cannot do:
//   - touch: a finger has no hover, so the first tap on a link wakes it and a second opens it (always two taps, even when
//     the middle band has already woken it), said out of sight to a screen reader; a tap elsewhere sleeps it, and so does
//     scrolling it off the screen, the band moving on, or leaving the page. A click, a pen, Enter, and a screen reader's
//     activation (a click with no pointer, or on the thing that already had focus) open at once. A thing that links
//     nowhere (the tide gauge) only wakes: nothing is armed and nothing is said.
//   - a shelf thing's plate, risen as it wakes, is moved in to stay on a narrow screen
//   - on a touch screen, of the things on screen, the one nearest the middle (inside the middle band) wakes
//   - the live drawings (live.js), loaded only after the page has loaded and the browser is idle, and then only once a
//     drawing that has one comes near the screen (the first screen is drawn without them)
import { again } from './again.js';

const wall = document.querySelector('[data-wall]');
if (wall) start(wall);

function start(wall) {
  const touch = matchMedia('(hover: none)').matches;
  const hooks = new WeakMap();               // thing -> attend(on), from a live drawing once it has woken
  let held = null, bandOn = null, lastPT = '', focusAtDown = null, downT = -1e9;
  // a polite word for a screen reader, never shown
  const sayEl = document.createElement('div'); sayEl.className = 'sr'; sayEl.setAttribute('aria-live', 'polite'); wall.append(sayEl);
  const say = (s) => { sayEl.textContent = ''; requestAnimationFrame(() => { sayEl.textContent = s; }); };
  // a shelf thing's plate rises over it as it wakes; near the edge of a narrow screen it is moved in to stay on the screen
  const clampPlate = (a) => {
    const p = a.querySelector('svg.plate'); if (!p) return;
    const o = a.closest('.obj').getBoundingClientRect(), w = p.getBoundingClientRect().width, l = (o.left + o.right) / 2 - w / 2, W = document.documentElement.clientWidth, m = 4;
    const dx = l < m ? m - l : l + w > W - m ? W - m - l - w : 0;
    p.style.setProperty('--px', Math.ceil(dx) + 'px');
  };
  // `band`: it is the middle band that wakes it, not a hand or a finger; a live drawing then moves for a few seconds only (live.js)
  const attend = (a, on, band = false) => {
    if (on && a.closest('.tS')) clampPlate(a);
    const was = a.classList.contains('on'), by = on && band && (!was || a.wallBand === true);
    if (was === on && !!a.wallBand === by) return;
    a.wallBand = by; a.classList.toggle('on', on);
    if (!on) { a.wallArmed = false; if (held === a) held = null; if (bandOn === a) bandOn = null; }
    const h = hooks.get(a); if (h) try { h(on, by); } catch (e) { console.warn(e); }
  };
  const things = [...wall.querySelectorAll('.thing:not(.tier.case .thing)')];   // the research case's links open at once: their names are on their tags
  // the rail, the shelf and the counter are drawn only near the screen (content-visibility, wall.css); asking where a thing
  // in one is would draw it at once, and fetch its painted board, so a section's own box is asked first
  const LAZY = '.tier.hooks, .tier.shelf, .drawers';
  const lazyOf = new Map(things.map((a) => [a, a.closest(LAZY)]));
  for (const a of things) {
    a.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') attend(a, true); });
    a.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') attend(a, false); });
    a.addEventListener('focus', () => { a.wallTapFocus = lastPT === 'touch' && performance.now() - downT < 1500; attend(a, true); });
    a.addEventListener('blur', () => attend(a, false));
    a.addEventListener('click', (e) => {
      if (a.wallArmed) { a.wallArmed = false; if (held === a) held = null; return; }   // the second tap: the link opens
      // a mouse, a pen, Enter, or a screen reader's activation (no pointer, or on the thing that had focus not by a finger): it opens
      const pt = lastPT === 'touch' && performance.now() - downT < 1500 ? 'touch' : 'pointerType' in e && e.pointerType ? e.pointerType : lastPT;   // WebKit's click after a tap says 'mouse': the finger that went down just before is the truth
      if (pt !== 'touch' || e.detail === 0 || (focusAtDown === a && !a.wallTapFocus)) return;
      e.preventDefault();
      if (!a.matches('a[href]')) { if (bandOn && bandOn !== a) attend(bandOn, false); if (held && held !== a) attend(held, false); attend(a, true, true); return; }   // a picture: a tap wakes it, no more (its drawing moves a few seconds, as when the band wakes it)
      if (held && held !== a) attend(held, false);
      if (bandOn && bandOn !== a) attend(bandOn, false);
      attend(a, true); a.wallArmed = true; held = a; say('Tap again to open');
    });
  }
  addEventListener('pointerdown', (e) => { lastPT = e.pointerType; downT = performance.now(); focusAtDown = document.activeElement; if (held && !held.contains(e.target)) attend(held, false); }, true);
  // a woken (armed) thing sleeps again when it leaves the screen, when the band moves on to another, and when the page is left or come back to
  for (const ev of ['pagehide', 'pageshow']) addEventListener(ev, () => { if (held) attend(held, false); });
  {
    let q = 0;
    const band = () => {
      if (held) { const r = held.getBoundingClientRect(); /* a held thing was tapped, so it is drawn already */ if (!r.width || r.bottom < 0 || r.top > innerHeight) attend(held, false); }
      if (!touch) return;
      const mid = innerHeight / 2; let best = null, bd = innerHeight * .22; const near = new Map();
      for (const a of things) {
        const sec = lazyOf.get(a);
        if (sec) { if (!near.has(sec)) { const s = sec.getBoundingClientRect(); near.set(sec, s.bottom >= 0 && s.top <= innerHeight); } if (!near.get(sec)) continue; }
        const r = a.getBoundingClientRect();
        if (!r.width || r.bottom < 0 || r.top > innerHeight) continue;   // off screen, or in a shut drawer
        const d = Math.abs((r.top + r.bottom) / 2 - mid); if (d < bd) bd = d, best = a;
      }
      if (held && best && best !== held) attend(held, false);
      if (best === bandOn) return;
      if (bandOn && bandOn !== held) attend(bandOn, false);
      bandOn = best; if (best) attend(best, true, true);
    };
    // the band is worked out once the scroll has paused (120 ms), never on every frame of it: it asks every thing where it is, and a phone
    // with no graphics chip spends that time on the scroll's own frames
    const later = () => { clearTimeout(q); q = setTimeout(band, 120); };
    addEventListener('scroll', later, { passive: true }); addEventListener('resize', later); if (touch) setTimeout(later, 400);
  }

  // the live drawings: the module loads the first time one comes near the screen, then wakes each as it does
  const lives = wall.querySelectorAll('[data-art]');
  if (!lives.length || !('IntersectionObserver' in window)) return;
  let mod = null;
  const io = new IntersectionObserver((es) => {
    const near = es.filter((e) => e.isIntersecting).map((e) => e.target);
    if (!near.length) return;
    near.forEach((li) => io.unobserve(li));
    (mod ||= again(() => import('./live.js'))).then((m) => Promise.all(near.map((li) => m.wake(li, (a, fn) => { hooks.set(a, fn); if (a.classList.contains('on')) fn(true, a.wallBand === true); }))))
      .catch((e) => console.warn('wall: live drawings did not load', e));
  }, { rootMargin: '200px' });
  // not with the first frame: after the page's load, when the browser is idle. A drawing in a section drawn only near the
  // screen is watched once its section is near (watching it sooner would draw the section)
  const go = () => {
    const later = new Map();
    lives.forEach((li) => { const sec = li.closest(LAZY); if (!sec) io.observe(li); else { if (!later.has(sec)) later.set(sec, []); later.get(sec).push(li); } });
    if (!later.size) return;
    const so = new IntersectionObserver((es) => es.forEach((e) => { if (!e.isIntersecting) return; so.unobserve(e.target); later.get(e.target).forEach((li) => io.observe(li)); }), { rootMargin: '200px' });
    later.forEach((_, sec) => so.observe(sec));
  };
  const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(go, { timeout: 2000 }) : setTimeout(go, 200));
  if (document.readyState === 'complete') idle(); else addEventListener('load', idle, { once: true });
}
