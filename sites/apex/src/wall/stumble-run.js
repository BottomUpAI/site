// stumble-run.js: wakes the lantern (markup in src/components/Lantern.astro). Without script there is no lantern and the wall
// reads as before. Pressing it, by hand, finger or keyboard, swings it (CSS) and, after the swing, goes through the chosen door.
// With reduced motion there is no swing: the door opens at once.
import { pick } from './stumble.js';

const KEY = 'wall-stumble-last';
const SWING_MS = 1100;

const lamp = document.querySelector('[data-stumble]');
if (lamp) {
  let doors = [];
  try { doors = JSON.parse(lamp.getAttribute('data-doors') || '[]').filter((d) => typeof d === 'string'); } catch { doors = []; }
  const here = location.href;
  doors = doors.filter((d) => d !== here);
  if (doors.length) {
    lamp.removeAttribute('data-asleep');
    const btn = lamp.querySelector('button');
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    let last = ''; try { last = sessionStorage.getItem(KEY) || ''; } catch { /* private mode: no memory of the last door */ }
    let busy = false;
    btn.addEventListener('click', () => {
      if (busy) return;
      const door = pick(doors, Math.random, last);
      if (!door) return;
      busy = true;
      try { sessionStorage.setItem(KEY, door); } catch { /* ignored */ }
      if (still.matches) { location.assign(door); return; }
      lamp.classList.add('going');
      setTimeout(() => location.assign(door), SWING_MS);
    });
    // coming back by the browser's back button: the lantern hangs still again
    addEventListener('pageshow', () => { busy = false; lamp.classList.remove('going'); try { last = sessionStorage.getItem(KEY) || ''; } catch { /* ignored */ } });
  }
}
