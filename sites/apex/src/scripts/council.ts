// The council page's one script: it fetches the three feeds it draws
// (activity, council, incidents), waits for all of them to settle, and draws
// every panel at once (council-render.ts), so no panel shifts another while a
// feed is late. A feed that fails, is slow or isn't shaped is simply missing:
// nothing is thrown or logged, and its panels stay empty and hidden.
import { COUNCIL_FEEDS, drawCouncilPage, layoutLanes, shapedLoose } from "./council-render.ts";
import { load } from "./render.ts";
import { lightDeck } from "./council-deck.ts";
import { enableRoving, watchRoving } from "./roving.ts";

enableRoving(document);
Promise.all(COUNCIL_FEEDS.map((feed) => load(feed, fetch, 5000, shapedLoose, [1000]).catch(() => undefined)))
  .then((snaps) => {
    const by = Object.fromEntries(COUNCIL_FEEDS.map((feed, i) => [feed, snaps[i]]));
    drawCouncilPage(document, by, new Date());
    if (__CHART__) lightDeck(document, by, new Date());
    watchRoving(document, 80, () => layoutLanes(document));
  })
  .catch(() => undefined);
