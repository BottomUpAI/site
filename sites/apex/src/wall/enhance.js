// enhance.js: the builds wall's script, small and deferred (the page works without it: every link is in the markup and
// waking is CSS). From the prototype's wall.js, it adds only what CSS cannot do:
//   - touch: a finger has no hover, so the first tap on a thing wakes it and a second opens it (always two taps, even when
//     the middle band has already woken it); a tap elsewhere sleeps it. A click or Enter opens at once.
//   - on a touch screen, of the things on screen, the one nearest the middle (inside the middle band) wakes
//   - the live drawings (live.js), loaded only once a drawing that has one comes near the screen
const wall = document.querySelector('[data-wall]');
if (wall) start(wall);

function start(wall) {
  const touch = matchMedia('(hover: none)').matches;
  const hooks = new WeakMap();               // thing -> attend(on), from a live drawing once it has woken
  let held = null, bandOn = null, lastPT = '';
  const attend = (a, on) => {
    if (a.classList.contains('on') === on) return;
    a.classList.toggle('on', on);
    if (!on) { a.wallArmed = false; if (held === a) held = null; if (bandOn === a) bandOn = null; }
    const h = hooks.get(a); if (h) try { h(on); } catch (e) { console.warn(e); }
  };
  const things = [...wall.querySelectorAll('.thing')];
  for (const a of things) {
    a.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') attend(a, true); });
    a.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') attend(a, false); });
    a.addEventListener('focus', () => attend(a, true));
    a.addEventListener('blur', () => attend(a, false));
    a.addEventListener('click', (e) => {
      if (lastPT !== 'touch' || e.detail === 0 || a.wallArmed) return;   // a mouse, Enter, or the second tap: the link opens
      e.preventDefault();
      if (held && held !== a) attend(held, false);
      if (bandOn && bandOn !== a) attend(bandOn, false);
      attend(a, true); a.wallArmed = true; held = a;
    });
  }
  addEventListener('pointerdown', (e) => { lastPT = e.pointerType; if (held && !held.contains(e.target)) attend(held, false); }, true);

  if (touch) {
    let q = 0;
    const band = () => {
      q = 0; const mid = innerHeight / 2; let best = null, bd = innerHeight * .22;
      for (const a of things) {
        const r = a.getBoundingClientRect();
        if (!r.width || r.bottom < 0 || r.top > innerHeight) continue;   // off screen, or in a shut drawer
        const d = Math.abs((r.top + r.bottom) / 2 - mid); if (d < bd) bd = d, best = a;
      }
      if (best === bandOn) return;
      if (bandOn && bandOn !== held) attend(bandOn, false);
      bandOn = best; if (best) attend(best, true);
    };
    const later = () => { if (!q) q = requestAnimationFrame(band); };
    addEventListener('scroll', later, { passive: true }); addEventListener('resize', later); setTimeout(later, 400);
  }

  // the live drawings: the module loads the first time one comes near the screen, then wakes each as it does
  const lives = wall.querySelectorAll('[data-art]');
  if (!lives.length || !('IntersectionObserver' in window)) return;
  let mod = null;
  const io = new IntersectionObserver((es) => {
    const near = es.filter((e) => e.isIntersecting).map((e) => e.target);
    if (!near.length) return;
    near.forEach((li) => io.unobserve(li));
    (mod ||= import('./live.js')).then((m) => Promise.all(near.map((li) => m.wake(li, (a, fn) => { hooks.set(a, fn); if (a.classList.contains('on')) fn(true); }))))
      .catch((e) => console.warn('wall: live drawings did not load', e));
  }, { rootMargin: '200px' });
  lives.forEach((li) => io.observe(li));
}
