// What the council page's script (council.ts) draws from the live snapshots into the page's empty slots
// (src/council/pages/index.astro). Pure DOM work on the document it is given, so happy-dom can test it.
//
// Only three of the five feeds are read: activity, council and incidents. Each panel is drawn by a part of the agents' language
// (packages/ui/src/agents) from a reading that src/lib/agent-readings.ts makes from a feed: a part returns a string with every
// value escaped, which is parsed into the slot (never set as HTML from data), and its marks that carry `data-card` become
// focusable marks with a hover card (enhance). Nothing is drawn that no feed holds, and a panel whose data is missing hides
// itself and says nothing (a missing day or hour is never a zero). Times are New York times, whatever the reader's zone.
// Staleness is the home page's: STALE_MINUTES. A stale part says so and fades (never its text). The page says its source and
// time once, under the sheet.
import { almanac, asOf as asOfLine } from "@bottomuplabs/ui/agents/parts";
import { bigFigure, flow, hall, incidents, LANE_STEP, lanes, ledger, MARK, onWatch, packRows, turnLog } from "@bottomuplabs/ui/agents/council-parts";
import { defs } from "@bottomuplabs/ui/agents/defs";
import { type Feed, isStale } from "@bottomuplabs/ui/live/core";
import { fill, isObj, isTime, type Loose, nextCardId } from "./render.ts";
import { settleRoving } from "./roving.ts";
import { incidentsReadings, nowReadings, officesReading, queueReadings, todayReadings } from "../lib/agent-readings.ts";

export { along, dayFraction, dayWindow, fiveMinutes, incidentSpan, MAX_SPAN_DAYS, todaysTurns } from "../lib/agent-readings.ts";

/** The feeds this page reads. */
export const COUNCIL_FEEDS = ["council", "activity", "incidents"] as const satisfies readonly Feed[];
export type CouncilFeed = (typeof COUNCIL_FEEDS)[number];

/** The snapshot if it is a snapshot of `feed` at all (version, feed, time).
 *  Unlike home's `shaped`, a missing list is not a reason to drop the rest:
 *  each panel reads only what it needs, and a field it can't read hides it. */
export function shapedLoose(feed: Feed, value: unknown): Loose | undefined {
  return isObj(value) && value.version === 1 && value.feed === feed && isTime(value.at) ? value : undefined;
}

function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = doc.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function setVar(node: HTMLElement, name: string, value: string) {
  node.style.setProperty(name, value);
}

// --- the parts: strings in, marks out -----------------------------------------------------------------------------

/** Parses a part's markup (every dynamic value in it is escaped by the part) into nodes. */
function parse(doc: Document, html: string): Node[] {
  return [...doc.createRange().createContextualFragment(html).childNodes];
}

/** Turns what a part marked with `data-card` into a mark and its card: focusable (the row's tab stop is set by roving.ts), named,
 *  described by a card that sits beside it. `data-x` is the mark's place along its row. */
export function enhance(doc: Document, root: ParentNode): void {
  for (const m of root.querySelectorAll<HTMLElement>("[data-card]")) {
    const said = m.getAttribute("data-card")!;
    const card = el(doc, "span", "card", said);
    card.setAttribute("role", "tooltip");
    card.id = nextCardId();
    m.classList.add("m");
    if (m.closest('.part[data-state="stale"]')) m.setAttribute("data-stale", "");
    m.setAttribute("tabindex", "-1");
    if (!m.hasAttribute("role") && m.tagName !== "A") m.setAttribute("role", "img");
    m.setAttribute("aria-label", m.getAttribute("data-name") ?? said);
    m.setAttribute("aria-describedby", card.id);
    const x = m.getAttribute("data-x");
    if (x !== null) {
      setVar(m, "--x", x);
      setVar(card, "--x", x);
    }
    const r = m.getAttribute("data-r");
    if (r !== null) setVar(m, "--r", r);
    m.removeAttribute("data-card");
    m.removeAttribute("data-name");
    m.after(card);
  }
}

/** Fills a slot with a part's markup. */
function put(doc: Document, slot: string, html: string | undefined): void {
  if (html === undefined) return fill(doc, slot, []);
  const nodes = parse(doc, html);
  for (const n of nodes) if (n instanceof doc.defaultView!.Element) enhance(doc, n);
  fill(doc, slot, nodes);
}

// --- now: who is working, and the last 24 hours ---------------------------

function drawNow(doc: Document, s: Loose | undefined, now: Date): string | undefined {
  const r = nowReadings(s, now);
  put(doc, "c-big", r.big && bigFigure(r.big));
  put(doc, "c-hall", r.hall && hall(r.hall, { agent: "house", caption: "Window height: most agents at once that hour. Hatched: not reported." + (r.hall["lamp"] ? " Lamp: this hour, so far." : "") }));
  put(doc, "c-onwatch", r.onwatch && onWatch(r.onwatch));
  return r.at;
}

// --- today: the watch bill and the log -------------------------------------------------------------------

function drawToday(doc: Document, s: Loose | undefined, now: Date): string | undefined {
  const r = todayReadings(s, now);
  put(doc, "c-lanes", r.lanes && lanes(r.lanes));
  put(doc, "c-checks", r.checks && onWatch(r.checks, { lead: "checks" }));
  put(doc, "c-list", r.turns && turnLog(r.turns));
  return r.at;
}

