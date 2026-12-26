// Home's one script: it hides his line if its day is over (judged at load),
// then fetches the five live snapshots at once and draws each as it arrives
// (render.ts). A feed that fails leaves its slots empty and hidden; nothing is
// ever thrown or logged, so a house outage never breaks the page.
import { FEEDS } from "@bottomuplabs/ui/live/core";
import { hideStaleLine, load, RENDER, settleAgents } from "./render.ts";
import { openStage } from "./opening.ts";
import { enableRoving, watchRoving } from "./roving.ts";

// The five fetches start, and their drawing is hooked up, before the setup below: whatever it does (or fails to do), no slot goes unasked. A draw runs
// only after this script has run to its end (a promise's callback never runs inside it), so the setup is always done first.
// The chart room's stage opens by itself, as soon as this script runs (opening.ts); a build without it drops the call.
if (__CHART__) {
  try {
    openStage(document, window);
  } catch {
    document.getElementById("stage")?.classList.add("now", "dressed", "draped", "hung", "up"); // whatever went wrong, the stage is whole
  }
}
const snaps: Partial<Record<string, unknown>> = {};
// The chart room's ship (HomeStage.astro, only in a build with LOOK=chart) has its own chunk, loaded only when the page has the scene.
const scene = __CHART__ && document.getElementById("scene") ? import("./scene.ts") : undefined;
const paint = () => scene?.then((m) => m.paintFeeds(document, snaps, new Date())).catch(() => undefined);
// The plaques and the wake wait for the feeds, but not for the slowest one for as long as its retries take: at six seconds they are drawn with what has come (and again with each feed that comes after, and when all have).
let late = false;
const early = setTimeout(() => ((late = true), paint()), 6000);
Promise.all(
  FEEDS.map((feed) =>
    load(feed)
      .then((snap) => {
        if (snap !== undefined) {
          snaps[feed] = snap;
          RENDER[feed](document, snap, new Date());
          if (late) paint(); // the early draw called this feed "not reported"
        }
      })
      .catch(() => undefined),
  ),
).then(() => {
  clearTimeout(early);
  settleAgents(document);
  paint();
});

// Each live slot is one row of marks with one Tab stop (roving.ts); render.ts
// settles a row each time it draws it, and a resize settles them all again.
enableRoving(document);
watchRoving(document);
hideStaleLine(document, new Date());
scene?.then((m) => m.startScene(document, window, () => snaps)).catch(() => undefined);
