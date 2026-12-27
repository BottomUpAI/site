// The learning window: one feed, emitted by the boot-camp tooling
// (tools/learning_feed.py there), never written by hand. Since version 2 the
// feed is a stream of happenings, in order: a notebook started, committed to,
// finished or reset; a card added, reviewed, gone overdue. Beside it is a
// catalog of what the events are about (subjects, notebooks, cards).
//
// Nothing in the feed is a state except the quality a happening leaves: each
// review (and each overdue event) carries the card's state after it, decided
// by the emitter's one rule. Everything the pages show as a state (a card's
// state on any day, when it settled, the grasp series, the totals, a
// notebook's status) is folded out of the stream here, by derive(), the same
// fold as the emitter's derive(). The site never re-decides the rule.
//
// The feed is src/data/learning/feed.json when the boot-camp tooling has
// published one, or the file LEARNING_FEED names (the tests' synthetic
// fixture); see learning-feed.mjs. Without either there is no window: the
// pages are not built (astro.config.mjs) and the header has no link.
// Dates are text (YYYY-MM-DD) throughout.
import { existsSync, readFileSync } from "node:fs";
import { feedPath } from "./learning-feed.mjs";

export const VERSION = 2;
export const STATES = ["missed", "learning", "rebuilt", "settled", "overdue"] as const;
export type State = (typeof STATES)[number];
export const GRADES = ["again", "hard", "good", "easy"] as const;
export type Grade = (typeof GRADES)[number];

/** Again and Hard are misses in every era (weaver, Dec 19), as in the learning record. */
export const isMiss = (grade: Grade): boolean => grade === "again" || grade === "hard";

export const STATE_LABELS: Record<State, string> = { missed: "Missed", learning: "Learning", rebuilt: "Rebuilt", settled: "Settled", overdue: "Overdue" };
/** The order the states stack in a chart, from the ground up. */
export const STACK: State[] = ["settled", "rebuilt", "learning", "missed", "overdue"];
export const KIND_LABELS: Record<string, string> = { code: "Code", cell: "Cell", lean: "Lean", shader: "Shader", rust: "Rust", math: "Math" };

/** A notebook as the catalog names it. */
export type NotebookEntry = { id: string; subject: string; title: string; sections: string[]; exercises: { n: number; name: string }[]; href?: string };
/** A notebook with what its events say about it. */
export type Notebook = NotebookEntry & {
  status: "draft" | "in-progress" | "complete";
  commits: Record<string, number>;
  started?: string;
  completed?: string;
  reset?: string;
};
/** A card as the catalog names it. */
export type CardEntry = { id: string; subject: string; kind: string; front: string; notebook?: string; source?: string; exercise?: string; rung_of?: string; suspended?: boolean };
/** A card with what its events say about it. */
export type Card = CardEntry & { added?: string; first?: string; settled?: string; state?: State; interval?: number };
export type Review = { card: string; day: string; grade: Grade; seconds: number; interval: number; misses: string[] };
export type Subject = { id: string; title: string; notebooks: string[] };
export type Grasp = Record<State, number[]>;

/** One happening. */
export type Event =
  | { day: string; event: "started" | "finished" | "reset"; notebook: string }
  | { day: string; event: "commit"; notebook: string; count: number }
  | { day: string; event: "added"; card: string }
  | { day: string; event: "review"; card: string; grade: Grade; seconds: number; interval: number; misses: string[]; state: State }
  | { day: string; event: "overdue"; card: string; state: "overdue" };

/** The feed as emitted: the catalog and the stream. */
export type Stream = {
  version: 2;
  through: string | null;
  rules: { settled_days: number; rollover_hours: number };
  kinds: string[];
  subjects: Subject[];
  notebooks: NotebookEntry[];
  cards: CardEntry[];
  events: Event[];
};

export type Totals = { cards_reviewed: number; settled: number; reviews: number; days_drilled: number; ever_missed: number; missed_then_settled: number; notebooks_complete: number };