// --- offices: a day at a time, in weeks ------------------------------------------------------------------

function drawOffices(doc: Document, s: Loose | undefined, now: Date): string | undefined {
  const r = officesReading(s, now);
  put(doc, "c-almanac", r.reading && almanac(r.reading, { title: "Actions a day", unit: "actions" }));
  return r.at;
}

// --- queue: by office, and by day ----------------------------------------------------------------------------

function drawQueue(doc: Document, s: Loose | undefined, now: Date): string | undefined {
  const r = queueReadings(s, now);
  put(doc, "c-bars", r.ledger && ledger(r.ledger, { agent: "house" }));
  put(doc, "c-flow", r.flow && flow(r.flow, { agent: "house" }));
  return r.at;
}

// --- incidents: the log -----------------------------------------------------------------------------------

function drawIncidents(doc: Document, s: Loose | undefined, now: Date): string | undefined {
  const r = incidentsReadings(s, now);
  put(doc, "c-counts", r.counts && onWatch(r.counts, { lead: "log" }));
  put(doc, "c-strips", r.log && incidents(r.log, { agent: "house" }));
  return r.at;
}

// --- the watch bill, packed by pixels ----------------------------------------------------------------------

/** Packs each lane's marks into sub-rows by their real pixel distance (never closer than a mark's width), then sets the lane's height, each
 *  diamond's place and each mark's row. Run after drawing and on every resize. A lane whose box has no width yet (not laid out) keeps the
 *  part's own packing. */
export function layoutLanes(doc: Document): void {
  for (const box of doc.querySelectorAll<HTMLElement>(".lanebox")) {
    const width = box.clientWidth;
    const marks = [...box.querySelectorAll<HTMLElement>(":scope > .tm")];
    const lane = box.querySelector(".lane");
    if (width <= 0 || marks.length === 0 || !lane) continue;
    const rows = packRows(marks.map((m) => Number(m.style.getPropertyValue("--x")) * width), MARK + 1);
    const diamonds = [...lane.querySelectorAll(":scope > .dz")];
    marks.forEach((m, i) => {
      m.style.setProperty("--r", String(rows[i]));
      diamonds[i]?.setAttribute("y", String(13 + rows[i]! * LANE_STEP));
    });
    lane.setAttribute("height", String(26 + (Math.max(...rows) || 0) * LANE_STEP));
  }
}

// --- the page ---------------------------------------------------------------

/** Draws the page from the snapshots it was given (any may be undefined),
 *  all at once, so panels never shift each other while feeds arrive. */
export function drawCouncilPage(doc: Document, snaps: Partial<Record<CouncilFeed, unknown>>, now: Date): void {
  const council = shapedLoose("council", snaps.council);
  const activity = shapedLoose("activity", snaps.activity);
  const incFeed = shapedLoose("incidents", snaps.incidents);

  // Each panel's own reading time (now.at, queue.at, the snapshot's), its source, and the slots it fills.
  const drawn: [string | undefined, string, string[]][] = [
    [drawNow(doc, activity, now), "agent counter", ["c-big", "c-hall", "c-onwatch"]],
    [drawToday(doc, council, now), "office runner", ["c-lanes", "c-checks", "c-list"]],
    [drawOffices(doc, council, now), "office runner", ["c-almanac"]],
    [drawQueue(doc, activity, now), "agent counter", ["c-bars", "c-flow"]],
    [drawIncidents(doc, incFeed, now), "incident log", ["c-counts", "c-strips"]],
  ];
  for (const panel of doc.querySelectorAll<HTMLElement>("section.panel")) {
    panel.hidden = panel.querySelector("[data-slot]:not([hidden])") === null;
  }

  // The one source-and-time line of the page, once, under the sheet: the oldest time among the readings that actually drew (so it is
  // never fresher than any mark it speaks for), and only the sources of those.
  const shown = drawn.filter(([at, , slots]) => at !== undefined && isTime(at) && slots.some((id) => doc.getElementById(id)?.hidden === false));
  const oldest = shown.map(([at]) => at!).sort((a, b) => Date.parse(a) - Date.parse(b))[0];
  const shownAny = [...doc.querySelectorAll("section.panel")].some((p) => !p.hasAttribute("hidden"));
  if (oldest !== undefined && shownAny) {
    const sources = ["agent counter", "office runner", "incident log"].filter((name) => shown.some(([, source]) => source === name));
    put(doc, "c-asof", asOfLine({ at: [oldest], sources, now: now.getTime(), stale: isStale(oldest, now) }));
  } else if (!shownAny) {
    // Nothing drawn at all (every feed down or unreadable): the page keeps its title and says so plainly, once.
    const p = el(doc, "p", "asof", "No readings yet.");
    fill(doc, "c-asof", [p]);
  } else fill(doc, "c-asof", []);
  const defsSlot = doc.getElementById("c-defs");
  if (defsSlot && defsSlot.childElementCount === 0) defsSlot.append(...parse(doc, defs("house")));
  layoutLanes(doc);
  settleRoving(doc);
}
