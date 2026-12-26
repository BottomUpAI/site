// The weather map (/research/weather-map/), as the research room holds its pages: every number in the page's words is in one of its
// facts (src/research/weather-map/facts.ts); the table of stations it shows with scripts off is the saved day's own reports,
// worked out again here; the shipped script asks nothing of any host but this site, and reads the feed only from FEED. The
// prototype's notes are private: with WEATHER_MAP_SOURCES naming its folder, every quote is found in them; CI skips that part.
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { WEATHER_MAP_FACTS as F } from "../../src/research/weather-map/facts";
import { FEED } from "../../src/research/weather-map/feed";
import { PIECE } from "../../src/research/weather-map/piece";

const dir = new URL("../../src/research/weather-map/", import.meta.url);
const read = (f: string) => readFileSync(new URL(f, dir), "utf8");
const js = read("page.js");
const css = read("page.css");
const astro = readFileSync(new URL("../../src/pages/research/weather-map/index.astro", import.meta.url), "utf8");
type Ob = { slp?: number | null; t?: number | null; td?: number | null };
const day = JSON.parse(read("day.json")) as { hours: string[]; stations: { id: string; name: string; state: string }[]; obs: Record<string, Record<string, Ob>>; forecast: Record<string, { city: string; name: string; text: string }> };
const still = JSON.parse(read("still.json")) as {
  still: { width: number; height: number };
  hour: string; dateLine: string; reporting: number; stations: number; sheets: number;
  synopsis: { head: string; text: string }; indications: { city: string; name: string; text: string }[];
  rows: ({ district: string } | { id: string; station: string; missing: boolean; cells: string[] })[];
};

// The page's words: its template with the expressions (the still's figures, tested below) and the tags taken out.
function words(src: string) {
  let t = src.split(/^---$/m)[2]!.replace(/<script>[\s\S]*?<\/script>/g, "");
  let out = "", depth = 0;
  for (const c of t) { if (c === "{") depth++; else if (c === "}") depth--; else if (!depth) out += c; }
  return out.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");
}
const NUM = /\d[\d,]*(?:\.\d+)?/g;
const nums = (t: string) => [...t.matchAll(NUM)].map((m) => m[0].replace(/,+$/, ""));
const text = [words(astro), PIECE.title, PIECE.line, PIECE.description].join(" | ");

test("every number in the page's words is in a quote, a figure from its data or one of its rules", () => {
  const known = new Set(nums([...F.quotes, ...F.data, ...F.rules, ...F.unsourced].join(" | ")).flatMap((n) => [n, ...n.split(",")]));
  expect([...new Set(nums(text))].filter((n) => !known.has(n))).toEqual([]);
  for (const p of [...F.data, ...F.rules, ...F.unsourced]) expect(text, p).toContain(p);
});

describe("the figures agree with the saved day", () => {
  const last = day.hours.length - 1;
  test("the saved day: 48 hours, 132 stations, six sheets, the newest on 25 December 2026 at 8 p.m., 75th meridian time", () => {
    expect(day.hours).toHaveLength(48);
    expect(day.stations).toHaveLength(132);
    expect(still.stations).toBe(132);
    expect(still.sheets).toBe(Math.floor((last - 7) / 8) + 1);
    expect(still.sheets).toBe(6);
    expect(still.hour).toBe(day.hours[last]);
    const est = new Date(Date.parse(day.hours[last]!) - 5 * 3600e3);
    expect(`${est.getUTCDate()} December ${est.getUTCFullYear()}`).toBe(F.data[0]);
    expect(still.dateLine).toBe("Friday, December 25, 2026\u20148 P. M.");
    expect(still.reporting).toBe(day.stations.filter((s) => day.obs[s.id]?.[day.hours[last]!]).length);
  });
  test("the indications are the service's words, verbatim", () => {
    expect(still.indications).toEqual(Object.values(day.forecast).map(({ city, name, text }) => ({ city, name, text })));
    expect(still.indications).toHaveLength(12);
  });

  // the table's cells worked out again from the reports, signed as the 1886 sheet signs them ("+.06", "—.09", "+ 6")
  const inHg = (h: number) => h / 33.8639;
  const F_ = (c: number) => (c * 9) / 5 + 32;
  const sg = (v: number, dg: number) => { const a = Math.abs(v).toFixed(dg).replace(/^0\./, "."); return +a === 0 ? a : (v > 0 ? "+" : "\u2014") + (dg === 0 && Math.abs(v) < 9.5 ? "\u2009" : "") + a; };
  const ob = (id: string, i: number) => (i >= 0 && day.obs[id]?.[day.hours[i]!]) || null;
  const stations = still.rows.filter((r): r is Extract<typeof r, { id: string }> => "id" in r);
  test("every station once, in a district", () => {
    expect(stations.map((r) => r.id).sort()).toEqual(day.stations.map((s) => s.id).sort());
    expect(still.rows[0]).toHaveProperty("district");
  });
  test.each(stations)("$station", (r) => {
    const o = ob(r.id, last), o8 = ob(r.id, last - 8), o24 = ob(r.id, last - 24);
    expect(r.missing).toBe(!o);
    if (!o) return expect(r.cells).toEqual([".\u2014", "\u2014", "\u2014", "\u2014", "\u2014"]);
    const p = o.slp != null ? inHg(o.slp) : null;
    expect(r.cells).toEqual([
      p != null ? p.toFixed(2) : "\u2014",
      p != null && o8?.slp != null ? sg(p - inHg(o8.slp), 2) : "\u2014",
      o.t != null ? String(Math.round(F_(o.t))) : "\u2014",
      o.t != null && o24?.t != null ? sg(Math.round(F_(o.t) - F_(o24.t)), 0) : "\u2014",
      o.td != null ? sg(Math.round(F_(o.td)), 0).replace(/^\+\u2009?/, "") : "\u2014",
    ]);
  });
});

