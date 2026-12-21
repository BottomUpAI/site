// Home's one script: it hides his line once its day is over, then fetches the
// four live snapshots at once and draws each as it arrives (render.ts). A
// feed that fails leaves its slots empty and hidden; nothing is ever thrown
// or logged, so a house outage never breaks the page.
import { FEEDS } from "@bottomuplabs/ui/live/core";
import { hideStaleLine, load, RENDER } from "./render.ts";

hideStaleLine(document, new Date());
for (const feed of FEEDS) {
  load(feed)
    .then((snap) => {
      if (snap !== undefined) RENDER[feed](document, snap, new Date());
    })
    .catch(() => undefined);
}