/** What the pages read: everything folded out of the stream. */
export type Feed = {
  through: string | null;
  rules: Stream["rules"];
  totals: Totals;
  kinds: string[];
  subjects: Subject[];
  notebooks: Notebook[];
  cards: Card[];
  reviews: { rows: [string, string, Grade, number, number, string[]][] };
  grasp: { days: string[]; states: State[]; subjects: Record<string, Grasp>; notebooks: Record<string, Grasp> };
};

/** The window's data, indexed for the pages. */
export type Learning = {
  stream: Stream;
  feed: Feed;
  days: string[];
  subjects: Subject[];
  notebook: Map<string, Notebook>;
  card: Map<string, Card>;
  cardsOf: (filter: (c: Card) => boolean) => Card[];
  reviewsOf: Map<string, Review[]>;
  /** A subject's grasp, or every subject's added together. */
  grasp: (subject?: string) => Grasp;
};

export { feedPath, hasFeed } from "./learning-feed.mjs";

const FEED_KEYS = ["version", "through", "rules", "kinds", "subjects", "notebooks", "cards", "events"];
const EVENT_KEYS: Record<Event["event"], string[]> = {
  started: ["day", "event", "notebook"],
  finished: ["day", "event", "notebook"],
  reset: ["day", "event", "notebook"],
  commit: ["day", "event", "notebook", "count"],
  added: ["day", "event", "card"],
  review: ["day", "event", "card", "grade", "seconds", "interval", "misses", "state"],
  overdue: ["day", "event", "card", "state"],
};

/** The emitted feed, checked: an unknown key or an unknown kind of event is an error, and events are in day order. */
export function parse(feed: unknown): Stream {
  if (typeof feed !== "object" || feed === null) throw new Error("learning feed: not an object");
  const keys = Object.keys(feed);
  const unknown = keys.filter((k) => !FEED_KEYS.includes(k));
  const missing = FEED_KEYS.filter((k) => !keys.includes(k));
  if (unknown.length || missing.length) throw new Error(`learning feed: unknown ${unknown.join(", ") || "-"}; missing ${missing.join(", ") || "-"}`);
  const f = feed as Stream;
  if (f.version !== VERSION) throw new Error(`learning feed: version ${String(f.version)}, expected ${VERSION}`);
  let last = "";
  for (const e of f.events) {
    const allowed = EVENT_KEYS[e.event];
    if (!allowed) throw new Error(`learning feed: unknown event ${String(e.event)}`);
    const extra = Object.keys(e).filter((k) => !allowed.includes(k));
    if (extra.length) throw new Error(`learning feed: ${e.event} event with unknown ${extra.join(", ")}`);
    if (e.day < last) throw new Error(`learning feed: events out of order at ${e.day}`);
    last = e.day;
  }
  return f;
}

/** Every day from a to b, both included. */
export function dayRange(a: string, b: string): string[] {
  const out: string[] = [];
  for (let d = a; d <= b; d = addDays(d, 1)) out.push(d);
  return out;
}

const zeroGrasp = (n: number): Grasp => ({ missed: Array(n).fill(0), learning: Array(n).fill(0), rebuilt: Array(n).fill(0), settled: Array(n).fill(0), overdue: Array(n).fill(0) });

/**
 * Fold the stream into what the pages show. A card's state on a day is the
 * state left by its latest review or overdue event on or before that day.
 */
