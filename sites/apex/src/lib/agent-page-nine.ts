// The nine other agents' pages (lintel, isobath, detent, collator, halfrung, concordator,
// tickwright, evenhand, hindcast): an agent's own hero object (packages/ui heroes), its
// own words, and only the blocks it can truly show. An agent whose instruments have no live
// source gets its picture drawn "not reported", its words, and the one fold of what is not
// live yet. Nothing here makes up a reading: every reading comes from a feed through the
// gap rules of metrics.json, or is missing.
//
// Pure, like agent-page-compose.ts: `now` is a parameter, every dynamic value passes through
// the kit's escaping, and the same functions run at build time (every reading missing) and in
// the browser (src/scripts/agent-page-nine.ts). The hero itself is drawn by the caller (the
// page at build time; evenhand's script in the browser), so this file does not load the nine pictures.
import { asOf, PARTS } from "@bottomuplabs/ui/agents/parts";
import { fmtDay } from "@bottomuplabs/ui/agents/text";
import { HOME_ZONE, todayIn } from "@bottomuplabs/ui/live/core";
import { isCount, isObj, isOffice, isStr, isTime } from "../scripts/render.ts";
import type { PageSpec } from "./agent-page-compose.ts";
import { feedOf, type FeedName, light, missing, readDays, readQuestions, readQueue, type Reading, type Snaps, sourceOf, stateAt } from "./agent-page-readings.ts";

/** the handles whose page is NinePage (the hero object kind). Listed here, not imported from the heroes' index, so the page script need not load all nine pictures; a test keeps this equal to HERO_ORDER. */
export const NINE = ["lintel", "tickwright", "detent", "isobath", "collator", "hindcast", "halfrung", "concordator", "evenhand", "cartulary", "stet", "sightline"] as const;
export const isNine = (h: unknown): boolean => typeof h === "string" && (NINE as readonly string[]).includes(h);

/** the scale of the questions bank: three a day for a rolling seven days (the council's budget) */
export const QUESTIONS_SCALE = 21;
const MAX_TURNS = 50;
const TURN_TEXT = 140;

// ---- readers (the metrics of the nine that the first template did not read) ----

/** the three kinds of lamp: forge mirror (ok, failed), site answering (up, down), last deploy (a time, no verdict) */
function lamp(snaps: Snaps, id: string, now: Date, kind: "mirror" | "site" | "deploy"): Reading {
  const x = light(snaps, id, now);
  if (!x) return missing("systems");
  const v = x.l.value;
  const st = x.l.state;
  // the tone is the value's: a state word that is not one of ours, or that contradicts the value, makes the lamp not reported
  if (st !== "ok" && st !== "warn" && st !== "bad") return missing("systems");
  if (kind === "deploy") {
    if (st === "bad") return missing("systems");
    if (!isTime(v) || Date.parse(v) - now.getTime() > 60_000) return missing("systems");
    return { state: x.state, at: x.at, source: x.source, word: `deployed ${fmtDay(v)}`, s: "none", flagAt: v };
  }
  const word = kind === "mirror" ? (v === "ok" ? "ok" : v === "failed" ? "failed" : undefined) : v === "up" ? "up" : v === "down" ? "down" : undefined;
  if (word === undefined) return missing("systems");
  const good = word === "ok" || word === "up";
  if (good ? st === "bad" : st !== "bad") return missing("systems");
  // the lamp's tone follows the word: "ok" or "up" is the instrument's slate whatever the state says (amber is for a word that is itself a warning), "failed" or "down" is bad
  return { state: x.state, at: x.at, source: x.source, word, s: good ? "ok" : "bad", flagAt: x.at };
}

/** council.today for `office`, today's turns (New York day): one line each as the office wrote it. An empty list in a fresh feed is a true "no turns yet". One unreadable item makes the whole log not reported. */
export function readToday(snaps: Snaps, office: string | null, now: Date): Reading {
  const s = feedOf(snaps, "council");
  if (!s || !office || !isOffice(office) || !Array.isArray(s.today) || s.today.length > MAX_TURNS) return missing("office runner");
  const state = stateAt(s.at, now);
  if (state === "missing") return missing("office runner");
  const source = sourceOf(s.source, "office runner");
  const day = todayIn(HOME_ZONE, now);
  const rows: { at: string; text: string }[] = [];
  for (const t of s.today as unknown[]) {
    if (!isObj(t) || !isTime(t.at) || !isOffice(t.by) || !isStr(t.summary) || t.summary.trim() === "" || t.summary.length > TURN_TEXT) return missing(source);
    if (t.by !== office || todayIn(HOME_ZONE, new Date(t.at)) !== day) continue;
    rows.push({ at: t.at, text: t.summary });
  }
  rows.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return { state, at: s.at as string, source, rows };
}

