// The feeds the pictures and the checks use: the council's three feeds (full set), the systems and
// today feeds of the pictures set, and the three counts Postern and Akmon read (fixture values).
import { councilSnapshots, snapshots } from "../../sites/apex/tests/e2e/live-fixtures.ts";
export function fullSnaps(now) {
  const s = { ...snapshots(now, "pictures"), ...councilSnapshots(now) };
  const act = structuredClone(s.activity);
  act.counts = { at: act.at, waiting: 2, builds: { used: 3, limit: 5 }, questions: 1 };
  s.activity = act;
  return s;
}
export async function serveFull(page, now, snaps = fullSnaps(now)) {
  await page.route("**/live/v1/*.json", (r) => {
    const f = /\/live\/v1\/([a-z]+)\.json$/.exec(new URL(r.request().url()).pathname)?.[1] ?? "";
    return snaps[f] === undefined ? r.fulfill({ status: 404 }) : r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(snaps[f]) });
  });
}
