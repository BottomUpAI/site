// What the council page's script (council.ts) draws from the live snapshots
// into the page's empty slots (src/council/pages/index.astro). Pure DOM work on
// the document it is given, so happy-dom can test it.
//
// Only three of the five feeds are read: activity, council and incidents.
// Every mark here is a point of one of them; nothing is drawn that no feed
// holds, and a panel whose data is missing hides itself and says nothing
// (a missing day or hour is never a zero). Every word on the page is a label
// (an office, a role, a unit, a date) or a line of a feed's own text, set with
// textContent only. Times are New York times, whatever the reader's zone.
// Staleness is the home page's: STALE_MINUTES, and a stale mark is faded
// (never its text) with its time on the card.
import { CHECKS, type Check, type Feed, HOME_ZONE, isStale, OFFICES, ROLES, todayIn } from "@bottomuplabs/ui/live/core";
import {
  clock,
  daysBefore,
  fill,
  hourReadings,
  https,
  isCheck,
  isCount,
  isDate,
  isInt,
  isObj,
  isOffice,
  isStr,
  isTime,
  level,
  type Loose,
  monthDay,
  nextCardId,
  readNow,
  stale,
  tally,
} from "./render.ts";
import { settleRoving } from "./roving.ts";
import { nowReadings } from "../lib/agent-readings.ts";
import { asOf as asOfLine } from "@bottomuplabs/ui/agents/parts";
import { bigFigure, hall, onWatch } from "@bottomuplabs/ui/agents/council-parts";
import { defs } from "@bottomuplabs/ui/agents/draw";

/** The feeds this page reads. */
export const COUNCIL_FEEDS = ["council", "activity", "incidents"] as const satisfies readonly Feed[];
export type CouncilFeed = (typeof COUNCIL_FEEDS)[number];

/** The snapshot if it is a snapshot of `feed` at all (version, feed, time).
 *  Unlike home's `shaped`, a missing list is not a reason to drop the rest:
 *  each panel reads only what it needs, and a field it can't read hides it. */
export function shapedLoose(feed: Feed, value: unknown): Loose | undefined {
  return isObj(value) && value.version === 1 && value.feed === feed && isTime(value.at) ? value : undefined;
}

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const pct = (f: number) => `${(Math.round(f * 10000) / 100).toString()}%`;

// --- Scale math -----------------------------------------------------------