export function derive(stream: Stream): Feed {
  const cards = new Map<string, Card>(stream.cards.map((c) => [c.id, { ...c }]));
  const notebooks = new Map<string, Notebook>(stream.notebooks.map((n) => [n.id, { ...n, status: "draft", commits: {} }]));
  const marks = new Map<string, [string, State][]>();
  const rows: Feed["reviews"]["rows"] = [];
  const reviewDays = new Set<string>();
  const missed = new Set<string>();
  for (const e of stream.events) {
    switch (e.event) {
      case "added":
        cards.get(e.card)!.added = e.day;
        break;
      case "review":
      case "overdue": {
        const c = cards.get(e.card)!;
        c.state = e.state;
        marks.set(e.card, [...(marks.get(e.card) ?? []), [e.day, e.state]]);
        if (e.event === "review") {
          rows.push([e.card, e.day, e.grade, e.seconds, e.interval, e.misses]);
          reviewDays.add(e.day);
          c.first ??= e.day;
          c.interval = e.interval;
          if (e.state === "settled") c.settled ??= e.day;
          if (isMiss(e.grade)) missed.add(e.card);
        }
        break;
      }
      case "commit":
        notebooks.get(e.notebook)!.commits[e.day] = e.count;
        break;
      case "started": {
        const nb = notebooks.get(e.notebook)!;
        nb.started = e.day;
        if (nb.status === "draft") nb.status = "in-progress";
        break;
      }
      case "finished":
        Object.assign(notebooks.get(e.notebook)!, { completed: e.day, status: "complete" });
        break;
      case "reset":
        notebooks.get(e.notebook)!.reset = e.day;
        break;
    }
  }

  const first = [...reviewDays].sort()[0];
  const days = first && stream.through ? dayRange(first, stream.through) : [];
  const subjects: Record<string, Grasp> = {};
  const byNotebook: Record<string, Grasp> = {};
  for (const c of cards.values()) {
    if (c.suspended) continue;
    subjects[c.subject] ??= zeroGrasp(days.length);
    if (c.notebook) byNotebook[c.notebook] ??= zeroGrasp(days.length);
  }
  for (const [id, seq] of marks) {
    const c = cards.get(id)!;
    if (c.suspended) continue;
    const series = [subjects[c.subject]!, ...(c.notebook ? [byNotebook[c.notebook]!] : [])];
    let at = 0;
    let state: State | undefined;
    days.forEach((day, i) => {
      while (at < seq.length && seq[at]![0] <= day) state = seq[at++]![1];
      if (state) for (const s of series) s[state][i]! += 1;
    });
  }

  const live = [...cards.values()].filter((c) => c.state && !c.suspended);
  const nbs = [...notebooks.values()];
  return {
    through: stream.through,
    rules: stream.rules,
    totals: {
      cards_reviewed: live.length,
      settled: live.filter((c) => c.state === "settled").length,
      reviews: rows.length,
      days_drilled: reviewDays.size,
      ever_missed: live.filter((c) => missed.has(c.id)).length,
      missed_then_settled: live.filter((c) => missed.has(c.id) && c.state === "settled").length,
      notebooks_complete: nbs.filter((n) => n.status === "complete" && !n.reset).length,
    },
    kinds: stream.kinds,
    subjects: stream.subjects,
    notebooks: nbs,
    cards: [...cards.values()],
    reviews: { rows },
    grasp: { days, states: [...STATES], subjects, notebooks: byNotebook },
  };
}

let cached: Learning | undefined;

export function loadLearning(path = feedPath()): Learning | undefined {
  if (cached) return cached;
  if (!existsSync(path)) return undefined;
  const stream = parse(JSON.parse(readFileSync(path, "utf8")));
  const feed = derive(stream);
  const reviewsOf = new Map<string, Review[]>();
  for (const [card, day, grade, seconds, interval, misses] of feed.reviews.rows) {
    const list = reviewsOf.get(card) ?? [];
    list.push({ card, day, grade, seconds, interval, misses });
    reviewsOf.set(card, list);
  }
  const days = feed.grasp.days;
  const grasp = (subject?: string): Grasp => {
    const all = Object.entries(feed.grasp.subjects).filter(([id]) => subject === undefined || id === subject);
    const out = zeroGrasp(days.length);
    for (const [, g] of all) for (const s of STATES) g[s].forEach((n, i) => (out[s][i] = (out[s][i] ?? 0) + n));
    return out;
  };
  cached = {
    stream,
    feed,
    days,
    subjects: feed.subjects,
    notebook: new Map(feed.notebooks.map((n) => [n.id, n])),
    card: new Map(feed.cards.map((c) => [c.id, c])),
    cardsOf: (filter) => feed.cards.filter(filter),
    reviewsOf,
    grasp,
  };
  return cached;
}

