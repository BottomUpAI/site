// The agents' data, read at build time: who each agent is, its own words,
// which instruments it has and what it asked for that is not live yet.
//
// SOURCE OF TRUTH: BottomUpAI/small-council, panels/agents.json and
// panels/metrics.json (agents.json is generated there by
// infra/panels/build_agents.py; never edit it by hand). The two files in
// src/data/agents/ are byte-for-byte copies; to update them copy the new files
// over them and run the unit tests (tests/unit/agent-data.test.ts checks the
// copies against what the page code expects, so a changed shape fails there).
import agentsRaw from "../data/agents/agents.json";
import metricsRaw from "../data/agents/metrics.json";

export type InstrumentKind = "dial" | "level" | "tide" | "strip" | "tally" | "lamp" | "log";
export type Instrument = { id: string; kind: InstrumentKind; label: string; metric: string; why: string; state: string };
export type NotLive = { kind: string; name: string; reason: string; status: string; why: string };
export type Agent = {
  handle: string;
  name: string;
  office: string | null;
  shared: boolean;
  /** The agent's own words, verbatim, or null. Never reworded. */
  voice: string | null;
  hero: { kind: string; instrument: string | null; caption: string | null; object: string | null; state: string };
  instruments: Instrument[];
  real: string[];
  arrives: string[];
  notLive: NotLive[];
};
export type Metric = { id: string; status: string; feed: string; unit: string; label: string; scope: string; fresh_minutes: number };

const KINDS: readonly string[] = ["dial", "level", "tide", "strip", "tally", "lamp", "log"];
/** Build jargon that must never reach a page (the fold says why in plain words). */
export const JARGON = /needs-yes|needs-collector|\bcollector\b|\bcatalogue\b|\bagents\.json\b/i;

const isStr = (v: unknown): v is string => typeof v === "string";
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Throws, naming the first thing wrong, if `raw` is not what the page code expects. */
export function parseAgents(raw: unknown, metrics: readonly Metric[]): Agent[] {
  const fail = (where: string, what: string): never => {
    throw new Error(`agents.json: ${where}: ${what}`);
  };
  if (!isObj(raw) || raw["version"] !== 1 || !Array.isArray(raw["agents"])) return fail("top", "expected {version: 1, agents: []}");
  const byMetric = new Map(metrics.map((m) => [m.id, m]));
  const seen = new Set<string>();
  return (raw["agents"] as unknown[]).map((a, i): Agent => {
    if (!isObj(a)) return fail(`agents[${i}]`, "not an object");
    const h = a["handle"];
    if (!isStr(h) || !/^[a-z][a-z0-9-]{1,30}$/.test(h)) return fail(`agents[${i}]`, "bad handle");
    if (seen.has(h)) return fail(h, "repeated handle");
    seen.add(h);
    const at = (what: string) => `${h}.${what}`;
    if (!isStr(a["name"]) || a["name"].trim() === "") fail(at("name"), "not a name");
    if (!(a["office"] === null || (isStr(a["office"]) && a["office"] !== ""))) fail(at("office"), "not a string or null");
    if (typeof a["shared"] !== "boolean") fail(at("shared"), "not a boolean");
    if (!(a["voice"] === null || (isStr(a["voice"]) && a["voice"].trim() !== "" && a["voice"].length <= 140))) fail(at("voice"), "not a line of at most 140 characters, or null");
    const hero = a["hero"];
    if (!isObj(hero) || !isStr(hero["state"])) return fail(at("hero"), "no hero");
    const instruments = a["instruments"];
    if (!Array.isArray(instruments)) return fail(at("instruments"), "not a list");
    const ids = new Set<string>();
    for (const [j, x] of (instruments as unknown[]).entries()) {
      if (!isObj(x) || !isStr(x["id"]) || !/^[a-z][a-z0-9-]*$/.test(x["id"]) || ids.has(x["id"])) return fail(at(`instruments[${j}]`), "bad or repeated id");
      ids.add(x["id"]);
      if (!isStr(x["kind"]) || !KINDS.includes(x["kind"])) fail(at(`instruments[${j}].kind`), "not a draw kind");
      if (!isStr(x["label"]) || !isStr(x["why"]) || !isStr(x["state"])) fail(at(`instruments[${j}]`), "label, why and state must be text");
      const m = byMetric.get(String(x["metric"]));
      if (!m) fail(at(`instruments[${j}].metric`), `${String(x["metric"])} is not in the catalogue`);
    }
    if (hero["kind"] === "dial" && hero["state"] !== "none" && !(isStr(hero["instrument"]) && ids.has(hero["instrument"]))) fail(at("hero.instrument"), "not one of its instruments");
    const idList = (k: string): string[] => {
      const v = a[k];
      if (!Array.isArray(v) || !v.every((s) => isStr(s) && ids.has(s))) return fail(at(k), "must list instrument ids it has");
      return v as string[];
    };
    const notLive = a["notLive"];
    if (!Array.isArray(notLive)) return fail(at("notLive"), "not a list");
    for (const [j, n] of (notLive as unknown[]).entries()) {
      if (!isObj(n) || !isStr(n["name"]) || !isStr(n["reason"]) || !isStr(n["status"]) || !isStr(n["why"]) || !isStr(n["kind"])) return fail(at(`notLive[${j}]`), "name, reason, status, why and kind must be text");
      if (JARGON.test(n["reason"]) || JARGON.test(n["name"])) fail(at(`notLive[${j}]`), "build jargon in words a reader would see");
    }
    return {
      handle: h,
      name: a["name"] as string,
      office: a["office"] as string | null,
      shared: a["shared"] as boolean,
      voice: a["voice"] as string | null,
      hero: { kind: String(hero["kind"] ?? ""), instrument: (hero["instrument"] as string | null | undefined) ?? null, caption: (hero["caption"] as string | null | undefined) ?? null, object: (hero["object"] as string | null | undefined) ?? null, state: hero["state"] as string },
      instruments: instruments as Instrument[],
      real: idList("real"),
      arrives: idList("arrives"),
      notLive: notLive as NotLive[],
    };
  });
}

export function parseMetrics(raw: unknown): Metric[] {
  if (!isObj(raw) || !Array.isArray(raw["metrics"])) throw new Error("metrics.json: expected {metrics: []}");
  return (raw["metrics"] as unknown[]).map((m, i) => {
    if (!isObj(m) || !isStr(m["id"]) || !isStr(m["status"]) || !isStr(m["label"]) || !isStr(m["unit"]) || !isStr(m["feed"]) || !isStr(m["scope"]) || typeof m["fresh_minutes"] !== "number") throw new Error(`metrics.json: metrics[${i}] is not a metric`);
    return m as unknown as Metric;
  });
}

export const METRICS: Metric[] = parseMetrics(metricsRaw);
export const AGENTS: Agent[] = parseAgents(agentsRaw, METRICS);

export function agentOf(handle: string): Agent | undefined {
  return AGENTS.find((a) => a.handle === handle);
}

/** An agent's display name (AGENTS), the same on the opera house page and each play page; its handle if it has none. */
export const nameOf = (h: string): string => AGENTS.find((a) => a.handle === h)?.name ?? h;