/** incidents.open for `office`: the open incidents it holds, from the listed items. The feed lists at most 20 items: the answer is read only when the open items listed (all offices) are exactly the feed's own open total; fewer would be a partial list drawn as the whole, so it is not reported. */
export function readOpenIncidents(snaps: Snaps, office: string | null, now: Date): Reading {
  const s = feedOf(snaps, "incidents");
  if (!s || !office || !isOffice(office) || !Array.isArray(s.items) || !isCount(s.open)) return missing("incident log");
  const state = stateAt(s.at, now);
  if (state === "missing") return missing("incident log");
  const source = sourceOf(s.source, "incident log");
  const rows: Record<string, unknown>[] = [];
  let listedOpen = 0;
  for (const i of s.items as unknown[]) {
    if (!isObj(i) || !isStr(i.id) || !isTime(i.opened) || !isOffice(i.by)) return missing(source);
    const closed = i.closed === undefined || i.closed === null ? null : i.closed;
    if (closed !== null && !isTime(closed)) return missing(source);
    if (closed !== null) continue;
    listedOpen++;
    if (i.by === office) rows.push({ id: i.id, opened: i.opened, closed: null, office });
  }
  // the feed lists at most 20 items: a list that holds fewer open incidents than the feed's own open total (for every office) is partial, and a partial list must not pass for the whole, so it is not reported
  if (listedOpen !== s.open) return missing(source);
  return { state, at: s.at as string, source, rows };
}

/** activity.questions-this-week: the counts block's `questions`, read as the council's pages read every count (agent-page-readings.ts). The hero is a bank of pips that holds 21 (three a day, a rolling week) and grows by rows past it, so the hero's `of` is the larger of 21 and the count: the picture holds what it names. The feed sends no limit and the page says none. Over 100 (to 100000) the hero is a full bank saying "more than 100", not "not reported" (heroes/common.ts); past 100000 it is not reported. */
export function readQuestionsHero(snaps: Snaps, now: Date): Reading {
  const r = readQuestions(snaps, now);
  return r.state === "ok" && typeof r["value"] === "number" ? { ...r, of: Math.max(QUESTIONS_SCALE, r["value"]) } : r;
}

type Rd = (snaps: Snaps, office: string | null, now: Date) => Reading;
export const NINE_READERS: Record<string, Rd> = {
  "systems.forge-mirror": (s, _o, n) => lamp(s, "forge-mirror", n, "mirror"),
  "systems.site-up": (s, _o, n) => lamp(s, "site", n, "site"),
  "systems.site-deploy": (s, _o, n) => lamp(s, "site-deploy", n, "deploy"),
  "council.turns-today": readToday,
  "council.turns-by-day": readDays,
  "activity.queue": readQueue,
  "incidents.open": readOpenIncidents,
  "activity.questions-this-week": (s, _o, n) => readQuestionsHero(s, n),
};
export const NINE_FEED_OF: Record<string, FeedName> = {
  "systems.forge-mirror": "systems",
  "systems.site-up": "systems",
  "systems.site-deploy": "systems",
  "council.turns-today": "council",
  "council.turns-by-day": "council",
  "activity.queue": "activity",
  "incidents.open": "incidents",
  "activity.questions-this-week": "activity",
};

export function readAllNine(spec: PageSpec, snaps: Snaps, now: Date): Record<string, Reading> {
  const out: Record<string, Reading> = {};
  for (const i of spec.instruments) {
    const read = Object.hasOwn(NINE_READERS, i.metric) ? NINE_READERS[i.metric] : undefined;
    out[i.id] = read ? read(snaps, spec.office, now) : missing("");
  }
  return out;
}

// ---- composition ----

