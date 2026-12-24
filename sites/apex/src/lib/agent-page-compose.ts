// Composes an agent's page from readings, as strings: the hero, the book (a log
// and a scale and a queue on the leaves, the almanac across the foot), the one
// source-and-time line. The same functions run at build time (with every reading
// missing: the page's static shell, "not reported" everywhere) and in the browser
// (src/scripts/agent-page.ts, with the readings the feeds gave). Pure: `now` is a
// parameter, every dynamic value passes through the kit's escaping.
//
// A page composes from the agent's own data (agents.json: its instruments and what
// they read) and a PLAN here that says where each instrument goes. One plan today:
// Rook's. The next agents add theirs.
import * as D from "@bottomuplabs/ui/agents/draw";
import { asOf, PARTS } from "@bottomuplabs/ui/agents/parts";
import { READERS, type Reading, type Snaps } from "./agent-page-readings.ts";

type Slot = "a" | "b" | "foot";
export type Plan = {
  /** the hero: a dial, with its own lamp in its reading column */
  hero: {
    id: string;
    name: string;
    unit: string;
    word: string;
    lamp?: string;
    /** instruments drawn in the hero's reading column, under the lamp */
    also?: string[];
    /** the dial's scale is the page's choice, not a limit: do not say "of N" */
    noOf?: boolean;
    /** a value above the scale is drawn as given, the needle pinned */
    pin?: boolean;
    /** the agent's `why` line is its own words (false: it is not drawn as a ◆ turn) */
    quote?: boolean;
  };
  a: string[];
  b: string[];
  foot: string[];
};
/** Where each instrument goes, by agent. Ids are agents.json instrument ids. */
export const PLANS: Record<string, Plan> = {
  // the alerts scale sits in the hero's column (it is short, and the leaves then hold one block each, of about one height)
  rook: { hero: { id: "nodes", name: "Nodes ready", unit: "nodes", word: "ready", lamp: "gitops", also: ["alerts"] }, a: ["incidents"], b: ["queue"], foot: ["days"] },
  // the whole council's slice: the crowd of the house and who is on watch in its office on the left, the queue on the right, its turns across the foot
  postern: { hero: { id: "waiting", name: "Waiting on him", unit: "items", word: "waiting on him", noOf: true, pin: true }, a: ["crowd", "now"], b: ["queue"], foot: ["turns"] },
  // the Workshop's builder: one dial and nothing else is real yet (no words of its own on file, so none are shown)
  akmon: { hero: { id: "builds", name: "Builds today (UTC day)", unit: "builds", word: "used today (UTC day)", pin: true, quote: false }, a: [], b: [], foot: [] },
};

/** What an agent page needs to compose: the instruments (id, metric, the agent's own `why`) and its office. */
export type PageSpec = { handle: string; name: string; office: string | null; shared?: boolean; /** the agent's own line, shown under its name: with one, the hero says nothing of its own (one quote a page) */ hasVoice?: boolean; instruments: { id: string; metric: string; why: string }[] };
export type Composed = { hero: string; a: string; b: string; foot: string; asof: string };

const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
const dealt = (spec: PageSpec, id: string) => spec.instruments.find((i) => i.id === id);

/** a missing reading of every instrument: the static shell */
export function emptyReadings(spec: PageSpec): Record<string, Reading> {
  return Object.fromEntries(spec.instruments.map((i) => [i.id, { state: "missing", at: null, source: "" } as Reading]));
}
/** every reading of the page, from the feeds' snapshots */
export function readAll(spec: PageSpec, snaps: Snaps, now: Date): Record<string, Reading> {
  const out: Record<string, Reading> = {};
  for (const i of spec.instruments) {
    const read = READERS[i.metric];
    out[i.id] = read ? read(snaps, spec.office, now) : ({ state: "missing", at: null, source: "" } as Reading);
  }
  return out;
}

const WINDOW = "24 hours";
function part(id: string, r: Reading, spec: PageSpec, nowMs: number): string {
  const office = spec.office ?? "";
  const common = { agent: spec.handle, now: nowMs };
  switch (id) {
    case "incidents":
      return PARTS.log(r, { ...common, unit: "incidents", title: "Incidents", eyebrow: `log · incidents, ${office}`, empty: "No incidents in this book." });
    case "alerts":
      return PARTS.scale(r, { ...common, title: "Alerts firing", unit: "alerts", eyebrow: "scale", window: WINDOW, count: true });
    case "queue":
      return PARTS.manifest(r, { ...common, title: "Queue", unit: "lines", eyebrow: `manifest · ${office}${spec.shared ? ", shared" : ""}` });
    case "days":
    case "turns":
      return PARTS.almanac(r, { ...common, title: "Turns a day", unit: "turns", eyebrow: `almanac · ${office}${spec.shared ? ", shared" : ""}`, none: `${cap(office)} filed no turns` });
    case "crowd":
      return PARTS.watchBill(r, { ...common, title: "The whole house", slot: "hour", unit: "agents", peakWord: "busiest", eyebrow: "watch bill · 24 hours, every office together" });
    case "now":
      return PARTS.scale(r, { ...common, title: "Working now", unit: "agents", eyebrow: `scale · ${office}${spec.shared ? ", shared" : ""}`, count: true });
    default:
      return "";
  }
}