/** How many of the cards are in each state; cards never reviewed are "waiting". */
export function stateCounts(cards: Card[]): Record<State | "waiting", number> {
  const out = { missed: 0, learning: 0, rebuilt: 0, settled: 0, overdue: 0, waiting: 0 };
  for (const c of cards) if (!c.suspended) out[c.state ?? "waiting"] += 1;
  return out;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Dec 7" or, with the year, "Dec 7, 2026". */
export function shortDay(day: string, year = false): string {
  const [y, m, d] = day.split("-").map(Number);
  return `${MONTHS[(m ?? 1) - 1]} ${d}${year ? `, ${y}` : ""}`;
}

/** Days from a to b. */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/** The notebook's slug within its subject: "arrays/01-traversal" -> "01-traversal". */
export function slug(id: string): string {
  return id.split("/")[1] ?? id;
}

export const notebookPath = (id: string) => `/learning/${id}/`;
export const subjectPath = (id: string) => `/learning/${id}/`;
export const cardPath = (id: string) => `/learning/card/${id}/`;


/** "1,234" */
export const fmt = (n: number) => n.toLocaleString("en-US");

/** A page title the validator accepts: at most 70 characters. */
/** A description for the page head: at most 200 characters, cut at a word. */
export const fit = (s: string, max = 200) => (s.length > max ? `${s.slice(0, max - 1).replace(/\s+\S*$/, "")}…` : s);
export const clip = (title: string) => (title.length > 70 ? `${title.slice(0, 69).trimEnd()}…` : title);

/**
 * A card's Markdown text cut at its inline code (`x`): the code spans lose their backticks. The fence lines (```lang) are markup and go;
 * what stands between them is code already, kept as written (a backtick in it is the code's own). A lone backtick stays text; one that
 * opens a span the text was cut off in (the feed shortens long fronts) goes, and what follows it stays plain.
 */
export function codeSpans(text: string): { code: boolean; text: string }[] {
  const out: { code: boolean; text: string }[] = [];
  const push = (code: boolean, t: string) => {
    const last = out.at(-1);
    if (t === "") return;
    if (last && !last.code && !code) last.text += t;
    else out.push({ code, text: t });
  };
  const lines = text.split("\n");
  let fenced = false;
  let first = true;
  lines.forEach((line, n) => {
    if (/^```\w*$/.test(line.trim())) { fenced = !fenced; return; }
    if (!first) push(false, "\n");
    first = false;
    if (fenced) return push(false, line);
    const last = n === lines.length - 1;
    for (let i = 0; i < line.length; ) {
      const open = line.indexOf("`", i);
      if (open < 0) { push(false, line.slice(i)); break; }
      const close = line.indexOf("`", open + 1);
      push(false, line.slice(i, open));
      if (close > open + 1) { push(true, line.slice(open + 1, close)); i = close + 1; continue; }
      // no closer: cut off at the text's end (no space after it, on its last line), the backtick goes; else it is a backtick
      const cut = close < 0 && last && /\S/.test(line[open + 1] ?? "");
      push(false, line.slice(cut ? open + 1 : open, close < 0 ? undefined : close));
      i = close < 0 ? line.length : close;
    }
  });
  if (out[0] && !out[0].code) out[0].text = out[0].text.trimStart();
  const end = out.at(-1);
  if (end && !end.code) end.text = end.text.trimEnd();
  return out.filter((s) => s.text !== "");
}
