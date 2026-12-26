// What the live script (live.ts) draws from each snapshot into home's slots
// (LiveSlots.astro). Pure DOM work on the document it is given, so happy-dom
// can test it.
//
// The house's publisher validates every snapshot before it is published, so the
// page doesn't carry the validator (Ruling 21). It checks only the shape it
// draws: the file's version, feed and time, and each item's fields before the
// item is drawn. A file that fails is treated as missing (its slots stay
// empty), and an item that fails is skipped. Snapshot text reaches the page
// only through textContent and attributes, never as markup.
//
// Nothing drawn here is a caption: each figure is a mark, and its value, time
// and source are in the mark's card, shown on hover or focus. Times are New
// York times (Ruling 9), whatever the reader's time zone.
import { CHECKS, type Feed, HOME_ZONE, isAllowedHost, isStale, LIGHT_IDS, type LightId, OFFICES, ROLES, todayIn } from "@bottomuplabs/ui/live/core";
import { asOfLine, figure, sentence, span, type TurnReading } from "../lib/home-readings.ts";
import { keepPosition } from "./roving.ts";

/** Every field the page reads, from any feed; none is trusted until checked. */
export type Loose = Partial<
  Record<
    "version" | "feed" | "at" | "date" | "source" | "items" | "cards" | "notebook" | "today" | "days" | "lights" | "open" | "closed" | "now" | "hours" | "queue" | "missing",
    unknown
  >
>;
export type Item = Partial<Record<"title" | "done" | "value" | "of" | "at" | "source" | "id" | "state" | "spark" | "by" | "summary" | "check" | "date" | "count" | "offices" | "opened" | "closed" | "postmortem" | "total" | "roles" | "peak" | "runs" | "partial" | "open" | "held" | "finished" | "filed", unknown>>;

export const isObj = (v: unknown): v is Loose & Item => typeof v === "object" && v !== null && !Array.isArray(v);
export const isStr = (v: unknown): v is string => typeof v === "string";
export const isInt = (v: unknown): v is number => Number.isSafeInteger(v);
/** A real calendar date, "YYYY-MM-DD": 2026-02-30 and 2026-99-99 are not (the date must survive a round trip through the calendar). */
export const isDate = (v: unknown): v is string => {
  if (!isStr(v) || !/^\d{4}-\d\d-\d\d$/.test(v)) return false;
  const [y, m, d] = v.split("-").map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};
/** A count the contract allows: an integer from 0 to 100000. Anything else is unreadable. */
export const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 100_000;
export const isTime = (v: unknown): v is string => isStr(v) && /^\d{4}-\d\d-\d\dT/.test(v) && !Number.isNaN(Date.parse(v));
export const isCheck = (v: unknown): v is string => isStr(v) && (CHECKS as readonly string[]).includes(v);
export const isOffice = (v: unknown): v is string => (OFFICES as readonly unknown[]).includes(v);

const NEEDS: Record<Feed, (s: Loose) => boolean> = {
  today: (s) => isStr(s.date) && Array.isArray(s.items),
  council: (s) => Array.isArray(s.today) && Array.isArray(s.days),
  systems: (s) => Array.isArray(s.lights),
  incidents: (s) => isCount(s.open) && isCount(s.closed) && Array.isArray(s.items),
  activity: (s) => Array.isArray(s.hours) && Array.isArray(s.days),
};

/** The snapshot, if it has the shape this page draws from; else undefined. */
export function shaped(feed: Feed, value: unknown): Loose | undefined {
  return isObj(value) && value.version === 1 && value.feed === feed && isTime(value.at) && NEEDS[feed](value) ? value : undefined;
}

/** Waits, in ms, before each retry of a feed that did not arrive. */
export const RETRY_AFTER = [1000, 2000];

/** Fetches /live/v1/<feed>.json. Anything wrong (a failed or slow fetch, a
 *  status other than 200, a body that isn't JSON, a file without the shape
 *  above) gives undefined, and nothing is logged. A fetch that fails or takes
 *  over `timeoutMs` (a retry waits twice as long: a slow link gets there in the end), or a 5xx, is tried again after each of `retryAfter`: one
 *  dropped request on a phone's network must not leave the slot empty for the
 *  visit. A 404 or a bad body is the house's answer, and is not asked twice. */