const ny = () =>
  new Intl.DateTimeFormat("en-US", { timeZone: HOME_ZONE, hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23" });
let hms: Intl.DateTimeFormat | undefined;

/** Where a time falls in its New York day, 0 (midnight) to just under 1, by
 *  the wall clock. A day with a daylight-saving change is 23 or 25 hours long,
 *  but its axis is still 0 to 24 on the wall: in the autumn hour that repeats,
 *  both readings of 01:30 land together. */
export function dayFraction(at: Date): number {
  hms ??= ny();
  const p = Object.fromEntries(hms.formatToParts(at).map((x) => [x.type, Number(x.value)])) as Record<string, number>;
  return ((p["hour"]! % 24) * 3600 + p["minute"]! * 60 + p["second"]!) / 86400;
}

/** The sub-lane each mark takes so no two in a row sit closer than `sep` (a
 *  share of the track): first fit, in order of position. Result is in input
 *  order. */
export function packLanes(xs: number[], sep: number): number[] {
  const order = xs.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const last: number[] = [];
  const lanes = new Array<number>(xs.length).fill(0);
  for (const [x, i] of order) {
    let lane = last.findIndex((end) => x - end >= sep);
    if (lane < 0) lane = last.length;
    last[lane] = x;
    lanes[i] = lane;
  }
  return lanes;
}

/** A position along a span, 0 to 1, clamped. */
export const along = (t: number, from: number, to: number) => (to <= from ? 0 : Math.min(1, Math.max(0, (t - from) / (to - from))));

/** The days a grid covers: the last `max` calendar days up to the newest the
 *  snapshot lists, oldest first, including days in between it doesn't list. */
export function dayWindow(dates: string[], max = 31): string[] {
  if (dates.length === 0) return [];
  const sorted = [...dates].sort();
  const end = sorted[sorted.length - 1]!;
  const out: string[] = [];
  for (let back = 0; back < max; back++) {
    const d = daysBefore(end, back);
    if (d < sorted[0]!) break;
    out.unshift(d);
  }
  return out;
}

// --- Marks and cards ------------------------------------------------------

function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = doc.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function setVar(node: HTMLElement, name: string, value: string) {
  node.style.setProperty(name, value);
}

type MarkOptions = {
  cls: string;
  name: string;
  text: string;
  /** Position along a row, 0 to 1: places the card and orders arrow keys. */
  x?: number;
  href?: string | undefined;
  body?: Node[];
};

/** A focusable mark (role img, or a link) and the card that describes it.
 *  The mark's tabindex is -1; settleRoving gives each row its one stop. */
function mark(doc: Document, o: MarkOptions): [HTMLElement, HTMLElement] {
  const m = o.href === undefined ? el(doc, "span", `m ${o.cls}`) : el(doc, "a", `m ${o.cls}`);
  if (o.href === undefined) m.setAttribute("role", "img");
  else m.setAttribute("href", o.href);
  m.setAttribute("tabindex", "-1");
  m.setAttribute("aria-label", o.name);
  if (o.body) m.append(...o.body);
  const card = el(doc, "span", "card", o.text);
  card.setAttribute("role", "tooltip");
  card.id = nextCardId();
  m.setAttribute("aria-describedby", card.id);
  if (o.x !== undefined) {
    m.setAttribute("data-x", String(Math.round(o.x * 1000) / 1000));
    setVar(m, "--x", String(o.x));
    setVar(card, "--x", String(o.x));
  }
  return [m, card];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const source = (s: Loose, fallback: string) => (isStr(s.source) ? s.source : fallback);

/** A mark and its card as one box-less group, so a narrow screen can hide the
 *  whole pair (council.css). */
function pair(doc: Document, m: HTMLElement, c: HTMLElement): HTMLElement {
  const d = el(doc, "span", "d");
  d.append(m, c);
  return d;
}

/** A row of marks: one tab stop, arrow keys inside it. */
function row(doc: Document, cls: string, ...children: Node[]): HTMLElement {
  const r = el(doc, "div", cls);
  r.setAttribute("data-row", "");
  r.append(...children);
  return r;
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
    const [card] = [el(doc, "span", "card", said)];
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

// --- today: the lanes, the list and the checks ----------------------------

/** `at` is the feed's own time, used only to put turns in order; `shown` is the
 *  time the page draws, in everything a reader sees: the mark's place, the
 *  card, the list and its `datetime`. */
type Turn = { at: string; shown: string; by: string; summary: string; check: Check | undefined; x: number };

/** A turn's time as the page draws it: floored to five minutes, as the
 *  council-thread spec rounds its starts: five-minute marks are all the page
 *  says about when. Floored, never nearest: a turn is
 *  never drawn in the future or past midnight, and every New York offset is a
 *  whole number of half hours, so five-minute steps of the instant are
 *  five-minute steps of the wall clock. */
export function fiveMinutes(at: Date): Date {
  const STEP = 5 * 60_000;
  return new Date(Math.floor(at.getTime() / STEP) * STEP);
}

/** Today's turns (New York's day), earliest first, those the page can draw. */
export function todaysTurns(s: Loose, now: Date): Turn[] {
  const today = todayIn(HOME_ZONE, now);
  const turns: Turn[] = [];
  for (const item of list(s.today)) {
    if (!isObj(item) || !isTime(item.at) || !isOffice(item.by) || !isStr(item.summary)) continue;
    const t = new Date(item.at);
    if (todayIn(HOME_ZONE, t) !== today) continue;
    const shown = fiveMinutes(t);
    turns.push({
      at: item.at,
      shown: shown.toISOString().replace(".000Z", "Z"),
      by: item.by,
      summary: item.summary,
      check: isCheck(item.check) ? (item.check as Check) : undefined,
      x: dayFraction(shown),
    });
  }
  return turns.map((t, i) => [t, i] as const).sort((a, b) => Date.parse(a[0].at) - Date.parse(b[0].at) || a[1] - b[1]).map(([t]) => t);
}

const checkedTurns = (turns: Turn[]) => turns.some((t) => t.check !== undefined);

/** Marks closer than this share of a lane's track share a sub-lane. */
const SEP = 0.05;

/** Sets each lane's sub-lanes from the width its track really has, so two marks
 *  in a lane are never closer than one mark's width in pixels: a share of the
 *  track that is right at 1280px would overlap on a phone. Needs the panel
 *  shown (a hidden track has no width, and keeps the first estimate). */
export function layoutLanes(doc: Document): void {
  for (const track of doc.querySelectorAll<HTMLElement>(".lane > .track")) {
    const marks = [...track.querySelectorAll<HTMLElement>(":scope > .turn-mark")];
    const width = track.clientWidth;
    const mark = marks[0]?.offsetWidth || 0;
    if (marks.length === 0 || width <= 0 || mark <= 0) continue;
    // A mark's left edge is x * (track - mark); half a pixel of margin.
    const sep = width > mark ? (mark + 0.5) / (width - mark) : 1;
    const sub = packLanes(marks.map((m) => Number(m.style.getPropertyValue("--x"))), sep);
    marks.forEach((m, i) => setVar(m, "--lane", String(sub[i])));
    setVar(track, "--lanes", String(Math.max(...sub) + 1));
  }
}
const TICKS = [0, 6, 12, 18, 24];

function axis(doc: Document, ticks: [number, string][]): HTMLElement {
  const a = el(doc, "div", "axis");
  a.setAttribute("aria-hidden", "true");
  const track = el(doc, "div", "track");
  for (const [x, text] of ticks) {
    const t = el(doc, "span", "tick", text);
    setVar(t, "--x", String(x));
    track.append(t);
  }
  a.append(el(doc, "span", "lane-label"), track);
  return a;
}

function drawToday(doc: Document, s: Loose | undefined, now: Date): string | undefined {
  const turns = s ? todaysTurns(s, now) : [];
  const old = s !== undefined && isStale(s.at as string, now);

  // Lanes: one row per office that has a turn, one mark per turn.
  const lanes: Node[] = [];
  const offices = OFFICES.filter((o) => turns.some((t) => t.by === o));
  if (offices.length > 0) {
    lanes.push(axis(doc, TICKS.map((h) => [h / 24, `${h}h`])));
    for (const office of offices) {
      const mine = turns.filter((t) => t.by === office);
      const sub = packLanes(mine.map((t) => t.x), SEP);
      const track = el(doc, "div", "track");
      setVar(track, "--lanes", String(Math.max(...sub) + 1));
      for (const [i, t] of mine.entries()) {
        const when = clock(t.shown, now, false);
        const [m, c] = mark(doc, {
          cls: "turn-mark",
          name: `${office}, ${when}: ${t.summary}${t.check ? `, ${t.check}` : ""}`,
          text: `${office} · ${when} · ${t.summary}${t.check ? ` · ${t.check}` : ""}${old ? ` · ${clock(s!.at as string, now)}` : ""}`,
          x: t.x,
        });
        if (t.check) m.setAttribute("data-check", t.check);
        setVar(m, "--lane", String(sub[i]));
        stale([m], old);
        track.append(m, c);
      }
      const lane = row(doc, "lane", el(doc, "span", "lane-label", office), track);
      lanes.push(lane);
    }
  }
  const grid = el(doc, "div", "lanes");
  grid.setAttribute("data-grid", "");
  grid.append(...lanes);
  fill(doc, "c-lanes", lanes.length > 0 ? [grid] : []);

  // The same turns as a plain ordered list.
  const items = turns.map((t) => {
    const li = el(doc, "li");
    li.setAttribute("data-by", t.by);
    const time = el(doc, "time", "t", clock(t.shown, now, false));
    time.setAttribute("datetime", t.shown);
    const said = el(doc, "span", "s", t.summary);
    li.append(time, el(doc, "span", "by", t.by), said);
    if (t.check) {
      const c = el(doc, "span", "check-mark");
      c.setAttribute("role", "img");
      c.setAttribute("tabindex", "-1");
      c.setAttribute("aria-label", t.check);
      c.setAttribute("data-check", t.check);
      said.append(c);
    }
    if (old) li.setAttribute("data-stale", "");
    return li;
  });
  const ol = el(doc, "ol", "turns");
  // The check marks in the list are one row: one Tab stop, arrows between them.
  if (checkedTurns(turns)) {
    ol.setAttribute("data-row", "");
    ol.setAttribute("data-flat", "");
  }
  ol.append(...items);
  fill(doc, "c-list", items.length > 0 ? [ol] : []);

  // The checks tally, only if some turn has a check.
  const checked = turns.filter((t) => t.check !== undefined);
  const tallies: Node[] = [];
  if (checked.length > 0) {
    const nodes: HTMLElement[] = [];
    for (const check of CHECKS) {
      const n = checked.filter((t) => t.check === check).length;
      const [m, c] = mark(doc, {
        cls: "chip check",
        name: `${check}: ${n}`,
        text: `${check}: ${plural(n, "turn", "turns")} · ${source(s!, "office runner")} · ${clock(s!.at as string, now)}`,
        body: [el(doc, "span", "sh"), el(doc, "span", "name", check), el(doc, "span", "n", String(n))],
      });
      m.querySelector(".sh")!.setAttribute("data-check", check);
      stale([m], old);
      nodes.push(m, c);
    }
    tallies.push(row(doc, "chips", ...nodes));
  }
  fill(doc, "c-checks", tallies);
  return s && turns.length > 0 ? (s.at as string) : undefined;
}

// --- offices: office by day ------------------------------------------------

function drawOffices(doc: Document, s: Loose | undefined, now: Date): string | undefined {
  /** A day's counts by office: a number, or null when the key is there but is no count. An absent key is a true zero. */
  type Day = { date: string; counts: Map<string, number | null> };
  const today = todayIn(HOME_ZONE, now);
  const days = new Map<string, Day>();
  for (const d of list(s?.days)) {
    // A day that isn't a real date, or is after New York's today, or has no readable total, is no row at all.
    if (!isObj(d) || !isDate(d.date) || d.date > today || !isCount(d.count) || !isObj(d.offices)) continue;
    const offices = d.offices as Record<string, unknown>;
    const counts = new Map<string, number | null>();
    for (const o of OFFICES) if (Object.hasOwn(offices, o)) counts.set(o, isCount(offices[o]) ? (offices[o] as number) : null);
    days.set(d.date, { date: d.date, counts });
  }
  /** A count, 0 for an absent key, or undefined when the day or its count is not reported. */
  const value = (date: string, office: string): number | undefined => {
    const day = days.get(date);
    if (!day) return undefined;
    return day.counts.has(office) ? (day.counts.get(office) ?? undefined) : 0;
  };
  const dates = dayWindow([...days.keys()]);
  const rows = OFFICES.filter((o) => dates.some((d) => (value(d, o) ?? 0) > 0));
  if (!s || rows.length === 0 || dates.length === 0) {
    fill(doc, "c-matrix", []);
    return undefined;
  }
  const old = isStale(s.at as string, now);
  const shared = rows.flatMap((o) => dates.flatMap((d) => value(d, o) ?? []));
  const grid = el(doc, "div", "matrix");
  grid.setAttribute("data-grid", "");
  const head = el(doc, "div", "axis");
  head.setAttribute("aria-hidden", "true");
  head.append(el(doc, "span", "lane-label"), (() => {
    const t = el(doc, "div", "dates");
    t.append(el(doc, "span", "first", monthDay(dates[0]!)), el(doc, "span", "last", monthDay(dates[dates.length - 1]!)));
    return t;
  })());
  grid.append(head);
  const tail = old ? ` · ${clock(s.at as string, now)}` : "";
  for (const office of rows) {
    const total = dates.reduce((sum, d) => sum + (value(d, office) ?? 0), 0);
    const cells: Node[] = [];
    for (const [i, date] of dates.entries()) {
      const n = value(date, office);
      const x = dates.length > 1 ? i / (dates.length - 1) : 0;
      const [m, c] = mark(doc, {
        cls: "cell",
        name: n !== undefined ? `${office}, ${monthDay(date)}: ${plural(n, "action", "actions")}` : `${office}, ${monthDay(date)}: not reported`,
        text:
          n !== undefined
            ? `${office} · ${monthDay(date)} · ${plural(n, "action", "actions")} · ${total} in ${plural(dates.length, "day", "days")} · ${source(s, "office runner")}${tail}`
            : `${office} · ${monthDay(date)} · not reported${tail}`,
        x,
      });
      if (n !== undefined) m.setAttribute("data-level", String(level(n, shared)));
      else m.setAttribute("data-gap", "");
      stale([m], old);
      cells.push(pair(doc, m, c));
    }
    const strip = el(doc, "div", "cells");
    strip.append(...cells);
    grid.append(row(doc, "mrow", el(doc, "span", "lane-label", office), strip));
  }
  fill(doc, "c-matrix", [grid]);
  return s.at as string;
}

// --- queue: by office, and the flow of days --------------------------------

const QUEUE = ["open", "held", "finished"] as const;

function drawQueue(doc: Document, s: Loose | undefined, now: Date): string | undefined {
  const q = s && isObj(s.queue) && isTime(s.queue.at) ? s.queue : undefined;
  if (!s || !q) {
    fill(doc, "c-bars", []);
    fill(doc, "c-flow", []);
    return undefined;
  }
  const old = isStale(q.at as string, now);
  const when = clock(q.at as string, now);
  const from = source(s, "agent counter");

  // Bars: open / held / finished today, per office, then the total.
  type Counts = Record<(typeof QUEUE)[number], number>;
  const counts = (v: unknown): Counts | undefined => (isObj(v) && QUEUE.every((k) => isCount(v[k])) ? (v as unknown as Counts) : undefined);
  const sum = (c: Counts) => c.open + c.held + c.finished;
  const offices = isObj(q.offices) ? (q.offices as Record<string, unknown>) : {};
  const per = OFFICES.flatMap((o) => {
    const c = Object.hasOwn(offices, o) ? counts(offices[o]) : undefined;
    return c && sum(c) > 0 ? [[o, c] as const] : [];
  });
  const totals = counts(q);
  const widest = Math.max(1, ...per.map(([, c]) => sum(c)));
  const bar = (label: string, c: Counts, scale: number, cls: string) => {
    const segs = QUEUE.filter((k) => c[k] > 0).map((k) => {
      const seg = el(doc, "span", "seg");
      seg.setAttribute("data-kind", k);
      seg.setAttribute("aria-hidden", "true");
      setVar(seg, "--w", pct(c[k] / scale));
      return seg;
    });
    const what = QUEUE.map((k) => `${k} ${c[k]}`).join(", ");
    const [m, card] = mark(doc, {
      cls: `bar ${cls}`,
      name: `${label}: ${what}`,
      text: `${label}: ${what} · ${from} · ${when}`,
      x: 0,
      body: segs,
    });
    stale([m], old);
    return row(doc, `qrow ${cls}`, el(doc, "span", "lane-label", label), m, card, el(doc, "span", "num", String(sum(c))));
  };
  const rowsOut: Node[] = [];
  if (per.length > 0 || totals) {
    const legend = el(doc, "div", "legend");
    legend.setAttribute("aria-hidden", "true");
    for (const k of QUEUE) {
      const item = el(doc, "span", "lg");
      const sw = el(doc, "i", "sw");
      sw.setAttribute("data-kind", k);
      item.append(sw, k);
      legend.append(item);
    }
    const grid = el(doc, "div", "bars");
    grid.setAttribute("data-grid", "");
    grid.append(legend, ...per.map(([o, c]) => bar(o, c, widest, "office")));
    if (totals && sum(totals) > 0) grid.append(bar("total", totals, sum(totals), "total"));
    if (per.length > 0 || (totals && sum(totals) > 0)) rowsOut.push(grid);
  }
  fill(doc, "c-bars", rowsOut);

  // Flow: filed up, finished down, one column a day by its date, oldest to
  // today; a day the feed lacks is a hatched "not reported" column, never a
  // closed gap. Sorted by date, so the order a feed lists them in doesn't matter.
  const byDate = new Map<string, { date: string; filed: number; finished: number }>();
  for (const d of list(q.days)) if (isObj(d) && isDate(d.date) && d.date <= todayIn(HOME_ZONE, now) && isCount(d.filed) && isCount(d.finished)) byDate.set(d.date, { date: d.date, filed: d.filed, finished: d.finished });
  const flowDates = dayWindow([...byDate.keys()]);
  const flow: Node[] = [];
  if (flowDates.length > 0) {
    const top = Math.max(1, ...[...byDate.values()].filter((d) => flowDates.includes(d.date)).flatMap((d) => [d.filed, d.finished]));
    const legend = el(doc, "div", "legend");
    legend.setAttribute("aria-hidden", "true");
    for (const [k, word] of [["filed", "filed"], ["done", "finished"]] as const) {
      const item = el(doc, "span", "lg");
      const sw = el(doc, "i", "sw fl");
      sw.setAttribute("data-kind", k);
      item.append(sw, word);
      legend.append(item);
    }
    const head = el(doc, "div", "axis dates-only");
    head.setAttribute("aria-hidden", "true");
    const dates = el(doc, "div", "dates");
    dates.append(el(doc, "span", "first", monthDay(flowDates[0]!)), el(doc, "span", "last", monthDay(flowDates[flowDates.length - 1]!)));
    head.append(dates);
    const cols = flowDates.map((date, i) => {
      const d = byDate.get(date);
      const day = el(doc, "div", "d");
      const x = flowDates.length > 1 ? i / (flowDates.length - 1) : 0;
      if (!d) {
        const [m, c] = mark(doc, { cls: "flow-day", name: `${monthDay(date)}: not reported`, text: `${monthDay(date)}: not reported · ${from} · ${when}`, x });
        m.setAttribute("data-gap", "");
        stale([m], old);
        day.append(m, c);
        return day;
      }
      const up = el(doc, "i", "up");
      const down = el(doc, "i", "down");
      setVar(up, "--h", pct(d.filed / top));
      setVar(down, "--h", pct(d.finished / top));
      if (d.filed === 0) up.setAttribute("data-zero", "");
      if (d.finished === 0) down.setAttribute("data-zero", "");
      const [m, c] = mark(doc, {
        cls: "flow-day",
        name: `${monthDay(date)}: filed ${d.filed}, finished ${d.finished}`,
        text: `${monthDay(date)}: filed ${d.filed}, finished ${d.finished} · ${from} · ${when}`,
        x,
        body: [up, down],
      });
      stale([m], old);
      day.append(m, c);
      return day;
    });
    const strip = row(doc, "flow", ...cols);
    const wrap = el(doc, "div", "flow-wrap");
    wrap.append(legend, head, strip);
    flow.push(wrap);
  }
  fill(doc, "c-flow", flow);
  return q.at as string;
}

// --- incidents: a strip for each ------------------------------------------

const DAY_MS = 86_400_000;
/** An incident axis never covers more than this many days: older incidents are
 *  pinned to its left edge and say so on their card, so one old incident can't
 *  squeeze the rest. */
export const MAX_SPAN_DAYS = 400;

/** The span an incident axis covers: from the earliest opening (or 30 days
 *  before its end, if that is earlier) to the snapshot's time or the latest
 *  incident time, whichever is later. */
export function incidentSpan(opened: number[], closed: number[], at: number, minDays = 30, maxDays = MAX_SPAN_DAYS): [number, number] {
  const end = Math.max(at, ...opened, ...closed);
  return [Math.max(end - maxDays * DAY_MS, Math.min(end - minDays * DAY_MS, ...opened)), end];
}

function drawIncidents(doc: Document, s: Loose | undefined, now: Date): string | undefined {
  type Inc = { id: string; by: string; opened: number; closed: number | undefined; openedAt: string; closedAt: string | undefined; href: string | undefined; garbled: boolean };
  const incs: Inc[] = [];
  for (const item of list(s?.items)) {
    if (!isObj(item) || !isStr(item.id) || !isTime(item.opened) || !isOffice(item.by)) continue;
    // Only an absent (or null) `closed` means still open; any other value that
    // isn't a time is a garbled record, drawn as unreadable.
    const absent = item.closed === undefined || item.closed === null;
    const closedAt = isTime(item.closed) ? item.closed : undefined;
    incs.push({
      id: item.id,
      by: item.by,
      opened: Date.parse(item.opened),
      closed: closedAt === undefined ? undefined : Date.parse(closedAt),
      openedAt: item.opened,
      closedAt,
      href: https(item.postmortem),
      garbled: !absent && closedAt === undefined,
    });
  }
  if (!s || incs.length === 0) {
    fill(doc, "c-strips", []);
    return undefined;
  }
  incs.sort((a, b) => a.opened - b.opened);
  const old = isStale(s.at as string, now);
  // A closing before its opening can't be drawn as a bar: it is left out of the
  // axis, and its mark says what the feed gave.
  const unreadable = (i: Inc) => i.garbled || (i.closed !== undefined && i.closed < i.opened);
  const [start, end] = incidentSpan(
    incs.map((i) => i.opened),
    incs.flatMap((i) => (i.closed === undefined || unreadable(i) ? [] : [i.closed])),
    Date.parse(s.at as string),
  );
  // The counts are the feed's own (the items are only the recent ones).
  const when = clock(s.at as string, now);
  const chips: Node[] = [];
  for (const [word, n, what] of [
    ["open", s.open, "open"],
    ["closed", s.closed, "closed in 90 days"],
  ] as const) {
    if (!isInt(n) || n < 0) continue;
    const [m, c] = mark(doc, {
      cls: "chip",
      name: `${n} ${word}`,
      text: `${what}: ${n} · ${source(s, "incident log")} · ${when}`,
      body: [el(doc, "span", "n", String(n)), el(doc, "span", "u", word)],
    });
    stale([m], old);
    chips.push(m, c);
  }
  const counts = chips.length > 0 ? row(doc, "chips counts", ...chips) : undefined;
  const grid = el(doc, "div", "strips");
  const head = el(doc, "div", "axis");
  head.setAttribute("aria-hidden", "true");
  const track = el(doc, "div", "track");
  const dates = el(doc, "div", "dates");
  dates.append(el(doc, "span", "first", monthDay(todayIn(HOME_ZONE, new Date(start)))), el(doc, "span", "last", monthDay(todayIn(HOME_ZONE, new Date(end)))));
  track.append(dates);
  head.append(el(doc, "span", "lane-label"), track);
  grid.append(head);
  const rows = el(doc, "div", "strip-rows");
  rows.setAttribute("data-row", "");
  rows.setAttribute("data-flat", "");
  for (const inc of incs) {
    const bad = unreadable(inc);
    const x0 = along(inc.opened, start, end);
    const x1 = bad ? x0 : inc.closed === undefined ? 1 : along(inc.closed, start, end);
    const state = bad ? "unreadable" : inc.closed === undefined ? "open" : "closed";
    const early = inc.opened < start || (!bad && inc.closed !== undefined && inc.closed < start);
    const times = `opened ${clock(inc.openedAt, now, false)}${inc.closedAt === undefined ? "" : `, closed ${clock(inc.closedAt, now, false)}`}`;
    const [m, c] = mark(doc, {
      cls: "inc",
      name: `incident ${inc.id}: ${state}${inc.href === undefined ? "" : ", postmortem"}`,
      text: `incident ${inc.id}: ${state === "unreadable" ? (inc.garbled ? "times unreadable (closing time garbled)" : "times unreadable (closed before opened)") : state} · ${inc.by} · ${times}${early ? ` · before ${monthDay(todayIn(HOME_ZONE, new Date(start)))}, off this axis` : ""}${old ? ` · ${when}` : ""}`,
      x: x0,
      href: inc.href,
    });
    m.setAttribute("data-state", state);
    if (early) m.setAttribute("data-early", "");
    setVar(m, "--w", String(Math.max(0, x1 - x0)));
    stale([m], old);
    const t = el(doc, "div", "track");
    t.append(m, c);
    const strip = el(doc, "div", "inc-row");
    strip.append(el(doc, "span", "lane-label", inc.by), t);
    rows.append(strip);
  }
  grid.append(rows);
  fill(doc, "c-strips", counts ? [counts, grid] : [grid]);
  return s.at as string;
}

// --- the page ---------------------------------------------------------------

/** Names a panel's heading with a card ("as of 09:04 · source"), focusable. */
function asOf(doc: Document, panel: string, at: string | undefined, from: string, now: Date): void {
  const p = doc.getElementById(panel);
  const h = p?.querySelector("h2");
  if (!p || !h) return;
  p.querySelector(":scope > .head > .card")?.remove();
  h.removeAttribute("tabindex");
  h.removeAttribute("aria-describedby");
  h.removeAttribute("data-stale");
  if (at === undefined || p.hasAttribute("hidden")) return;
  const card = el(doc, "span", "card", `as of ${clock(at, now)} · ${from}`);
  card.setAttribute("role", "tooltip");
  card.id = nextCardId();
  h.setAttribute("tabindex", "0");
  h.setAttribute("aria-describedby", card.id);
  if (isStale(at, now)) h.setAttribute("data-stale", "");
  h.after(card);
}

/** Draws the page from the snapshots it was given (any may be undefined),
 *  all at once, so panels never shift each other while feeds arrive. */
export function drawCouncilPage(doc: Document, snaps: Partial<Record<CouncilFeed, unknown>>, now: Date): void {
  const council = shapedLoose("council", snaps.council);
  const activity = shapedLoose("activity", snaps.activity);
  const incidents = shapedLoose("incidents", snaps.incidents);

  drawNow(doc, activity, now);
  const asof: Record<string, [string | undefined, string]> = {
    "c-today": [drawToday(doc, council, now), "office runner"],
    "c-offices": [drawOffices(doc, council, now), "office runner"],
    "c-queue": [drawQueue(doc, activity, now), "agent counter"],
    "c-incidents": [drawIncidents(doc, incidents, now), "incident log"],
  };
  for (const panel of doc.querySelectorAll<HTMLElement>("section.panel")) {
    panel.hidden = panel.querySelector("[data-slot]:not([hidden])") === null;
  }
  for (const [id, [at, from]] of Object.entries(asof)) asOf(doc, id, at, from, now);

  // The one source-and-time line of the page: the oldest feed's time, once, under the sheet.
  const feeds: [Loose | undefined, string][] = [[activity, "agent counter"], [council, "office runner"], [incidents, "incident log"]];
  const times = feeds.flatMap(([f]) => (f && isTime(f.at) ? [f.at] : []));
  const oldest = [...times].sort((a, b) => Date.parse(a) - Date.parse(b))[0];
  const shownAny = [...doc.querySelectorAll("section.panel")].some((p) => !p.hasAttribute("hidden"));
  if (oldest !== undefined && shownAny) {
    const sources = feeds.flatMap(([f, name]) => (f ? [name] : []));
    put(doc, "c-asof", asOfLine({ at: [oldest], sources, now: now.getTime(), stale: isStale(oldest, now) }));
  } else fill(doc, "c-asof", []);
  const defsSlot = doc.getElementById("c-defs");
  if (defsSlot && defsSlot.childElementCount === 0) defsSlot.append(...parse(doc, defs("house")));
  layoutLanes(doc);
  settleRoving(doc);
}
