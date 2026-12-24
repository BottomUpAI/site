// The council page's parts under hostile readings and hostile strings: missing is never zero, a true zero is printed, a null is a hatched
// cell, nothing runs, no style attribute, every id is [A-Za-z0-9-] only, and no raw copy of a payload reaches the markup.
import { describe, expect, test } from "vitest";
import { COUNCIL_PARTS } from "../../src/agents/council-parts";

const P: Record<string, (r: any, o?: any) => string> = COUNCIL_PARTS;
const PAY = ["<script>alert(1)</script>", '"><svg onload=x>', "&amp;", "'", '"onfocus="x', "</title><b>"].map((p) => `ZQ${p}ZQ`);
const win = (v: any, label = "16h", card = "2 at once") => ({ v, label, card });
const windows = (n = 24, f = (i: number) => (i * 3) % 5) => Array.from({ length: n }, (_, i) => win(f(i), `${i}h`, `${f(i)} at once · ${i}h`));
const READ: Record<string, any[]> = {
  bigFigure: [{ state: "ok", n: 6, unit: "agents working now" }, { state: "ok", words: "none reported working", notes: ["laptop not reporting"] }, { state: "stale", n: 0, unit: "agents working now" }],
  onWatch: [{ state: "ok", items: [{ label: "session", n: 1 }, { label: "building", n: 2 }], total: { label: "all together", n: 3 } }],
  hall: [{ state: "ok", lamp: true, windows: windows() }, { state: "stale", windows: windows(12) }, { state: "ok", windows: [win(2, "now")] }, { state: "ok", windows: windows(24).map((w, i) => (i === 3 ? { ...w, v: null, card: "not reported yet" } : w)) }],
};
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
    expect(html.match(/<svg class="hallsvg wide/g)).toHaveLength(1);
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
  test("every window needs a label and a card, and a count that is a count; one bad one is not reported", () => {
    for (const w of [win(1.5), win(-1), win("2"), win(1, ""), win(1, "x", "")]) expect(P.hall!({ state: "ok", windows: [w, win(2)] })).toContain('data-state="missing"');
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
