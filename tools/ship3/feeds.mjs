// The feeds the pictures and the checks use: the council's three feeds (full set), the systems and
// today feeds of the pictures set, and the three counts Postern and Akmon read (fixture values).
import { councilSnapshots, snapshots } from "../../sites/apex/tests/e2e/live-fixtures.ts";
export function fullSnaps(now) {
  const s = { ...snapshots(now, "pictures"), ...councilSnapshots(now) };
  const act = structuredClone(s.activity);
  act.counts = { at: act.at, waiting: 2, builds: { used: 3, limit: 5 }, questions: 1 };
  s.activity = act;
  return later(s, now);
}
export async function serveFull(page, now, snaps = fullSnaps(now)) {
  await page.route("**/live/v1/*.json", (r) => {
    const f = /\/live\/v1\/([a-z]+)\.json$/.exec(new URL(r.request().url()).pathname)?.[1] ?? "";
    return snaps[f] === undefined ? r.fulfill({ status: 404 }) : r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(snaps[f]) });
  });
}

// The fixtures are written for 09:10 in New York. For a clock later in the day, move every instant
// by whole hours (hours of the wake stay on their boundaries) so the readings are minutes old, not hours.
function later(v, now) {
  const base = new Date(`${now.toISOString().slice(0, 10)}T14:10:00Z`);
  const delta = Math.max(0, Math.floor((now - base) / 3_600_000)) * 3_600_000;
  if (!delta) return v;
  const go = (x) => typeof x === "string" && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(x) ? new Date(Date.parse(x) + delta).toISOString()
    : Array.isArray(x) ? x.map(go) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, go(y)])) : x;
  return go(v);
}
