// Home's one script: it hides his line if its day is over (judged at load),
// then fetches the four live snapshots (the day's own feed is for other readers; this page draws none of it) at once and draws each as it arrives
// (render.ts). A feed that fails leaves its slots empty and hidden; nothing is
// ever thrown or logged, so a house outage never breaks the page.
import { FEEDS, HOME_ZONE, todayIn } from "@bottomuplabs/ui/live/core";
import { load, RENDER, settleAgents } from "./render.ts";
import { showsOn } from "../lib/correction-age.ts";
import { enableRoving, watchRoving } from "./roving.ts";

// A correction older than a week is gone from a page that was built before it aged (the build leaves it out itself).
const corrected = document.querySelector<HTMLElement>(".corrected");
if (corrected && !showsOn(corrected.dataset["date"] ?? "", todayIn(HOME_ZONE, new Date()))) corrected.remove();

// The four fetches start, and their drawing is hooked up, before the setup below: whatever it does (or fails to do), no slot goes unasked. A draw runs
// only after this script has run to its end (a promise's callback never runs inside it), so the setup is always done first.
const snaps: Partial<Record<string, unknown>> = {};
// The chart room's ship (HomeStage.astro, only in a build with LOOK=chart) has its own chunk, loaded only when the page has the scene.
const scene = __CHART__ && document.getElementById("scene") ? import("./scene.ts") : undefined;
const paint = () => scene?.then((m) => m.paintFeeds(document, snaps, new Date())).catch(() => undefined);
// The plaques and the wake wait for the feeds, but not for the slowest one for as long as its retries take: at six seconds they are drawn with what has come (and again with each feed that comes after, and when all have).
let late = false;
const early = setTimeout(() => ((late = true), paint()), 6000);
Promise.all(
  FEEDS.filter((feed) => feed !== "today").map((feed) =>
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
scene?.then((m) => m.startScene(document, window, () => snaps)).catch(() => undefined);
