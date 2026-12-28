// stumble.js: the lantern on the Builds wall. A lamplighter's lantern on a bracket; press it and it swings, the light climbs,
// and you are sent through one door of the wall that opens on something. Pure parts here (tested in tests/unit/wall-stumble.test.ts);
// the page's script is stumble-run.js.

/** Only doors that open on something: an https link to a page anyone can read. A thing that links nowhere (the tide gauge) or
 *  is an app by invitation (it would open on a sign-in) is not a door; the wall's own page is not one either. */
export function doorsOf(things, here = '') {
  const out = [];
  for (const t of Array.isArray(things) ? things : []) {
    if (!t || typeof t !== 'object' || typeof t.url !== 'string') continue;
    let u; try { u = new URL(t.url); } catch { continue; }
    if (u.protocol !== 'https:') continue;
    if (t.facts && t.facts.app === true) continue;
    if (u.href === here) continue;
    if (!out.includes(u.href)) out.push(u.href);
  }
  return out;
}

/** One door, chosen by `rnd` (a function giving [0, 1)); never `last` while another is left. */
export function pick(doors, rnd = Math.random, last = '') {
  const from = doors.length > 1 ? doors.filter((d) => d !== last) : doors;
  if (!from.length) return null;
  const i = Math.min(from.length - 1, Math.floor(rnd() * from.length));
  return from[i];
}