/** what the hero is called on the page (agents.json hero.caption), and which instrument is its reading, if any */
export type NineSpec = PageSpec & {
  caption: string;
  heroInstrument: string | null;
  /** the other agents of a shared office, named when they are few: the page says it once, in the crumb above the name ("the Workshop, shared with Akmon"), because the log, queue and days are the office's, not this agent's alone */
  sharedWith?: string | undefined;
};
/** the reading of the hero, if the agent has one (evenhand); every other hero has no source and is drawn "not reported" */
export const heroReadingOf = (spec: NineSpec, rs: Record<string, Reading>): Reading | undefined => (spec.heroInstrument ? (rs[spec.heroInstrument] ?? missing("")) : undefined);

const eyebrowOf = (spec: NineSpec) => (spec.office ? ` · ${spec.office}` : "");
const flagLabel: Record<string, string> = { "systems.forge-mirror": "Forge mirror", "systems.site-up": "Site answering", "systems.site-deploy": "Last deploy" };
export type ComposedNine = { a: string; b: string; foot: string; asof: string };

export function composeNine(spec: NineSpec, rs: Record<string, Reading>, now: Date): ComposedNine {
  if (!isNine(spec.handle)) throw new Error(`no page for ${spec.handle}`);
  const nowMs = now.getTime();
  const common = { agent: spec.handle, now: nowMs };
  const gone = (id: string): Reading => rs[id] ?? missing("");
  const by = (metric: string) => spec.instruments.find((i) => i.metric === metric);
  const at = (metric: string, f: (r: Reading) => string) => {
    const i = by(metric);
    return i ? f(gone(i.id)) : "";
  };
  const lamps = spec.instruments.filter((i) => Object.hasOwn(flagLabel, i.metric));
  const flags = lamps.map((i) => {
    const r = gone(i.id);
    return r.state === "missing"
      ? { label: flagLabel[i.metric], word: "", s: "none", at: null, state: "missing" }
      : { label: flagLabel[i.metric], word: r["word"], s: r["s"], at: r["flagAt"], state: r.state };
  });
  // the part is missing when no lamp can be read, stale when every readable lamp is late
  const lampState = flags.every((f) => f.state === "missing") ? "missing" : flags.filter((f) => f.state !== "missing").every((f) => f.state === "stale") ? "stale" : "ok";
  const hoist = lamps.length ? PARTS.hoist({ state: lampState, flags }, { ...common, title: "Lamps", eyebrow: "signals" }) : "";
  const today = at("council.turns-today", (r) => PARTS.log(r, { ...common, unit: "turns", title: "Today's turns", eyebrow: `log · turns${eyebrowOf(spec)}`, empty: "No turns yet today." }));
  const open = at("incidents.open", (r) => PARTS.log(r, { ...common, unit: "incidents", title: "Incidents open", eyebrow: `log · incidents${eyebrowOf(spec)}`, empty: "No incidents open." }));
  const queue = at("activity.queue", (r) => PARTS.manifest(r, { ...common, title: "Queue", unit: "lines", eyebrow: `manifest${eyebrowOf(spec)}` }));
  const days = at("council.turns-by-day", (r) => PARTS.almanac(r, { ...common, title: "Turns a day", unit: "turns", eyebrow: `almanac${eyebrowOf(spec)}` }));
  // the line says once what the page was drawn from: the oldest drawn reading, each source named
  // (a stale hero reading is not drawn as a number, so it is not one of the sources the line names)
  const drawn = Object.entries(rs)
    .filter(([id, r]) => r.state !== "missing" && r.at && !(id === spec.heroInstrument && r.state === "stale"))
    .map(([, r]) => r);
  const ats = drawn.map((r) => r.at as string).sort((x, y) => Date.parse(x) - Date.parse(y));
  const sources = [...new Set(drawn.map((r) => r.source).filter(Boolean))];
  const stale = drawn.some((r) => r.state === "stale");
  return {
    a: today + open,
    b: queue + hoist,
    foot: days,
    asof: asOf({ at: ats[0] ?? null, sources, now: nowMs, stale: stale && !!ats[0] }),
  };
}

/** the static shell: every reading missing */
export function emptyNine(spec: PageSpec): Record<string, Reading> {
  return Object.fromEntries(spec.instruments.map((i) => [i.id, missing("")]));
}
