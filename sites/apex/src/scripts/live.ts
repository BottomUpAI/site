// Home's one script: it hides his line if its day is over (judged at load),
// then fetches the five live snapshots at once and draws each as it arrives
// (render.ts). A feed that fails leaves its slots empty and hidden; nothing is
// ever thrown or logged, so a house outage never breaks the page.
import { FEEDS } from "@bottomuplabs/ui/live/core";
import { hideStaleLine, load, RENDER, settleAgents } from "./render.ts";
import { enableRoving, watchRoving } from "./roving.ts";

// Each live slot is one row of marks with one Tab stop (roving.ts); render.ts
// settles a row each time it draws it, and a resize settles them all again.
enableRoving(document);
watchRoving(document);
hideStaleLine(document, new Date());
Promise.all(
  FEEDS.map((feed) =>
    load(feed)
      .then((snap) => {
        if (snap !== undefined) RENDER[feed](document, snap, new Date());
      })
      .catch(() => undefined),
  ),
).then(() => settleAgents(document));