describe("what the page loads and asks", () => {
  test("no weather service and no outside host in the shipped script; the feed only from FEED, the saved day as a fallback", () => {
    expect(js).not.toMatch(/api\.weather\.gov|aviationweather|open-meteo|localStorage/i);
    expect(js.replace("http://www.w3.org/2000/svg", "")).not.toMatch(/https?:\/\//);
    const fetches = [...js.matchAll(/\bfetch\(([^,)]+)/g)].map((m) => m[1]!.trim());
    expect(fetches.sort()).toEqual(["DAY", "DAY", "GEO", "url"].sort());
    // the one helper that takes a url is only ever called with the feed's own files
    const calls = [...js.matchAll(/\bfetchJson\(([^,)]+)/g)].map((m) => m[1]!.trim()).filter((c) => c !== "url");
    expect(calls.sort()).toEqual(["FEED + \"feed-status.json\"", "FEED + \"today.json\""]);
    expect(js).toContain('import { FEED } from "./feed"');
    expect(js).toMatch(/return \(await fetch\(DAY\)\)\.json\(\)/);
    expect(FEED).toBe("/live/v1/weather/"); // the publisher's fixed prefix (a role may write live/v1/* only), same origin: connect-src 'self' covers it
    expect(js).toContain("const liveWanted = () => false");
  });
  test("the saved day and the outlines are files the bundler hashes, not inline", () => {
    expect(js).toContain('import DAY from "./day.json?url"');
    expect(js).toContain('import GEO from "./geo.json?url"');
    expect(read("page.html")).not.toMatch(/<script|application\/json/);
    expect(existsSync(new URL("still.webp", dir))).toBe(true);
    // budgets.json counts what the page's html loads; these two the script fetches, so they are held here
    const kb = (["day.json", "geo.json"] as const).reduce((n, f) => n + statSync(new URL(f, dir)).size, 0) / 1024;
    expect(kb).toBeLessThan(1100);
  });
  test("every rule of the sheet's style is scoped under .wm, and nothing styles html or body", () => {
    const sels = [...css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@keyframes[^{]+\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, "").matchAll(/([^{}@]+)\{[^{}]*\}/g)].flatMap((m) => m[1]!.split(",").map((s) => s.trim()));
    expect(sels.length).toBeGreaterThan(15);
    expect(sels.filter((s) => !s.startsWith(".wm"))).toEqual([]);
  });
  test("nothing private: no paths, hosts, or anything about a person", () => {
    for (const t of [js, astro, JSON.stringify(still), JSON.stringify(F), JSON.stringify(PIECE)]) {
      expect(t).not.toMatch(/\/home\/|\/tmp\/|small-council|lefford|goldentooth|ntfy|\w\.local\b|\b(Nathan|Nate)\b|\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/i);
    }
  });
});

const sources = process.env["WEATHER_MAP_SOURCES"];
describe.skipIf(!sources)("against the prototype's notes (WEATHER_MAP_SOURCES)", () => {
  test("every quote is in them", () => {
    const t = ["README.md", "STUDY.md", "ops/weather-print-feed.timer", "src/freshness.js"].map((f) => join(sources!, f)).filter(existsSync)
      .map((p) => readFileSync(p, "utf8")).join(" ").replace(/\*\*/g, "").replace(/\s+/g, " ");
    expect(F.quotes.filter((q) => !t.includes(q.replace(/\s+/g, " ")))).toEqual([]);
  });
});
