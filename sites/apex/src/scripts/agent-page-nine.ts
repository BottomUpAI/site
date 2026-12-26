// The script of the nine other agents' pages (NinePage.astro). Like agent-page.ts: it fetches the feeds
// the page's instruments read, waits for all of them to settle, then draws every block at once. A feed
// that fails or is not shaped is simply missing: nothing is thrown or logged, and what it feeds stays
// "not reported", as the static page has it. Only evenhand's hero has a reading (its questions this
// week); every other hero is the static picture and is never redrawn, so the other pictures are not
// loaded here.
import { composeNine, heroReadingOf, NINE_FEED_OF, type NineSpec, readAllNine } from "../lib/agent-page-nine.ts";
import type { FeedName, Snaps } from "../lib/agent-page-readings.ts";
import { load } from "./render.ts";

const root = document.getElementById("agent-page");
const spec = parseSpec(root?.getAttribute("data-spec"));

function parseSpec(raw: string | null | undefined): NineSpec | undefined {
  try {
    const v = JSON.parse(raw ?? "") as NineSpec;
    return typeof v.handle === "string" && Array.isArray(v.instruments) ? v : undefined;
  } catch {
    return undefined;
  }
}

/** Puts the composed markup into the page's slots. The markup is built by the kit's pure functions, which escape every dynamic value. */
export async function draw(doc: Document, s: NineSpec, snaps: Snaps, now: Date): Promise<void> {
  const rs = readAllNine(s, snaps, now);
  const c = composeNine(s, rs, now);
  const put = (id: string, html: string) => {
    const el = doc.getElementById(id);
    if (el) el.innerHTML = html;
  };
  if (s.handle === "evenhand" && s.heroInstrument) {
    const [{ evenhand }, { renderHero }] = await Promise.all([import("@bottomuplabs/ui/agents/heroes/evenhand"), import("@bottomuplabs/ui/agents/heroes/common")]);
    put("ap-hero", renderHero(evenhand, heroReadingOf(s, rs)));
  }
  // a reading that was waiting for the feed and has arrived is no longer "not live yet": its line goes, and the fold with its last line
  const fold = doc.querySelector(".notlive");
  for (const li of Array.from(fold?.querySelectorAll("li[data-reading]") ?? [])) if (rs[li.getAttribute("data-reading") ?? ""]?.state === "ok") li.remove();
  if (fold && fold.querySelector("li") === null) fold.remove();
  for (const [id, html] of [["ap-a", c.a], ["ap-b", c.b], ["ap-foot", c.foot], ["ap-asof", c.asof]] as const) put(id, html);
}

if (root && spec) {
  const feeds = [...new Set(spec.instruments.flatMap((i) => (NINE_FEED_OF[i.metric] ? [NINE_FEED_OF[i.metric]!] : [])))] as FeedName[];
  if (feeds.length > 0) {
    Promise.all(feeds.map((feed) => load(feed, fetch, 5000, (_feed, v) => v, [1000]).catch(() => undefined)))
      .then((got) => draw(document, spec, Object.fromEntries(feeds.map((f, i) => [f, got[i]])), new Date()))
      .catch(() => undefined);
  }
}
