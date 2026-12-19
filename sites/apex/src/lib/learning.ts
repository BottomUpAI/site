// The learning window: one feed, emitted by the boot-camp tooling
// (tools/learning_feed.py there), never written by hand. It says how each
// notebook was made and arranged, which cards came from it, and every review
// of those cards, with each card's state (missed, learning, rebuilt, settled)
// worked out there. This file reads it and shapes it for the pages; it decides
// nothing about Nathan's grasp itself.
//
// The feed is named by LEARNING_FEED. Without it the build uses the synthetic
// fixture in tests/fixtures/learning/, so CI and the screenshots never see
// real data. Dates are text (YYYY-MM-DD) throughout.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export const VERSION = 1;
export const STATES = ["missed", "learning", "rebuilt", "settled", "overdue"] as const;
export type State = (typeof STATES)[number];
export const GRADES = ["again", "hard", "good", "easy"] as const;
export type Grade = (typeof GRADES)[number];

export const STATE_LABELS: Record<State, string> = { missed: "Missed", learning: "Learning", rebuilt: "Rebuilt", settled: "Settled", overdue: "Overdue" };
/** The order the states stack in a chart, from the ground up. */
export const STACK: State[] = ["settled", "rebuilt", "learning", "missed", "overdue"];
export const KIND_LABELS: Record<string, string> = { code: "Code", cell: "Cell", lean: "Lean", shader: "Shader", rust: "Rust", math: "Math" };

export type Notebook = {
  id: string;
  subject: string;
  title: string;
  status: "draft" | "in-progress" | "complete";
  sections: string[];
  exercises: { n: number; name: string }[];
  commits: Record<string, number>;
  started?: string;
  completed?: string;
  reset?: string;
  href?: string;
};
export type Card = {
  id: string;
  subject: string;
  kind: string;
  front: string;
  notebook?: string;
  source?: string;
  exercise?: string;
  rung_of?: string;
  suspended?: boolean;
  first?: string;
  settled?: string;
  state?: State;
  interval?: number;
};
export type Review = { card: string; day: string; grade: Grade; seconds: number; interval: number; misses: string[] };
export type Subject = { id: string; title: string; notebooks: string[] };
export type Grasp = Record<State, number[]>;
export type Feed = {
  version: 1;
  through: string | null;
  rules: { settled_days: number; rollover_hours: number };
  totals: { cards_reviewed: number; settled: number; reviews: number; days_drilled: number; ever_missed: number; missed_then_settled: number; notebooks_complete: number };
  kinds: string[];
  subjects: Subject[];
  notebooks: Notebook[];
  cards: Card[];
  reviews: { columns: string[]; rows: [string, string, Grade, number, number, string[]][] };
  grasp: { days: string[]; states: State[]; subjects: Record<string, Grasp>; notebooks: Record<string, Grasp> };
};

/** The window's data, indexed for the pages. */
export type Learning = {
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

export function feedPath(): string {
  const named = process.env["LEARNING_FEED"];
  return resolve(named === undefined || named === "" ? "tests/fixtures/learning/feed.json" : named);
}

const FEED_KEYS = ["version", "through", "rules", "totals", "kinds", "subjects", "notebooks", "cards", "reviews", "grasp"];

export function parse(feed: unknown): Feed {
  if (typeof feed !== "object" || feed === null) throw new Error("learning feed: not an object");
  const keys = Object.keys(feed);
  const unknown = keys.filter((k) => !FEED_KEYS.includes(k));
  const missing = FEED_KEYS.filter((k) => !keys.includes(k));
  if (unknown.length || missing.length) throw new Error(`learning feed: unknown ${unknown.join(", ") || "-"}; missing ${missing.join(", ") || "-"}`);
  const f = feed as Feed;
  if (f.version !== VERSION) throw new Error(`learning feed: version ${String(f.version)}, expected ${VERSION}`);
  const columns = ["card", "day", "grade", "seconds", "interval", "misses"];
  if (f.reviews.columns.join() !== columns.join()) throw new Error("learning feed: review columns");
  return f;
}

let cached: Learning | undefined;

export function loadLearning(path = feedPath()): Learning | undefined {
  if (cached) return cached;
  if (!existsSync(path)) return undefined;
  const feed = parse(JSON.parse(readFileSync(path, "utf8")));
  const reviewsOf = new Map<string, Review[]>();
  for (const [card, day, grade, seconds, interval, misses] of feed.reviews.rows) {
    const list = reviewsOf.get(card) ?? [];
    list.push({ card, day, grade, seconds, interval, misses });
    reviewsOf.set(card, list);
  }
  const days = feed.grasp.days;
  const zero = (): Grasp => ({ missed: days.map(() => 0), learning: days.map(() => 0), rebuilt: days.map(() => 0), settled: days.map(() => 0), overdue: days.map(() => 0) });
  const grasp = (subject?: string): Grasp => {
    const all = Object.entries(feed.grasp.subjects).filter(([id]) => subject === undefined || id === subject);
    const out = zero();
    for (const [, g] of all) for (const s of STATES) g[s].forEach((n, i) => (out[s][i] = (out[s][i] ?? 0) + n));
    return out;
  };
  cached = {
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
export const clip = (title: string) => (title.length > 70 ? `${title.slice(0, 69).trimEnd()}…` : title);