/** The hero: a dial and the agent's lamp, in one plate. The agent's own words appear once on a page: its voice under the name if it has one, else (here) its `why` for this instrument, as a ◆ turn. */
function hero(spec: PageSpec, plan: Plan, rs: Record<string, Reading>, nowMs: number): string {
  const h = plan.hero;
  const r = rs[h.id] ?? ({ state: "missing", at: null, source: "" } as Reading);
  const aria = r.state === "missing" ? `${h.name}: not reported.` : `${h.name}: ${String(r["value"])}${h.noOf ? "" : ` of ${String(r["of"])}`} ${h.unit}${r.state === "stale" ? ", stale" : ""}.`;
  const d = D.KINDS.dial(r, { hero: true, noOf: h.noOf, pin: h.pin, agent: spec.handle, unit: h.unit, word: h.word, aria, id: `hero-${spec.handle}`, now: nowMs });
  const body = d.body && d.body.object !== undefined ? { object: d.body.object, read: d.body.read } : { object: String(d.body) + (d.readout || ""), read: d.lead || "", wide: true };
  const lampSpec = h.lamp ? dealt(spec, h.lamp) : undefined;
  const lamp = lampSpec && rs[lampSpec.id] ? lampPart(rs[lampSpec.id]!, lampSpec.id, nowMs, spec) : "";
  const why = spec.hasVoice || h.quote === false ? undefined : dealt(spec, h.id)?.why;
  const words = why ? `<div class="said-by heroline"><span class="label">◆ ${D.esc(spec.name.toUpperCase())}</span><p class="said">${D.esc(why)}</p></div>` : "";
  const also = (h.also ?? []).map((id) => part(id, rs[id] ?? ({ state: "missing", at: null, source: "" } as Reading), spec, nowMs)).join("");
  const html = D.frame({ name: h.name, state: r.state, body, reading: "", details: null, hero: true, col: d.col, kind: "dial", sentence: "", aside: lamp + words + also }) as string;
  // the plate's own reading line is the one-per-block stamp the page says once, below (asOf)
  return html.replace('<p class="reading"></p>', "");
}
function lampPart(r: Reading, id: string, nowMs: number, spec: PageSpec): string {
  const label = id === "gitops" ? "GitOps" : cap(id);
  const flags = r.state === "missing" ? [] : [{ label, word: r["word"], s: r["s"], at: r.at, state: r.state }];
  return PARTS.hoist(r.state === "missing" ? { state: "ok", flags: [{ label, word: "", s: "none", at: null }] } : { state: r.state, flags }, { agent: spec.handle, compact: true, now: nowMs });
}

/** All the page's drawn blocks and its one source-and-time line. */
export function compose(spec: PageSpec, rs: Record<string, Reading>, now: Date): Composed {
  const plan = PLANS[spec.handle];
  if (!plan) throw new Error(`no plan for ${spec.handle}`);
  const nowMs = now.getTime();
  const side = (slot: Slot) => plan[slot].map((id) => part(id, rs[id] ?? ({ state: "missing", at: null, source: "" } as Reading), spec, nowMs)).join("");
  // the line says once what the page was drawn from: the oldest drawn reading's time, and each source named
  const drawn = Object.values(rs).filter((r) => r.state !== "missing" && r.at);
  const ats = drawn.map((r) => r.at as string).sort((x, y) => Date.parse(x) - Date.parse(y));
  const oldest = ats[0];
  const sources = [...new Set(drawn.map((r) => r.source).filter(Boolean))];
  const stale = drawn.some((r) => r.state === "stale");
  return {
    hero: hero(spec, plan, rs, nowMs),
    a: side("a"),
    b: side("b"),
    foot: side("foot"),
    asof: asOf({ at: oldest ?? null, sources, now: nowMs, stale: stale && !!oldest }),
  };
}

/** The "What is not live yet" note (the "fold": it began as a disclosure, and is now plain text): each ask in the agent's words of reason, plain. Once per page. Empty when there is nothing to say. */
export function notLiveFold(items: { name: string; reason: string }[], arrives: (string | { id: string; label: string })[]): string {
  if (items.length === 0 && arrives.length === 0) return "";
  const lis = [
    ...items.map((n) => `<li><b>${D.esc(n.name)}.</b> ${D.esc(n.reason)}</li>`),
    ...arrives.map((a) => {
      const { id, label } = typeof a === "string" ? { id: "", label: a } : a;
      // `data-reading` lets the page's script take the line out once that reading arrives and is drawn
      return `<li${id ? ` data-reading="${D.esc(id)}"` : ""}><b>${D.esc(cap(label))}.</b> Not reported yet: this number is waiting for the live feed.</li>`;
    }),
  ].join("");
  // plain text, open, once: a heading and a short list (never a disclosure the reader has to open to learn what is missing)
  return `<section class="fold notlive" aria-labelledby="notlive-h"><h2 id="notlive-h" class="foldh">What is not live yet</h2><div class="foldbody"><ul>${lis}</ul></div></section>`;
}
