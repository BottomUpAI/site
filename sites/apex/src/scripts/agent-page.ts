// The agent page's one script: it fetches the feeds the page's instruments read,
// waits for all of them to settle, then draws every block at once (as council.ts
// does), so no block shifts another while a feed is late. A feed that fails, is
// slow or is not shaped is simply missing: nothing is thrown or logged, and what
// it feeds stays "not reported", as the static page has it.
import { compose, type PageSpec, readAll } from "../lib/agent-page-compose.ts";
import { FEED_OF, type FeedName, type Snaps } from "../lib/agent-page-readings.ts";
import { load } from "./render.ts";

const root = document.getElementById("agent-page");
const spec = parseSpec(root?.getAttribute("data-spec"));

function parseSpec(raw: string | null | undefined): PageSpec | undefined {
  try {
    const v = JSON.parse(raw ?? "") as PageSpec;
    return typeof v.handle === "string" && Array.isArray(v.instruments) ? v : undefined;
  } catch {
    return undefined;
  }
}

/** Puts the composed markup into the page's slots. The markup is built by the kit's pure functions, which escape every dynamic value. */
export function draw(doc: Document, s: PageSpec, snaps: Snaps, now: Date): void {
  const rs = readAll(s, snaps, now);
  const c = compose(s, rs, now);
  // a reading that was waiting for the feed and has arrived is no longer "not live yet"
  const fold = doc.querySelector(".notlive");
  for (const li of Array.from(fold?.querySelectorAll("li[data-reading]") ?? [])) if (rs[li.getAttribute("data-reading") ?? ""]?.state === "ok") li.remove();
  if (fold && fold.querySelector("li") === null) fold.remove();
  for (const [id, html] of [["ap-hero", c.hero], ["ap-a", c.a], ["ap-b", c.b], ["ap-foot", c.foot], ["ap-asof", c.asof]] as const) {
    const el = doc.getElementById(id);
    if (el) el.innerHTML = html;
  }
  // the feeds have settled: a hero still not reported may now fold its empty reading column (agent-page.css)
  doc.getElementById("ap-hero")?.setAttribute("data-drawn", "");
}

if (root && spec) {
  const feeds = [...new Set(spec.instruments.flatMap((i) => (FEED_OF[i.metric] ? [FEED_OF[i.metric]!] : [])))] as FeedName[];
  Promise.all(feeds.map((feed) => load(feed, fetch, 5000, (_feed, v) => v).catch(() => undefined)))
    .then((got) => draw(document, spec, Object.fromEntries(feeds.map((f, i) => [f, got[i]])), new Date()))
    .catch(() => undefined);
}