export async function load(feed: Feed, fetcher: typeof fetch = fetch, timeoutMs = 5000, shape: (feed: Feed, value: unknown) => unknown = shaped, retryAfter: readonly number[] = RETRY_AFTER): Promise<unknown | undefined> {
  for (let i = 0; ; i++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs * Math.min(i + 1, 2));
    try {
      const res = await fetcher(`/live/v1/${feed}.json`, { cache: "no-cache", signal: ctl.signal });
      if (res.status < 500) return res.status === 200 ? shape(feed, JSON.parse(await res.text())) : undefined;
    } catch (e) {
      if (e instanceof SyntaxError) return undefined;
    } finally {
      clearTimeout(timer);
    }
    if (i >= retryAfter.length) return undefined;
    await new Promise((done) => setTimeout(done, retryAfter[i]));
  }
}

// --- Times, in New York ---------------------------------------------------

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
let hm: Intl.DateTimeFormat | undefined;

/** "Dec 21" for a "YYYY-MM-DD" date. */
export const monthDay = (date: string) => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${Number(date.slice(8, 10))}`;

/** "hh:mm" for a time today, else "Mon D hh:mm"; with `reading`, a stale
 *  reading also shows its date. */
export function clock(at: string, now: Date, reading = true): string {
  const t = new Date(at);
  hm ??= new Intl.DateTimeFormat("en-US", { timeZone: HOME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const date = todayIn(HOME_ZONE, t);
  const today = date === todayIn(HOME_ZONE, now) && !(reading && isStale(at, now));
  return today ? hm.format(t) : `${monthDay(date)} ${hm.format(t)}`;
}

/** The date `n` days before a "YYYY-MM-DD" date. */
export function daysBefore(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10);
}

// --- Marks and cards ------------------------------------------------------

let cards = 0;
/** A fresh card id (`live-n`), shared by every renderer on the page. */
export const nextCardId = () => `live-${++cards}`;

/** Gives a mark its accessible name and its card (a fresh id each). */
function describe(el: Element, card: Element, name: string, text: string): void {
  card.id = `live-${++cards}`;
  card.textContent = text;
  el.setAttribute("aria-label", name);
  el.setAttribute("aria-describedby", card.id);
}

/** A mark and its card, cloned from one of LiveSlots' templates. */
function fromTemplate(doc: Document, id: "tpl-dot" | "tpl-light"): [HTMLElement, HTMLElement] | undefined {
  const tpl = doc.getElementById(id) as HTMLTemplateElement | null;
  const frag = tpl?.content.cloneNode(true) as DocumentFragment | undefined;
  const mark = frag?.firstElementChild as HTMLElement | null | undefined;
  const card = frag?.lastElementChild as HTMLElement | null | undefined;
  return mark && card && mark !== card ? [mark, card] : undefined;
}

/** A square shaded 0–4, as the timeline's rows draw theirs; a link when `href` is given. */
function cell(doc: Document, level: number, href?: string): [HTMLElement, HTMLElement] {
  const el = doc.createElement(href === undefined ? "span" : "a");
  el.className = "cell";
  el.setAttribute("data-level", String(level));
  // Every mark is made out of the Tab order; fill() gives its row the one stop (roving.ts).
  el.setAttribute("tabindex", "-1");
  if (href === undefined) el.setAttribute("role", "img");
  else el.setAttribute("href", href);
  const card = doc.createElement("span");
  card.className = "card";
  card.setAttribute("role", "tooltip");
  return [el, card];
}

/** Shade, 0 to 4, against the busiest of `all`. */
export const level = (n: number, all: number[]) => (n <= 0 ? 0 : Math.ceil((4 * n) / Math.max(...all)));

export const stale = (els: Element[], yes: boolean) => yes && els.forEach((el) => el.setAttribute("data-stale", ""));

/** Fills a slot with its nodes and shows it, or leaves it empty and hidden.
 *  The slot is one row of marks (data-row, in LiveSlots.astro): once it shows,
 *  it is settled, so it has exactly one Tab stop however often it is redrawn,
 *  and the stop (and focus) stays at the same position in the row. */
export function fill(doc: Document, id: string, nodes: Node[]): void {
  const slot = doc.getElementById(id);
  if (!slot) return;
  // A redraw keeps the reader's place in the row (roving.ts).
  keepPosition(slot, () => {
    slot.replaceChildren(...nodes);
    slot.hidden = nodes.length === 0;
  });
}

// --- The agents' side's one source-and-time line ---------------------------

/** The agents' feeds a page has drawn, with their times, per document. */
const drawn = new WeakMap<Document, Map<string, string>>();
/** The order the sources are named in. */
const SOURCES = ["council", "activity", "systems", "incidents"];

/** Records that a feed was drawn at `at`, and says the one line for the agents'
 *  side (#agents-asof): the OLDEST time of the feeds drawn (the line must not say a fresher time than any band shows) and their names; it says
 *  "older than 20 minutes" when that oldest one is.
 *  Said once; no band carries a stamp of its own. */
function stamp(doc: Document, feed: string, at: string, now: Date): void {
  const all = drawn.get(doc) ?? new Map<string, string>();
  drawn.set(doc, all);
  all.set(feed, at);
  const oldest = [...all.values()].reduce((a, b) => (Date.parse(b) < Date.parse(a) ? b : a));
  const slot = doc.getElementById("agents-asof");
  if (!slot) return;
  slot.textContent = asOfLine(clock(oldest, now, false), SOURCES.filter((f) => all.has(f)), isStale(oldest, now));
  slot.hidden = false;
}

// --- His line -------------------------------------------------------------

/** Hides his line if its New York day is over, judged at load: a page left
 *  open past midnight keeps showing it until it is loaded again. */
export function hideStaleLine(doc: Document, now: Date): void {
  const line = doc.getElementById("line");
  if (line && line.getAttribute("data-date") !== todayIn(HOME_ZONE, now)) line.hidden = true;
}

// --- today: the day's items, the card counts, the notebook ----------------

const CARDS = [
  ["due", "cards due"],
  ["new", "new cards"],
  ["settled", "cards settled"],
] as const;

/** The day's items as dots, the card counts and the notebook. A snapshot of
 *  another day than today in New York is not drawn at all. */
export function renderToday(doc: Document, snap: unknown, now: Date): void {
  const s = shaped("today", snap);
  if (!s || s.date !== todayIn(HOME_ZONE, now)) return;
  const old = isStale(s.at as string, now);

  const dots: Node[] = [];
  for (const item of s.items as unknown[]) {
    if (!isObj(item) || !isStr(item.title) || typeof item.done !== "boolean") continue;
    const made = fromTemplate(doc, "tpl-dot");
    if (!made) break;
    const [dot, card] = made;
    describe(dot, card, item.title, `${item.title} · ${item.done ? "done" : "open"}`);
    if (item.done) dot.setAttribute("data-done", "");
    stale([dot], old);
    dots.push(dot, card);
  }
  fill(doc, "dots", dots);

  const counts: Node[] = [];
  const c = isObj(s.cards) ? (s.cards as Record<string, unknown>) : {};
  type Count = { value: number; at: string; source: string; what: string };
  const readings: Count[] = [];
  for (const [key, what] of CARDS) {
    const r = c[key];
    if (isObj(r) && isInt(r.value) && isTime(r.at) && isStr(r.source)) readings.push({ value: r.value, at: r.at, source: r.source, what });
  }
  for (const r of readings) {
    const what = r.what;
    const [el, card] = cell(doc, level(r.value, readings.map((x) => x.value)));
    describe(el, card, `${what}: ${r.value}`, `${what}: ${r.value} · ${r.source} · ${clock(r.at, now)}`);
    stale([el], isStale(r.at, now));
    counts.push(el, card);
  }
  fill(doc, "cards", counts);

  const nb = s.notebook;
  const book: Node[] = [];
  if (isObj(nb) && isStr(nb.title) && isTime(nb.at) && isStr(nb.source)) {
    const el = doc.createElement("span");
    el.className = "nb";
    el.setAttribute("tabindex", "-1");
    el.textContent = nb.title;
    const card = doc.createElement("span");
    card.className = "card";
    card.setAttribute("role", "tooltip");
    describe(el, card, nb.title, `notebook in progress · ${nb.source} · ${clock(nb.at, now, false)}`);
    stale([el], old);
    book.push(el, card);
  }
  fill(doc, "notebook", book);
}

// --- council: today's turns and the one sentence --------------------------

/** Today's council actions: the latest four as ◆ turns, newest first, and one
 *  sentence about all of today's (home-readings.ts), from the feed's own fields. */
export function renderCouncil(doc: Document, snap: unknown, now: Date): void {
  const s = shaped("council", snap);
  if (!s) return;
  const old = isStale(s.at as string, now);
  const today = todayIn(HOME_ZONE, now);

  const tpl = doc.getElementById("tpl-turn") as HTMLTemplateElement | null;
  // Today's turns, newest first; the page shows four and says one sentence about all of them.
  const mine = (s.today as unknown[])
    .flatMap((item) => (isObj(item) && isTime(item.at) && isOffice(item.by) && isStr(item.summary) && todayIn(HOME_ZONE, new Date(item.at)) === today ? [{ ...item, at: item.at, by: item.by, summary: item.summary }] : []))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const turns: Node[] = [];
  let before: string | undefined;
  for (const item of tpl ? mine.slice(0, 4) : []) {
    const turn = tpl?.content.querySelector(".turn")?.cloneNode(true) as HTMLElement | undefined;
    const rail = turn?.querySelector(":scope > .rail");
    const label = rail?.querySelector(".label");
    rail?.setAttribute("tabindex", "-1");
    const card = turn?.querySelector(":scope > .card");
    const said = turn?.querySelector(":scope > .said");
    if (!turn || !rail || !label || !card || !said) break;
    turn.setAttribute("data-by", item.by);
    if (item.by === before) turn.setAttribute("data-continues", "");
    label.textContent = `◆ ${item.by.toUpperCase()}`;
    card.id = `live-${++cards}`;
    card.textContent = `${item.by} · ${clock(item.at, now, false)}`;
    rail.setAttribute("aria-describedby", card.id);
    const p = doc.createElement("p");
    p.textContent = item.summary;
    said.replaceChildren(p);
    // The check mark, as Turn.astro makes it: a focusable image named by its
    // value. A value that isn't one of the three draws nothing.
    if (isCheck(item.check)) {
      const mark = doc.createElement("span");
      mark.className = "check-mark";
      mark.setAttribute("role", "img");
      mark.setAttribute("tabindex", "-1");
      mark.setAttribute("data-check", item.check);
      mark.setAttribute("aria-label", item.check);
      said.append(mark);
    }
    stale([turn], old);
    turns.push(turn);
    before = item.by;
  }
  fill(doc, "council-today", turns);
  const facts: TurnReading[] = mine.map((t) => ({ by: t.by, clock: clock(t.at, now, false), held: t.check === "held" }));
  const line = sentence(facts);
  const slot = doc.getElementById("council-line");
  if (slot) {
    slot.textContent = line ?? "";
    slot.hidden = line === undefined;
  }
  if (turns.length > 0) stamp(doc, "council", s.at as string, now);
}

// --- activity: agents now, by hour and by day, and the queue --------------

/** At most this many lights for the agents working now. */
const MAX_LIGHTS = 40;

/** The counts above 0 that `of` holds for the names in `list`, in the list's
 *  order. A name not in the list is skipped. */
export function tally(list: readonly string[], of: unknown, count: (v: unknown) => unknown = (v) => v): [string, number][] {
  const all = isObj(of) ? (of as Record<string, unknown>) : {};
  return list.flatMap((name): [string, number][] => {
    const n = Object.hasOwn(all, name) ? count(all[name]) : undefined;
    return isInt(n) && n > 0 ? [[name, n]] : [];
  });
}

/** " (session 6, building 30)", or nothing. */
export const listed = (counts: [string, number][]) => (counts.length > 0 ? ` (${counts.map(([name, n]) => `${name} ${n}`).join(", ")})` : "");

/** The words drawn for a source that did not report. */
const NOT_REPORTING: Record<string, string> = { "the laptop": "laptop not reporting", "the server": "server not reporting" };

/** Said when `missing` is there but none of it is understood, and agents
 *  are counted: some source did not report, and we can't say which. */
export const NOT_ALL = "not all reporting";

/** The notes for `now.missing`, in the contract's order: only the two known
 *  sources count, each once; anything else is ignored. */
export function missingNotes(missing: unknown): string[] {
  const all = Array.isArray(missing) ? (missing as unknown[]) : [];
  return Object.keys(NOT_REPORTING).filter((source) => all.includes(source)).map((source) => NOT_REPORTING[source]!);
}

/** The last count (`now`), if it is shaped: its time (the publisher's own),
 *  total and roles, whether a source did not report (`partial`: `missing` is
 *  there at all, understood or not, so the count is never taken as whole), the
 *  notes for the sources it names that we know (`notes`; with a count but none
 *  known, "not all reporting"), and whether it is old or missing (`silent`: the
 *  hours and the current day rest on it, so they go stale with it). */
export function readNow(s: Loose, now: Date): { at: string | undefined; total: unknown; roles: unknown; notes: string[]; partial: boolean; silent: boolean } {
  const at = isObj(s.now) && isTime(s.now.at) && isCount(s.now.total) ? s.now.at : undefined;
  const { total, roles } = isObj(s.now) ? s.now : { total: undefined, roles: undefined };
  const partial = at !== undefined && isObj(s.now) && Object.hasOwn(s.now, "missing");
  const known = partial && isObj(s.now) ? missingNotes(s.now.missing) : [];
  const notes = known.length === 0 && partial && total !== 0 ? [NOT_ALL] : known;
  return { at, total, roles, notes, partial, silent: at === undefined || isStale(at, now) };
}

/** The hours the feed lists, oldest first as written. An hour that began
 *  after `now.at` is not reported yet whatever number the feed gives (n is 0
 *  for the shading, never as a reading), so silence never reads as a zero. */
export function hourReadings(s: Loose, now: Date): { at: string; n: number; reported: boolean; name: string; text: string; faded: boolean }[] {
  const { at, silent } = readNow(s, now);
  return (Array.isArray(s.hours) ? (s.hours as unknown[]) : []).flatMap((h) => {
    if (!isObj(h) || !isTime(h.at) || !isCount(h.peak)) return [];
    const when = clock(h.at, now, false);
    const reported = at === undefined || Date.parse(h.at) <= Date.parse(at);
    const what = reported ? `${h.peak} at once` : "not reported yet";
    return [{ at: h.at, n: reported ? h.peak : 0, reported, name: `${when}: ${what}`, text: `${what} · council agents · ${when}`, faded: silent }];
  });
}

/** The fewest hours the feed must list for home's strip of windows to be drawn. */
export const MIN_HOURS = 2;

/** Agents: the count and a light for each one working now, by role; a cell for
 *  each hour the snapshot lists, shaded by the most at once. `now` has its own
 *  time. While the Mac sleeps, its last reading goes stale, and so do the hours
 *  from that reading's on, which rest on it; an hour that began since is
 *  hatched and says it isn't reported. So silence never reads as a zero. (The
 *  days and the queue are the council page's: home draws neither.) */
export function renderActivity(doc: Document, snap: unknown, now: Date): void {
  const s = shaped("activity", snap);
  if (!s) return;

  /** Fills a slot with a row of cells, shaded against each other. */
  const row = (id: string, cells: { n: number; name: string; text: string; faded: boolean; unreported?: boolean }[]) => {
    const all = cells.map((c) => c.n);
    const nodes: Node[] = [];
    for (const { n, name, text, faded, unreported } of cells) {
      const [el, card] = cell(doc, level(n, all));
      if (unreported) el.setAttribute("data-unreported", "");
      describe(el, card, name, text);
      stale([el], faded);
      nodes.push(el, card);
    }
    fill(doc, id, nodes);
  };

  const { at, total, roles, notes, partial, silent } = readNow(s, now);
  const note = notes.map((n) => ` · ${n}`).join("");
  const lights: Node[] = [];
  if (at !== undefined && total !== 0) {
    const each = tally(ROLES, roles).flatMap(([role, n]) => Array.from({ length: Math.min(n, MAX_LIGHTS) }, () => `${role}: ${n} working`));
    for (const name of each.slice(0, MAX_LIGHTS)) {
      const made = fromTemplate(doc, "tpl-light");
      if (!made) break;
      const [el, card] = made;
      el.setAttribute("data-state", "ok");
      if (partial) el.setAttribute("data-unreported", "");
      describe(el, card, `${name}${notes.map((n) => `, ${n}`).join("")}`, `${name}${note} · agent counter · ${clock(at, now)}`);
      stale([el], silent);
      lights.push(el, card);
    }
  }
  if (at !== undefined && total === 0) {
    // A silent source is never a zero: with one named, nobody is reported working.
    const what = partial ? "none reported working" : "no agents working";
    row("agents-now", [{ n: 0, name: `${what}${notes.map((n) => `, ${n}`).join("")}`, text: `${what}${note} · agent counter · ${clock(at, now)}`, faded: silent, unreported: partial }]);
  }
  else fill(doc, "agents-now", lights);
  // The one small figure: the count and its words, before the lights. Only a count the feed gave.
  const now_ = doc.getElementById("agents-now");
  if (now_ && !now_.hidden && at !== undefined && isCount(total)) {
    const f = figure(total, { clock: clock(at, now), partial, silent });
    const p = doc.createElement("p");
    p.className = "figure";
    const n = doc.createElement("span");
    n.className = "n";
    n.textContent = f.n;
    const words = doc.createElement("span");
    words.textContent = ` ${f.words}${notes.map((x) => ` · ${x}`).join("")}`;
    p.append(n, words);
    now_.prepend(p);
    stamp(doc, "activity", at, now); // the count's own time (`now.at`), not the snapshot's
  }

  const hours = hourReadings(s, now).map(({ n, name, text, faded, reported }) => ({ n, name, text, faded, unreported: !reported }));
  // A strip of one or two windows says little and sits orphaned at the end of the lamps' row: it is drawn only from this many hours (a single window alone is no strip).
  row("agents-hours", hours.length >= MIN_HOURS ? hours.reverse() : []);
  // The strip names its source too, even when the figure could not be drawn (`now` invalid): then by the snapshot's own time.
  if (hours.length >= MIN_HOURS && (at === undefined || !now_ || now_.hidden || !isCount(total))) stamp(doc, "activity", at ?? (s.at as string), now);
}

/** A span with a class and text, set through textContent. */
function words(doc: Document, cls: string, text: string): HTMLElement {
  const el = doc.createElement("span");
  el.className = cls;
  el.textContent = text;
  return el;
}

// --- systems: the lights and their sparks ---------------------------------

const WHAT: Record<LightId, string> = {
  "cluster-nodes": "Goldentooth nodes ready",
  "cluster-alerts": "Goldentooth alerts firing",
  "cluster-flux": "Goldentooth Flux",
  site: "bottomuplabs.ai",
  "site-deploy": "last deploy",
  "forge-mirror": "forge mirror, last night",
  "downdelving-prs": "Downdelving PRs merged by its bot, today",
};
const VALUES = ["up", "down", "synced", "failing", "ok", "failed", "unknown"];
const STATES = ["ok", "warn", "bad", "unknown"];
const SVG = "http://www.w3.org/2000/svg";
const W = 48;
const H = 24;

/** A light's value as its card says it, or undefined if it isn't one. A number is a count (0 to 100000); an `of` that is
 *  there but is not a count makes the light unreadable, never a bare number that hides its whole. */
function valueText(light: Item, now: Date): string | undefined {
  const v = light.value;
  if (isCount(v)) return light.of === undefined ? String(v) : isCount(light.of) ? `${v} of ${light.of}` : undefined;
  if (isTime(v)) return clock(v, now, false);
  return isStr(v) && VALUES.includes(v) ? v : undefined;
}

/** A sparkline: an SVG polyline with one point per sample, built from numbers
 *  only. Undefined unless every sample is an integer. */
export function spark(doc: Document, samples: unknown): SVGSVGElement | undefined {
  if (!Array.isArray(samples) || samples.length === 0 || samples.length > 288 || !samples.every(isInt)) return undefined;
  const xs = samples as number[];
  const lo = Math.min(...xs);
  const range = Math.max(...xs) - lo || 1;
  const step = W / Math.max(xs.length - 1, 1);
  const points = xs.map((v, i) => `${(i * step).toFixed(1)},${(H - 2 - ((v - lo) * (H - 4)) / range).toFixed(1)}`).join(" ");
  const svg = doc.createElementNS(SVG, "svg");
  svg.setAttribute("class", "spark");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const line = doc.createElementNS(SVG, "polyline");
  line.setAttribute("points", points);
  line.setAttribute("fill", "none");
  line.setAttribute("stroke", "currentColor");
  line.setAttribute("vector-effect", "non-scaling-stroke");
  svg.append(line);
  return svg;
}

/** One light per reading, colored by its state, with its spark when it has one. */
export function renderSystems(doc: Document, snap: unknown, now: Date): void {
  const s = shaped("systems", snap);
  if (!s) return;
  const nodes: Node[] = [];
  let oldest: string | undefined;
  for (const light of s.lights as unknown[]) {
    if (!isObj(light) || !(LIGHT_IDS as readonly unknown[]).includes(light.id) || !isTime(light.at) || !isStr(light.source)) continue;
    const value = valueText(light, now);
    const made = value === undefined ? undefined : fromTemplate(doc, "tpl-light");
    if (!made) continue;
    const [el, card] = made;
    const what = WHAT[light.id as LightId];
    el.setAttribute("data-state", isStr(light.state) && STATES.includes(light.state) ? light.state : "unknown");
    describe(el, card, `${what}: ${value}`, `${what}: ${value} · ${light.source} · ${clock(light.at, now)}`);
    // A flag on the hoist: the shape is the state (CSS), the name, the word and the time are said under it.
    el.append(words(doc, "pn-name", what), words(doc, "pn-word", value ?? ""), words(doc, "tm", clock(light.at, now, false)));
    const line = spark(doc, light.spark);
    if (line) el.append(line);
    stale(line ? [el, line] : [el], isStale(light.at, now));
    nodes.push(el, card);
    // the OLDEST light drawn: the line must not say a fresher time than any light shows
    oldest = oldest === undefined || Date.parse(light.at) < Date.parse(oldest) ? light.at : oldest;
  }
  fill(doc, "lights", nodes);
  if (nodes.length > 0 && oldest !== undefined) stamp(doc, "systems", oldest, now);
}

// --- incidents ------------------------------------------------------------

/** A postmortem link: https, to one of the contract's allowed hosts, only. */
export function https(v: unknown): string | undefined {
  if (!isStr(v)) return undefined;
  try {
    const url = new URL(v);
    return url.protocol === "https:" && isAllowedHost(url.hostname) && url.username === "" && url.password === "" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** A light for the open count, then a square per incident: a link to its
 *  postmortem when it has one. */
export function renderIncidents(doc: Document, snap: unknown, now: Date): void {
  const s = shaped("incidents", snap);
  if (!s) return;
  const old = isStale(s.at as string, now);
  const open = s.open as number;
  const made = fromTemplate(doc, "tpl-light");
  if (!made) return;
  const [light, lightCard] = made;
  light.setAttribute("data-state", open > 0 ? "bad" : "ok");
  describe(light, lightCard, `incidents open: ${open}`, `incidents open: ${open}, closed in 90 days: ${s.closed} · ${isStr(s.source) ? s.source : "incident log"} · ${clock(s.at as string, now)}`);
  light.append(words(doc, "ln-sum", `${open} open · ${s.closed} closed in 90 days`));
  const nodes: Node[] = [light, lightCard];
  const marks: Element[] = [light];
  // Open first, then the newest: the line that needs a look is the top one. Only an absent or null `closed` means open (as on the
  // council page); any other value that is not a time is unreadable: no lamp, no duration, never "open".
  const listed = (s.items as unknown[]).filter((item): item is Record<string, any> => isObj(item) && isStr(item.id) && isTime(item.opened) && isOffice(item.by));
  const opened = (i: Record<string, any>) => Date.parse(i.opened as string);
  const isOpen = (i: Record<string, any>) => i.closed === undefined || i.closed === null;
  listed.sort((a, b) => Number(!isOpen(a)) - Number(!isOpen(b)) || opened(b) - opened(a));
  for (const item of listed) {
    const closed = isTime(item.closed) ? item.closed : undefined;
    const open = isOpen(item);
    const unreadable = !open && closed === undefined;
    const href = https(item.postmortem);
    const [el, card] = cell(doc, open ? 4 : unreadable ? 0 : 1, href);
    if (unreadable) el.setAttribute("data-unreadable", "");
    const state = open ? "open" : unreadable ? "unreadable" : "closed";
    const tail = unreadable ? ", closing time unreadable" : closed === undefined ? "" : `, closed ${clock(closed, now, false)}`;
    const lasted = unreadable ? undefined : span((open ? now.getTime() : Date.parse(closed!)) - Date.parse(item.opened));
    const when = `opened ${clock(item.opened, now, false)}${unreadable ? ", closing time unreadable" : lasted === undefined ? "" : open ? `, open for ${lasted}` : `, lasted ${lasted}`}`;
    // The mark's name begins with the words the eye reads on the line (state, id, office, dates), as WCAG 2.5.3 asks (axe: label-content-name-mismatch).
    describe(el, card, `incident ${state} ${item.id} ${item.by} ${when}${href === undefined ? "" : ", postmortem"}`, `incident ${item.id}: ${state} · ${item.by} · opened ${clock(item.opened, now, false)}${tail}`);
    // A log line: the state in a word, the incident's id, the office, then the dates and how long it lasted.
    el.append(
      words(doc, "ln-st", state),
      " ",
      words(doc, "ln-id", item.id),
      " ",
      words(doc, "ln-by", item.by),
      " ",
      words(doc, "ln-when", when),
    );
    nodes.push(el, card);
    marks.push(el);
  }
  stale(marks, old);
  fill(doc, "incidents", nodes);
  stamp(doc, "incidents", s.at as string, now);
}

/** After every feed has had its turn: when none of the agents' feeds drew anything (no source-and-time line was said), the council band says
 *  "not reported" once, in place of nothing. His own bands (his line, the days, the timeline, today) are not the agents' and stay as they are. */
export function settleAgents(doc: Document): void {
  if (doc.getElementById("agents-asof")?.hidden === false) return;
  const slot = doc.getElementById("council-line");
  if (!slot) return;
  slot.textContent = "not reported";
  slot.hidden = false;
  // One line has nothing to skip past: the band's skip link would lead to nothing.
  const skip = doc.querySelector<HTMLElement>('[data-band="council"] .skip');
  if (skip) skip.hidden = true;
}

/** Each feed's renderer. */
export const RENDER: Record<Feed, (doc: Document, snap: unknown, now: Date) => void> = {
  today: renderToday,
  council: renderCouncil,
  systems: renderSystems,
  incidents: renderIncidents,
  activity: renderActivity,
};
