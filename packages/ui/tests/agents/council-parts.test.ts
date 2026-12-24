// The council page's parts under hostile readings and hostile strings: missing is never zero, a true zero is printed, a null is a hatched
// cell, nothing runs, no style attribute, every id is [A-Za-z0-9-] only, and no raw copy of a payload reaches the markup.
import { describe, expect, test } from "vitest";
import { COUNCIL_PARTS, packRows } from "../../src/agents/council-parts";

const P: Record<string, (r: any, o?: any) => string> = COUNCIL_PARTS;
const PAY = ["<script>alert(1)</script>", '"><svg onload=x>', "&amp;", "'", '"onfocus="x', "</title><b>"].map((p) => `ZQ${p}ZQ`);
const win = (v: any, label = "16h", card = "2 at once") => ({ v, label, card });
const windows = (n = 24, f = (i: number) => (i * 3) % 5) => Array.from({ length: n }, (_, i) => win(f(i), `${i}h`, `${f(i)} at once · ${i}h`));
const READ: Record<string, any[]> = {
  bigFigure: [{ state: "ok", n: 6, unit: "agents working now" }, { state: "ok", words: "none reported working", notes: ["laptop not reporting"] }, { state: "stale", n: 0, unit: "agents working now" }],
  onWatch: [{ state: "ok", items: [{ label: "session", n: 1 }, { label: "building", n: 2 }], total: { label: "all together", n: 3 } }],
  hall: [{ state: "ok", lamp: true, windows: windows() }, { state: "stale", windows: windows(12) }, { state: "ok", windows: [win(2, "now")] }, { state: "ok", windows: windows(24).map((w, i) => (i === 3 ? { ...w, v: null, card: "not reported yet" } : w)) }],
};
const turn = (x: any, card = "the Workshop · 09:05 · built it") => ({ x, card });
const lane = (label = "the Workshop", turns: any[] = [turn(0.4)]) => ({ label, turns });
const row = (o: any = {}) => ({ at: "2026-12-21T14:05:00Z", shown: "09:05", by: "the Workshop", text: "Built it.", ...o });
READ.lanes = [{ state: "ok", lanes: [lane(), lane("the Castellan", [turn(0.1), turn(0.11), turn(0.12), turn(0.9)])], nowX: 0.6 }, { state: "stale", lanes: [lane()] }];
READ.turnLog = [{ state: "ok", rows: [row(), row({ check: "passed" }), row({ check: "held" }), row({ check: "sent back, then passed" }), row({ check: "approved" })] }, { state: "ok", rows: [] }];
const three = (o = 1, h = 2, f = 3) => ({ open: o, held: h, finished: f });
const fday = (label = "Nov 22", filed: any = 5, finished: any = 4) => ({ label, filed, finished });
READ.ledger = [{ state: "ok", rows: [{ label: "the Castellan", ...three(61, 24, 3) }, { label: "the Garden", ...three(3, 0, 0) }], total: three(64, 24, 3) }, { state: "stale", rows: [], total: three() }];
READ.flow = [{ state: "ok", days: [fday("Nov 21"), fday("Nov 22", null, null), fday("Nov 23", 0, 0), fday("Nov 24", 9, 1)] }, { state: "stale", days: [fday(), fday("Nov 23")] }];
const inc = (o: any = {}) => ({ id: "2026-12-19-flux-stuck", by: "the Workshop", opened: "2026-12-19T22:10:00Z", closed: null, x0: 0.9, x1: 1, ...o });
READ.incidents = [{ state: "ok", at: "2026-12-21T14:05:00Z", from: "Nov 21", items: [inc(), inc({ id: "b", closed: "2026-12-12T16:15:00Z", opened: "2026-12-12T15:30:00Z", x0: 0.4, x1: 0.42, href: "https://x.example/p" }), inc({ id: "c", bad: "backwards", x1: 0.9 }), inc({ id: "d", early: true, x0: 0, x1: 0.01, closed: "2026-11-01T00:00:00Z" })] }, { state: "ok", at: "2026-12-21T14:05:00Z", from: "Nov 21", items: [] }];
const names = Object.keys(COUNCIL_PARTS);
/** an event-handler attribute on any tag, looked for in the tags with their quoted values taken out (a value is text) */
const handlers = (html: string) => [...html.matchAll(/<[a-z][^>]*>/gi)].filter((m) => /\son\w+/i.test(m[0].replace(/"[^"]*"/g, '""')));

const hostile: any[] = [
  null, undefined, "x", 7, [], {}, { state: "missing", n: 6, unit: "x", items: [{ label: "a", n: 1 }], windows: windows() },
  { state: "ok", n: -1, unit: "x" }, { state: "ok", n: 1.5, unit: "x" }, { state: "ok", n: NaN, unit: "x" }, { state: "ok", n: "6", unit: "x" }, { state: "ok", n: 1e9, unit: "x" }, { state: "ok", n: 3 }, { state: "ok", words: "" },
  { state: "ok", items: [] , total: { label: "t", n: -1 } }, { state: "ok", items: [{ label: "", n: 1 }] }, { state: "ok", items: [{ label: "a", n: null }] }, { state: "ok", items: "x" }, { state: "ok", items: Array(50).fill({ label: "a", n: 1 }) },
  { state: "ok", windows: [] }, { state: "ok", windows: [win(null), win(null)] }, { state: "ok", windows: [win(-1), win(2)] }, { state: "ok", windows: [win(1.5), win(2)] }, { state: "ok", windows: [win("3"), win(2)] }, { state: "ok", windows: [win(NaN), win(2)] },
  { state: "ok", windows: windows(25) }, { state: "ok", windows: [win(1, ""), win(2)] }, { state: "ok", windows: [win(1, "x", ""), win(2)] }, { state: "ok", windows: [null, win(2)] }, { state: "ok", windows: [win(1, "x".repeat(40)), win(2)] }, { state: "ok", windows: "x" },
  { state: "ok", windows: [win(1), win(2)], get lamp(): boolean { throw new Error("boom"); } },
  { state: "ok", lanes: [] }, { state: "ok", lanes: [lane("", [turn(0.5)])] }, { state: "ok", lanes: [lane("a", [])] }, { state: "ok", lanes: [lane("a", [turn(-0.1)])] }, { state: "ok", lanes: [lane("a", [turn(1.5)])] }, { state: "ok", lanes: [lane("a", [turn(NaN)])] },
  { state: "ok", lanes: [lane("a", [turn("0.5")])] }, { state: "ok", lanes: [lane("a", [turn(0.5, "")])] }, { state: "ok", lanes: [null] }, { state: "ok", lanes: "x" }, { state: "ok", lanes: [lane()], nowX: 3 }, { state: "ok", lanes: [lane()], nowX: "0.5" },
  { state: "ok", lanes: [lane("a", Array.from({ length: 500 }, () => turn(0.5)))] }, { state: "ok", lanes: Array(40).fill(lane()) },
  { state: "ok", rows: [row({ at: "nope" })] }, { state: "ok", rows: [row({ shown: "" })] }, { state: "ok", rows: [row({ by: "" })] }, { state: "ok", rows: [row({ text: "" })] }, { state: "ok", rows: [null] }, { state: "ok", rows: "x" },
  { state: "ok", rows: Array.from({ length: 500 }, () => row()) }, { state: "ok", rows: [row({ check: { toString() { throw new Error("no"); } } })] },
  { state: "ok", rows: [] }, { state: "ok", rows: [{ label: "a", open: -1, held: 0, finished: 0 }] }, { state: "ok", rows: [{ label: "a", open: 1.5, held: 0, finished: 0 }] }, { state: "ok", rows: [{ label: "a", open: "1", held: 0, finished: 0 }] }, { state: "ok", rows: [{ label: "a", open: 1, held: 0 }] },
  { state: "ok", rows: [{ label: "", open: 1, held: 0, finished: 0 }] }, { state: "ok", rows: [null] }, { state: "ok", rows: Array(30).fill({ label: "a", open: 1, held: 0, finished: 0 }) }, { state: "ok", rows: [], total: { open: NaN, held: 0, finished: 0 } }, { state: "ok", rows: [{ label: "a", ...three() }], total: { open: 1e9, held: 0, finished: 0 } },
  { state: "ok", days: [] }, { state: "ok", days: [fday()] }, { state: "ok", days: [fday("a", null, null), fday("b", null, null)] }, { state: "ok", days: [fday("a", -1, 1), fday("b")] }, { state: "ok", days: [fday("a", 1.5, 1), fday("b")] }, { state: "ok", days: [fday("a", 1, null), fday("b")] }, { state: "ok", days: [fday("", 1, 1), fday("b")] },
  { state: "ok", days: [fday("a", "1", 1), fday("b")] }, { state: "ok", days: [null, fday()] }, { state: "ok", days: Array.from({ length: 100 }, () => fday()) }, { state: "ok", days: "x" },
  { state: "ok", at: "2026-12-21T14:05:00Z", from: "x", items: [inc({ x0: -1 })] }, { state: "ok", at: "2026-12-21T14:05:00Z", from: "x", items: [inc({ x0: 0.9, x1: 0.2 })] }, { state: "ok", at: "2026-12-21T14:05:00Z", from: "x", items: [inc({ opened: "nope" })] }, { state: "ok", at: "2026-12-21T14:05:00Z", from: "x", items: [inc({ closed: "nope" })] },
  { state: "ok", at: "nope", from: "x", items: [] }, { state: "ok", at: "2026-12-21T14:05:00Z", from: "", items: [] }, { state: "ok", at: "2026-12-21T14:05:00Z", from: "x", items: [inc({ href: "javascript:alert(1)" })] }, { state: "ok", at: "2026-12-21T14:05:00Z", from: "x", items: [inc({ href: 'https://x.example/"onmouseover="y' })] },
  { state: "ok", at: "2026-12-21T14:05:00Z", from: "x", items: [inc({ bad: "other" })] }, { state: "ok", at: "2026-12-21T14:05:00Z", from: "x", items: Array(200).fill(inc()) }, { state: "ok", at: "2026-12-21T14:05:00Z", from: "x", items: [inc({ id: "" })] },
  JSON.parse('{"__proto__":{"n":9},"state":"ok","windows":[{"__proto__":{"v":3},"label":"x","card":"c"}]}'),
  { state: "ok", n: { toString() { throw new Error("no"); } }, unit: { toString() { throw new Error("no"); } } },
];
const optSets: any[] = [{}, { agent: "rook", caption: "c", lead: "l", missing: "m" }, { agent: "../x", caption: 5 }];

describe("hostile readings through every council part", () => {
  test("one section, nothing printed that is not a value, nothing runs, a missing part says so with no digit", () => {
    for (const name of names) for (const [i, r] of [...hostile, ...READ[name]!].entries()) for (const o of optSets) {
      const html = P[name]!(r, o), tag = `${name} #${i}`;
      for (const bad of ["null", "undefined", "NaN", "Infinity", "[object"]) expect(html, `${tag}: holds ${bad}`).not.toContain(bad);
      expect(html, tag).not.toMatch(/ style="/);
      expect(html, tag).not.toMatch(/<script/);
      expect(handlers(html), tag).toEqual([]);
      expect(html.startsWith("<section") && html.endsWith("</section>"), `${tag}: one section`).toBe(true);
      if (/data-state="missing"/.test(html)) {
        expect(html, `${tag}: says so`).toMatch(/not reported/);
        expect(html, `${tag}: a figure`).not.toMatch(/class="(?:n|fig[^"]*|hr[^"]*)"[^>]*>\d/);
        expect(html, `${tag}: a window`).not.toMatch(/win-light|win-floor|<span class="hc"/);
      }
    }
  });
});

describe("bigFigure and onWatch", () => {
  test("a count is printed once to a reader, and a true zero is a zero", () => {
    const html = P.bigFigure!({ state: "ok", n: 0, unit: "agents working now" });
    expect(html).toContain('<span class="n" aria-hidden="true">0</span>');
    expect(html).toContain("agents working now");
  });
  test("words alone, with the notes", () => {
    const html = P.bigFigure!({ state: "ok", words: "none reported working", notes: ["laptop not reporting"] });
    expect(html).toContain("none reported working");
    expect(html).toContain("laptop not reporting");
    expect(html).not.toMatch(/class="n"/);
  });
  test("a stale reading wears the flag, and a bad count makes the figure dashes", () => {
    expect(P.bigFigure!({ state: "stale", n: 2, unit: "x" })).toContain('class="flag stale"');
    const bad = P.bigFigure!({ state: "ok", n: -2, unit: "x" });
    expect(bad).toContain('data-state="missing"');
    expect(bad).not.toMatch(/\d/);
  });
  test("the counts, then the total set apart", () => {
    const html = P.onWatch!(READ.onWatch![0]);
    expect(html).toMatch(/session <b>1<\/b>.*building <b>2<\/b>.*ow-sum">all together <b>3<\/b>/);
  });
});

describe("hall", () => {
  test("a window for each hour, in two drawings, each with a cell that carries its card", () => {
    const html = P.hall!({ state: "ok", lamp: true, windows: windows() }, { agent: "house" });
    expect(html.match(/class="hc"/g)).toHaveLength(48);
    expect(html.match(/<svg class="hallsvg wide/g)).toHaveLength(2); // two rows of twelve on a wide screen too
    expect(html.match(/<svg class="hallsvg phone/g)).toHaveLength(2); // two rows of twelve
    expect(html).toContain('data-card="3 at once · 1h"');
    expect(html).toContain('data-x="0"');
    expect(html).toContain('data-x="1"');
    expect(html).toContain("data-row data-flat");
  });
  test("the last window is the lamp only when asked, and says now", () => {
    const on = P.hall!({ state: "ok", lamp: true, windows: [win(1, "5h"), win(2, "now")] });
    expect(on).toContain("win-now");
    expect(on).toContain("nowbar");
    expect(P.hall!({ state: "ok", windows: [win(1, "5h"), win(2, "6h")] })).not.toContain("win-now");
  });
  test("a window with no reading is hatched and carries no figure; a true zero is a floor and a 0", () => {
    const html = P.hall!({ state: "ok", windows: [win(null, "1h", "not reported yet"), win(0, "2h", "0 at once"), win(3, "3h", "3 at once")] });
    expect(html).toContain("win-gap");
    expect(html).toContain("win-floor");
    expect(html).toMatch(/class="fig fig-wide">0</);
    expect(html.match(/class="fig fig-wide"/g)).toHaveLength(2);
    expect(html).toContain("not reported");
  });
  test("a window whose count is not a count is a hatched window; one without a label or a card is left out; the rest are still drawn", () => {
    for (const w of [win(1.5), win(-1), win("2")]) {
      const html = P.hall!({ state: "ok", windows: [w, win(2)] });
      expect(html).toContain('data-state="ok"');
      expect(html).toContain("win-gap");
    }
    for (const w of [win(1, ""), win(1, "x", "")]) {
      const html = P.hall!({ state: "ok", windows: [w, win(2)] });
      expect(html).toContain('data-state="ok"');
      expect(html.match(/class="hc"/g)).toHaveLength(2); // one window, in each of the two drawings
    }
    expect(P.hall!({ state: "ok", windows: [win(1, "")] })).toContain('data-state="missing"');
    expect(P.hall!({ state: "ok", windows: [win(1.5), win(null)] })).toContain('data-state="missing"'); // nothing reported at all
  });
  test("hostile strings are escaped everywhere they go", () => {
    for (const p of PAY) {
      const html = P.hall!({ state: "ok", windows: [{ v: 2, label: p.slice(0, 12), card: p, name: p }, win(3)] }, { agent: p, caption: p });
      expect(html).not.toContain(p);
      expect(html).not.toMatch(/<script/);
      expect(handlers(html)).toEqual([]);
      for (const m of html.matchAll(/\b(?:id|clip-path|fill|filter)="(?:url\(#)?([^")]*)/g)) if (/ZQ/.test(m[1]!)) expect(m[1], "an id").toMatch(/^[A-Za-z0-9-]+$/);
    }
  });
});

describe("lanes", () => {
  test("a lane for each office, a mark over each turn at its place, marks close together on rows of their own", () => {
    const html = P.lanes!(READ.lanes![0]);
    expect(html.match(/class="brow" data-row/g)).toHaveLength(2);
    expect(html.match(/class="tm"/g)).toHaveLength(5);
    expect(html).toContain('data-x="0.4"');
    expect(html.match(/data-r="(\d)"/g)!.map((m) => m.slice(8, 9))).toEqual(["0", "0", "1", "2", "0"]);
    expect(html).toContain("nowl");
    expect(html).toContain("data-grid");
  });
  test("no now line unless asked; a stale reading wears the flag", () => {
    expect(P.lanes!({ state: "ok", lanes: [lane()] })).not.toContain("nowl");
    expect(P.lanes!(READ.lanes![1])).toContain('class="flag stale"');
  });
  test("hostile strings are escaped", () => {
    for (const p of PAY) {
      const html = P.lanes!({ state: "ok", lanes: [{ label: p, turns: [{ x: 0.5, card: p, name: p }] }] });
      expect(html).not.toContain(p);
      expect(handlers(html)).toEqual([]);
    }
  });
});

describe("turnLog", () => {
  test("rows in the order given, the time in the margin, a shape after a checked turn, an unknown check no shape", () => {
    const html = P.turnLog!(READ.turnLog![0]);
    expect(html.match(/<li class="tentry"/g)).toHaveLength(5);
    expect(html.match(/class="check-mark"/g)).toHaveLength(3);
    expect(html).toContain("data-row data-flat");
    expect(html).toContain('datetime="2026-12-21T14:05:00Z">09:05<');
    expect(html).not.toContain("approved");
  });
  test("no checks, no row of check marks; no turns is a true zero in words, not a hatched frame", () => {
    expect(P.turnLog!({ state: "ok", rows: [row()] })).not.toContain("data-row");
    const none = P.turnLog!({ state: "ok", rows: [] });
    expect(none).toContain("No turns yet today.");
    expect(none).not.toContain("not reported");
  });
  test("a stale log marks each entry", () => {
    expect(P.turnLog!({ state: "stale", rows: [row()] })).toContain('data-by="the Workshop" data-stale');
  });
  test("hostile strings are escaped", () => {
    for (const p of PAY) {
      const html = P.turnLog!({ state: "ok", rows: [row({ by: p, text: p, shown: p.slice(0, 18) })] }, { empty: p });
      expect(html).not.toContain(p);
      expect(handlers(html)).toEqual([]);
    }
  });
});

describe("ledger", () => {
  test("a row for each office on one shared scale, a total on its own; every count printed, a zero too", () => {
    const html = P.ledger!(READ.ledger![0], { agent: "house" });
    expect(html.match(/<li class="mrow/g)).toHaveLength(3);
    expect(html.match(/class="f f-held"/g)).toHaveLength(3);
    expect(html).toMatch(/the Garden<\/span>.*class="f f-open">.*<span class="n">3<\/span>.*class="f f-held">.*<span class="n">0<\/span>/);
    expect(html).toContain('<span class="vh">total </span>88');
    expect(html).toContain("mrow total");
    expect(html).not.toContain("mbar"); // no bar under a row: the figures say it all
  });
  test("one count that is not a count and nothing is drawn as a number", () => {
    const html = P.ledger!({ state: "ok", rows: [{ label: "a", open: 1, held: -2, finished: 0 }] });
    expect(html).toContain('data-state="missing"');
    expect(html).not.toMatch(/\d/);
  });
  test("hostile strings are escaped", () => {
    for (const p of PAY) {
      const html = P.ledger!({ state: "ok", rows: [{ label: p, ...three() }] }, { agent: p });
      expect(html).not.toContain(p);
      expect(handlers(html)).toEqual([]);
    }
  });
});

describe("flow", () => {
  test("a cell over each day with its card; a day with no reading is a short hatched cell, never a bar, and the key counts them", () => {
    const html = P.flow!(READ.flow![0], { agent: "house" });
    expect(html.match(/class="fc"/g)).toHaveLength(4);
    expect(html).toContain('data-card="Nov 22: not reported"');
    expect(html).toContain('data-card="Nov 23: filed 0, finished 0"');
    expect(html).toContain("1 not reported");
    expect(html).toContain("mk-zero");
    expect(html.match(/height="14" fill="url\(#hatch-house\)"/g)).toHaveLength(1);
  });
  test("one scale for both directions: the tallest filed or finished is the top", () => {
    const html = P.flow!({ state: "ok", days: [fday("a", 10, 2), fday("b", 5, 20)] });
    expect(html).toContain('height="39.4"'); // 20 of 20 is 40 less the hairline
    expect(html).toContain('y="28" width="7.6" height="20"'); // 10 of 20 is half
  });
  test("hostile strings are escaped", () => {
    for (const p of PAY) {
      const html = P.flow!({ state: "ok", days: [fday(p.slice(0, 20), 1, 1), fday(p.slice(0, 20), null, null)] }, { agent: p });
      expect(html).not.toContain(p);
      expect(handlers(html)).toEqual([]);
    }
  });
});

describe("incidents", () => {
  test("newest first; open has its lamp lit and an arrow; a postmortem is a link only on https; an unreadable one has no bar", () => {
    const html = P.incidents!(READ.incidents![0]);
    expect(html.match(/<li class="inc/g)).toHaveLength(4);
    expect(html.indexOf("flux-stuck")).toBeLessThan(html.indexOf(">b<"));
    expect(html.match(/lamp-on/g)).toHaveLength(1);
    expect(html.match(/arrowtip/g)).toHaveLength(1);
    expect(html.match(/<a href="https:\/\/x\.example\/p">postmortem<\/a>/g)).toHaveLength(1);
    expect(html).toContain("times unreadable (closed before opened)");
    expect(html).toContain("before Nov 21, off this axis");
    expect(html).toContain("open for 1 d 15 h");
    const bad = html.split('<li class="inc ').find((x) => x.startsWith("is-unreadable"))!;
    expect(bad).not.toMatch(/<rect /);
  });
  test("a link that is not https, or has a quote in it, makes the whole log not reported", () => {
    for (const href of ["javascript:alert(1)", "http://x.example/", 'https://x.example/"onmouseover="y', "https://x.example/ y"]) expect(P.incidents!({ state: "ok", at: "2026-12-21T14:05:00Z", from: "x", items: [inc({ href })] })).toContain('data-state="missing"');
  });
  test("no incidents is a true zero, in words", () => {
    const html = P.incidents!(READ.incidents![1]);
    expect(html).toContain("No incidents on record.");
    expect(html).not.toContain("not reported");
  });
  test("hostile strings are escaped", () => {
    for (const p of PAY) {
      const html = P.incidents!({ state: "ok", at: "2026-12-21T14:05:00Z", from: p.slice(0, 20), items: [inc({ id: p.slice(0, 100), by: p.slice(0, 50) })] }, { agent: p, empty: p });
      expect(html).not.toContain(p);
      expect(handlers(html)).toEqual([]);
    }
  });
});

describe("turnLog on a long day", () => {
  test("more than six turns: all of them on a wide screen, the earlier ones folded on a phone, the last three open", () => {
    const rows = Array.from({ length: 10 }, (_, i) => row({ shown: `0${i}:00`, at: `2026-12-21T1${i}:00:00Z` }));
    const html = P.turnLog!({ state: "ok", rows });
    expect(html).toContain('class="tl-wide"');
    expect(html).toContain("7 earlier turns, 00:00 to 06:00");
    expect(html.match(/<li class="tentry"/g)).toHaveLength(10 + 10);
  });
});

describe("one bad item drops only itself, a long list keeps the newest", () => {
  test("a list of 3000 rows keeps the newest, not the first 1001", () => {
    const many = P.turnLog!({ state: "ok", rows: Array.from({ length: 3000 }, (_, i) => row({ text: `turn ${i}` })) });
    expect(many).toContain("turn 2999<");
    expect(many).not.toContain("turn 0<");
  });
  const ok = (html: string) => expect(html).toContain('data-state="ok"');
  test("turn log: an empty or overlong summary, or a bad time, drops that row only; 201 rows keep the latest 200", () => {
    const html = P.turnLog!({ state: "ok", rows: [row({ text: "" }), row({ text: "x".repeat(401) }), row({ at: "nope" }), row({ text: "Kept." })] });
    ok(html);
    expect(html.match(/<li class="tentry"/g)).toHaveLength(1);
    const many = P.turnLog!({ state: "ok", rows: Array.from({ length: 201 }, (_, i) => row({ text: `turn ${i}` })) });
    ok(many);
    expect(many).not.toContain("turn 0<");
    expect(many).toContain("turn 200<");
    expect(P.turnLog!({ state: "ok", rows: [row({ text: "" })] })).toContain('data-state="missing"'); // all unreadable is not "no turns"
  });
  test("lanes: a bad card, a bad lane or a bad nowX drops only itself; 101 turns keep the latest 100; 13 lanes the first 12", () => {
    const html = P.lanes!({ state: "ok", lanes: [lane("a", [turn(0.2, "x".repeat(401)), turn(0.3)]), lane("", [turn(0.1)]), lane("b", [turn(0.5)])], nowX: 3 });
    ok(html);
    expect(html.match(/class="tm"/g)).toHaveLength(2);
    expect(html).not.toContain("nowl");
    const long = P.lanes!({ state: "ok", lanes: [lane("a", Array.from({ length: 101 }, (_, i) => turn(i / 101, `card ${i}`)))] });
    expect(long.match(/class="tm"/g)).toHaveLength(100);
    expect(long).not.toContain('data-card="card 0"');
    expect(long).toContain('data-card="card 100"');
    expect(P.lanes!({ state: "ok", lanes: Array.from({ length: 13 }, (_, i) => lane(`l${i}`)) }).match(/class="bn"/g)).toHaveLength(13) // 12 lanes and the axis row;
  });
  test("incidents: an id that is empty or over 120, or a bad item, drops only that incident; 101 keep the newest 100", () => {
    const at = "2026-12-21T14:05:00Z";
    const html = P.incidents!({ state: "ok", at, from: "Nov 21", items: [inc({ id: "" }), inc({ id: "x".repeat(121) }), inc({ id: "fine" })] });
    ok(html);
    expect(html.match(/<li class="inc /g)).toHaveLength(1);
    const items = Array.from({ length: 101 }, (_, i) => inc({ id: `i${i}`, opened: new Date(Date.parse("2026-01-01T00:00:00Z") + i * 3_600_000).toISOString() }));
    const many = P.incidents!({ state: "ok", at, from: "Nov 21", items });
    expect(many.match(/<li class="inc /g)).toHaveLength(100);
    expect(many).not.toContain(">i0<");
    expect(many).toContain(">i100<");
  });
  test("incidents: the axis's right end names the day of `to`, not of the snapshot", () => {
    const html = P.incidents!({ state: "ok", at: "2026-12-21T14:05:00Z", to: "2026-12-30T09:00:00Z", from: "Nov 21", items: [inc()] });
    expect(html).toContain("<span>Dec 30</span>");
    expect(html).not.toContain("<span>Dec 21</span>");
  });
  test("closed incidents are spans with caps, never a square", () => {
    const html = P.incidents!({ state: "ok", at: "2026-12-21T14:05:00Z", from: "Nov 21", items: [inc({ closed: "2026-12-19T22:20:00Z", x0: 0.5, x1: 0.5 })] });
    expect(html).toContain('class="inc-span"');
    expect(html).toContain('class="inc-cap"');
    expect(html).not.toMatch(/<rect [^>]*mk-solid/);
  });
  test("counts, one bad does not drop the others", () => {
    expect(P.onWatch!({ state: "ok", items: [{ label: "open", n: 1 }, { label: "closed", n: -1 }] })).toMatch(/open <b>1<\/b>/);
    expect(P.onWatch!({ state: "ok", items: [{ label: "closed", n: 100001 }] })).toContain('data-state="missing"');
  });
  test("ledger, flow and hall: a bad row, day or window drops or hatches itself only; the long ones keep the latest", () => {
    const l = P.ledger!({ state: "ok", rows: [{ label: "a", open: -1, held: 0, finished: 0 }, { label: "b", ...three() }], total: { open: NaN, held: 0, finished: 0 } });
    ok(l);
    expect(l.match(/<li class="mrow/g)).toHaveLength(1);
    const f = P.flow!({ state: "ok", days: [fday("a", -1, 1), fday("b"), fday("c")] });
    ok(f);
    expect(f.match(/class="fc"/g)).toHaveLength(3);
    expect(P.flow!({ state: "ok", days: Array.from({ length: 70 }, (_, i) => fday(`d${i}`)) }).match(/class="fc"/g)).toHaveLength(62);
    expect(P.hall!({ state: "ok", windows: windows(30) }).match(/class="hc"/g)).toHaveLength(48);
  });
});

describe("lanes packed by pixels", () => {
  test("packRows keeps marks a pitch apart, in the first row that fits, and never stacks what has room", () => {
    const rows = packRows([0, 3, 15, 20, 100, 200], 13);
    expect(rows).toEqual([0, 1, 0, 1, 0, 0]);
    expect(packRows([0, 14, 28], 13)).toEqual([0, 0, 0]);
    expect(packRows([5, 5, 5], 13)).toEqual([0, 1, 2]);
  });
});
