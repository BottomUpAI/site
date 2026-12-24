// The parts under hostile readings (ported from the ship mock's test-parts.mjs): a missing reading never draws as zero,
// a true zero is printed, holes are hatched, shapes differ by state, and a part carries no source or time stamp.
import { describe, expect, test } from "vitest";
import { PARTS, asOf, spanText } from "../../src/agents/parts";
import { AT, KIT, NOW, iso } from "./fixtures";

const base = { state: "ok", at: AT, source: "s" };
const P: Record<string, (r: any, o?: any) => string> = PARTS;
const names = Object.keys(PARTS);
const hostile: any[] = [
  { ...base }, { state: "missing", at: null, source: "s", value: 7, of: 9, days: [{ date: "2026-12-23", v: 5 }], samples: [3, 4], rows: [{ at: AT, text: "x" }], open: 4, held: 1, finished: 2, flags: [{ label: "a", word: "up", s: "ok", at: AT }], parts: [{ label: "a", n: 2 }] },
  null, undefined, "x", 7, [], {},
  { ...base, value: null, of: 9 }, { ...base, value: NaN }, { ...base, value: Infinity, of: 9 }, { ...base, value: -2, of: 9 }, { ...base, value: 15, of: 9 },
  { ...base, value: 3, of: 0 }, { ...base, value: 3, of: 9.5 }, { ...base, value: 3, of: -4 }, { ...base, value: 3, of: 1e5 }, { ...base, value: 3.5 }, { ...base, value: "3" },
  { ...base, value: 3, scale: 0 }, { ...base, value: 3, scale: NaN }, { ...base, value: 3, scale: 2 }, { ...base, value: 3, hi: NaN, lo: 1 }, { ...base, value: 3, hi: 1, lo: 5 },
  { ...base, open: NaN, held: 1, finished: 2 }, { ...base, open: Infinity, held: 1, finished: 2 }, { ...base, open: "4", held: 1, finished: 2 }, { ...base, open: -1, held: 1, finished: 2 }, { ...base, open: 1.5, held: 1, finished: 2 }, { ...base, open: null, held: 1, finished: 2 },
  { ...base, parts: [{ label: "a", n: null, cls: "open" }] }, { ...base, parts: [{ label: "", n: 3 }] }, { ...base, parts: [] }, { ...base, parts: [null] }, { ...base, parts: "x" },
  { ...base, days: [] }, { ...base, days: [{ date: "2026-12-23", v: NaN }] }, { ...base, days: [{ date: "2026-12-23", v: -1 }] }, { ...base, days: [{ date: "x", v: 1 }] },
  { ...base, days: [{ date: "2026-12-23", v: 1.5 }, { date: "2026-12-22", v: 2 }] }, { ...base, days: [{ date: "2026-12-22", v: 1 }, { date: "2026-12-22", v: 2 }] }, { ...base, days: [null] }, { ...base, days: [{ date: "2026-02-31", v: 1 }] },
  { ...base, days: [{ date: "2026-12-22", v: null }, { date: "2026-12-23", v: undefined }] }, { ...base, days: [{ date: "2026-12-22", v: 1e9 }] },
  // a figure only before the 70 days the almanac draws
  { ...base, days: Array.from({ length: 100 }, (_, i) => ({ date: new Date(Date.UTC(2026, 8, 1) + i * 86400000).toISOString().slice(0, 10), v: i === 0 ? 3 : null })) },
  { ...base, samples: [NaN, 1] }, { ...base, samples: [null, null] }, { ...base, samples: [1] }, { ...base, samples: [1, -1, 2] }, { ...base, samples: [1, 2.5, 3] }, { ...base, samples: Array(100).fill(1) }, { ...base, samples: "abc" },
  { ...base, rows: [{ at: "nope", text: "x" }] }, { ...base, rows: [{ at: AT, text: "" }] }, { ...base, rows: [{ id: "x", opened: AT, closed: "2020-01-01T00:00:00Z" }] }, { ...base, rows: [null] }, { ...base, rows: "x" }, { ...base, rows: [{ on: "2026-13-01", text: "x" }] },
  { ...base, flags: [] }, { ...base, flags: [null] }, { ...base, flags: "x" }, { ...base, flags: [{ label: "a", word: "", s: "ok", at: AT }] }, { ...base, flags: [{ label: "a", word: "up", s: "fine", at: AT }] },
  { ...base, flags: Array.from({ length: 5000 }, () => ({ label: "a", word: "up", s: "ok" })) }, { ...base, rows: Array.from({ length: 5000 }, () => ({ at: AT, text: "x" })) },
  { ...base, days: [{ date: "2026-12-23", v: 1 }], get samples(): number[] { throw new Error("boom"); } },
  Object.assign(Object.create(null), { state: "ok", at: AT, value: 3 }),
  JSON.parse('{"__proto__":{"v":9},"state":"ok","days":[{"__proto__":{"v":3},"date":"2026-12-23"}]}'),
  { ...base, source: { toString() { throw new Error("no"); } }, rows: [], value: 1 },
];
const optSets: any[] = [{}, { agent: "rook", unit: "u", title: "t", now: NOW }, { agent: "akmon", slot: "week", axis: ["a", "b"] }, { compact: true, legend: [["zero", "x"]], noPeak: true, line: true }];

describe("hostile readings through every part", () => {
  test("one section, nothing printed that is not a value, nothing runs, a missing part is hatched and says so", () => {
    let n = 0;
    for (const name of names) for (const [i, r] of hostile.entries()) for (const o of optSets) {
      const html = P[name]!(r, o);
      n++;
      const tag = `${name} #${i}`;
      for (const bad of ["null", "undefined", "NaN", "Infinity", "[object"]) expect(html, `${tag}: holds ${bad}`).not.toContain(bad);
      expect(html, tag).not.toMatch(/ style="/);
      expect(html, tag).not.toMatch(/<script|\son\w+="/);
      expect(html.startsWith("<section") && html.endsWith("</section>"), `${tag}: one section`).toBe(true);
      if (/data-state="missing"/.test(html)) {
        expect(html, `${tag}: says so`).toContain("not reported");
        for (const m of html.matchAll(/<dd[^>]*>([^<]*)/g)) expect(m[1], `${tag}: dd`).not.toMatch(/\d/);
        for (const m of html.matchAll(/<(?:text|b|td class="day[^"]*")[^>]*>([^<]*)/g)) expect(m[1], `${tag}: digit`).not.toMatch(/\d/);
        for (const m of html.matchAll(/<(?:b|span) class="(?:figure|fig|n)"[^>]*>([^<]*)/g)) expect(m[1], `${tag}: figure`).not.toMatch(/\d/);
        expect(html, `${tag}: a mark`).not.toMatch(/class="(?:bar|ptr|nowmark|fl (?:ok|warn|bad))/);
      }
    }
    expect(n).toBe(names.length * hostile.length * optSets.length);
    expect(({} as any).v).toBeUndefined();
  });

  test("every part takes null or nothing for its options", () => {
    for (const name of names) for (const o of [null, undefined, 7, "x", [], () => 1]) expect(P[name]!({ ...base }, o).startsWith("<section")).toBe(true);
  });

  test("a part carries no source or time stamp: that is the page's, once", () => {
    for (const name of names) for (const [label, r, o] of KIT[name]!) {
      const html = P[name]!({ ...r, source: "feed-x" }, { ...o, now: NOW });
      expect(html, `${name} ${label}`).not.toMatch(/feed-x|class="reading"|why and data|<details/);
      expect(html, `${name} ${label}`).not.toMatch(/source|as of/i);
    }
  });
});

describe("kit states say what they are", () => {
  for (const name of names) for (const [label, r, o] of KIT[name]!) {
    test(`${name}: ${label}`, () => {
      const html = P[name]!(r, { ...o, now: NOW });
      const want = /missing/.test(label) ? "missing" : /stale/.test(label) ? "stale" : "ok";
      expect(html).toContain(`data-state="${want}"`);
    });
  }
});

describe("ranges, holes, ties and true zeros", () => {
  test("a range is only drawn when it is real and inside the scale", () => {
    for (const [lo, hi] of [[1, 50], [0, 10], [5, 2], [NaN, 4], [-1, 4], ["1", "4"], [null, 4]]) {
      const html = PARTS.scale({ ...base, value: 3, of: 9, lo, hi });
      expect(html).not.toMatch(/highest/);
      expect(html).not.toMatch(/class="usual"/);
    }
    expect(PARTS.scale({ ...base, value: 3, of: 9, lo: 1, hi: 5 })).toMatch(/highest 5, lowest 1/);
    expect(PARTS.scale({ ...base, value: 3, lo: 1, hi: 50 })).toMatch(/highest 50/);
  });
  test("a source that is an object is not printed at all", () => {
    expect(PARTS.log({ ...base, source: { a: 1 }, rows: [] })).not.toMatch(/\[object|source/);
  });
  test("a day with no figure is a hatched tile without a digit; an unreported day between two is a hole", () => {
    const hole = PARTS.almanac({ ...base, days: [{ date: "2026-12-21", v: 4 }, { date: "2026-12-22", v: null }, { date: "2026-12-23", v: 0, partial: true }] }, { unit: "turns" });
    expect(hole).toMatch(/class="day gap"><span class="vh">not reported<\/span><\/td>/);
    expect(hole).toMatch(/class="day z partial[^"]*"><span class="n">0<\/span>/);
    expect(hole).toContain("not reported</span>"); // the key says it in words too
    const skip = PARTS.almanac({ ...base, days: [{ date: "2026-12-20", v: 4 }, { date: "2026-12-23", v: 5 }] });
    expect((skip.match(/class="day gap"/g) || []).length).toBe(2);
  });
  test("a day that is not on the calendar is not a day: 2026-02-31 does not roll over to Mar 3", () => {
    const html = PARTS.almanac({ ...base, days: [{ date: "2026-02-28", v: 1 }, { date: "2026-02-31", v: 9 }] });
    expect(html).toContain('data-state="missing"');
    expect(html).not.toContain("Mar 3");
    expect(PARTS.log({ ...base, rows: [{ on: "2026-02-31", text: "x" }] })).toContain('data-state="missing"');
  });
  test("a tie is said as a tie, and a window with holes says how many days it read", () => {
    const tie = PARTS.almanac({ ...base, days: [{ date: "2026-12-21", v: 9 }, { date: "2026-12-22", v: 9 }, { date: "2026-12-23", v: 3 }] }, { unit: "turns" });
    expect(tie).toMatch(/Most <b>9<\/b>, on 2 days/);
    expect(tie).toMatch(/fewest <b>3<\/b>, on Dec 23/);
    expect(tie).toMatch(/in 3 days/);
    expect(PARTS.almanac({ ...base, days: [{ date: "2026-12-21", v: 9 }, { date: "2026-12-22", v: null }, { date: "2026-12-23", v: 3 }] }, { unit: "turns" })).toMatch(/in 2 of 3 days/);
  });
  test("a queue not reported is one hatched cell with the word, once, inside its frame: no rows, no line below", () => {
    const html = PARTS.manifest({ state: "missing", at: null, source: "x" }, {});
    expect(html.match(/not reported/g)).toHaveLength(1);
    expect(html).toMatch(/<div class="gapframe"><p class="none">not reported<\/p><\/div>/);
    expect(html).not.toMatch(/<dl|<dd/);
    expect(html.indexOf("not reported")).toBeLessThan(html.lastIndexOf("</div>"));
  });
  test("an almanac of nothing but zeros is one plain sentence, not a wall of 0 boxes; days with no reading stay hatched", () => {
    const days = [{ date: "2026-12-21", v: 0 }, { date: "2026-12-22", v: 0 }, { date: "2026-12-23", v: 0 }];
    const all = PARTS.almanac({ ...base, days }, { unit: "turns", none: "The Small Council filed no turns" });
    expect(all).toContain("The Small Council filed no turns on these 3 days.");
    expect(all).not.toMatch(/<table|<span class="n">/);
    const some = PARTS.almanac({ ...base, days: [{ date: "2026-12-21", v: 0 }, { date: "2026-12-22", v: null }, { date: "2026-12-23", v: 0 }] }, { unit: "turns", none: "The Small Council filed no turns" });
    expect(some).toContain("The Small Council filed no turns on the 2 days it reported.");
    expect(some).toMatch(/class="day gap/); // the day with no reading is still its hatched tile
    expect(some).not.toMatch(/<span class="n">0<\/span>/);
    expect(some).not.toMatch(/Most|fewest/);
    // one day is one day, on both paths
    const one = PARTS.almanac({ ...base, days: [{ date: "2026-12-23", v: 0 }] }, { unit: "turns", none: "The Small Council filed no turns" });
    expect(one).toContain("The Small Council filed no turns on this 1 day.");
    expect(one).not.toMatch(/1 days/);
    const oneRead = PARTS.almanac({ ...base, days: [{ date: "2026-12-22", v: 0 }, { date: "2026-12-23", v: null }] }, { unit: "turns", none: "The Small Council filed no turns" });
    expect(oneRead).toContain("The Small Council filed no turns on the 1 day it reported.");
    expect(oneRead).not.toMatch(/1 days/);
    const oneDay = PARTS.almanac({ ...base, days: [{ date: "2026-12-23", v: 4 }] }, { unit: "turns" });
    expect(oneDay).toMatch(/<b>4<\/b> turns in 1 day</);
    expect(oneDay).not.toMatch(/1 days/);
    // one day above zero and it is an almanac again
    expect(PARTS.almanac({ ...base, days: [{ date: "2026-12-22", v: 0 }, { date: "2026-12-23", v: 2 }] })).toMatch(/<span class="n">2<\/span>/);
  });
  test("true zeros draw 0", () => {
    const zeros: [string, RegExp][] = [
      [PARTS.almanac({ ...base, days: [{ date: "2026-12-22", v: 0 }, { date: "2026-12-23", v: 0 }] }), /<span class="n">0<\/span>|filed no|No \w+ on these 2 days/],
      [PARTS.manifest({ ...base, open: 0, held: 0, finished: 0 }), /<dd>0<\/dd>/],
      [PARTS.scale({ ...base, value: 0, lo: 0, hi: 4 }), /<b class="figure">0<\/b>/],
      [PARTS.watchBill({ ...base, samples: Array(24).fill(0), now: { value: 0, state: "ok", at: AT } }), /now: <b>0<\/b>/],
      [PARTS.log({ ...base, rows: [] }, { unit: "turns" }), /0 turns/],
    ];
    for (const [html, re] of zeros) {
      expect(html).toMatch(/data-state="ok"/);
      expect(html).toMatch(re);
      expect(html).not.toContain("not reported");
    }
  });
  test("a stale count is drawn hollow: an asleep machine is not an empty house", () => {
    const html = PARTS.watchBill({ ...base, samples: [1, 2, 3, 4], now: { value: 2, state: "stale", at: iso(200) } }, { now: NOW });
    expect(html).toContain("hollow");
    expect(html).toMatch(/stale, read 3 h 20 min ago/);
  });
});

describe("shapes carry the state (colour is never the only cue)", () => {
  test("four states, four silhouettes, and bad is plain ink with its word", () => {
    const hs = PARTS.hoist(KIT.hoist![0]![1]);
    const shapes = ["fl ok", "fl warn", "fl bad", "fl none"].map((c) => hs.match(new RegExp(`<path class="${c}" d="([^"]+)"`))?.[1]);
    expect(new Set(shapes).size).toBe(4);
    expect(hs).toMatch(/\(bad signal\)/);
    expect(hs).toMatch(/failing/);
  });
  test("a signal not reported is a furled, hatched roll with the words, not a flag", () => {
    const html = PARTS.hoist(KIT.hoist![1]![1]);
    expect(html).toMatch(/class="fl furled"/);
    expect(html).toMatch(/not reported/);
  });
});

describe("the watch bill's axis sits at the bars it names", () => {
  const ticks = (html: string) => [...html.matchAll(/<div class="axis pos n(\d+)"[^>]*>(.*?)<\/div>/g)].map((m) => ({ n: +m[1]!, marks: [...m[2]!.matchAll(/<span class="at(\d+)">([^<]*)<\/span>/g)].map((x) => [+x[1]!, x[2]]) }));
  test("bar 0 is 16:00 yesterday, the last bar is the current hour ('now')", () => {
    const hourly = PARTS.watchBill({ ...base, at: "2026-12-23T20:20:00Z", samples: Array.from({ length: 24 }, (_, i) => i % 5) });
    expect(ticks(hourly)[0]!.marks).toEqual([[0, "16h"], [6, "22h"], [12, "04h"], [18, "10h"], [23, "now"]]);
    expect(hourly).toContain('<th scope="row">15h</th>');
    const xs = [...hourly.matchAll(/<line class="tk" x1="(\d+)"/g)].map((x) => (+x[1]! - 5) / 10);
    expect(xs).toEqual(ticks(hourly)[0]!.marks.map(([i]) => i));
  });
  test("a bill of any other length falls back to an even spread of two labels", () => {
    const html = PARTS.watchBill({ ...base, samples: [1, 2, 3, 4, 5] }, { slot: "week" });
    expect(html).not.toContain("axis pos");
    expect(html).toMatch(/earliest/);
  });
});

describe("one of a thing is said in the singular", () => {
  test("1 entry, 1 turn, 1 glass; 2 entries; an explicit singular wins", () => {
    const one = { ...base, rows: [{ at: AT, text: "x" }] }, two = { ...base, rows: [{ at: AT, text: "x" }, { at: AT, text: "y" }] };
    const sub = (html: string) => html.match(/<p class="sub">([^<]*)/)?.[1];
    expect(sub(PARTS.log(one))).toBe("1 entry");
    expect(sub(PARTS.log(two))).toBe("2 entries");
    expect(sub(PARTS.log(one, { unit: "turns" }))).toBe("1 turn");
    expect(sub(PARTS.log(one, { unit: "glass" }))).toBe("1 glass");
    expect(sub(PARTS.log(one, { unit: "people", one: "person" }))).toBe("1 person");
  });
});

describe("how long an incident lasted", () => {
  test("one way to say it", () => {
    expect([spanText(30 * 3600000 + 0), spanText(5.5 * 3600000), spanText(30 * 60000), spanText(-5)]).toEqual(["1 d 6 h", "5 h 30 min", "30 min", "0 min"]);
    const html = PARTS.log({ ...base, rows: [{ id: "a-b", opened: "2026-12-22T14:10:00Z", closed: null }, { id: "c-d", opened: "2026-12-15T11:00:00Z", closed: "2026-12-15T16:30:00Z" }] }, { now: NOW });
    expect(html).toContain("open 1 d 6 h");
    expect(html).toContain("closed after 5 h 30 min");
  });
  test("an incident's id is shown as written: hyphens are not stripped into words", () => {
    const html = PARTS.log({ ...base, rows: [{ id: "2026-12-19-flux-stuck", opened: "2026-12-22T14:10:00Z", closed: null }] }, { now: NOW });
    expect(html).toContain("2026-12-19-flux-stuck");
    expect(html).not.toContain("2026 12 19");
  });
});

describe("asOf: the page's one source-and-time line", () => {
  test("says the latest time and the feeds", () => {
    expect(asOf({ at: ["2026-12-23T19:00:00Z", AT, "junk"], sources: ["council", "systems"] })).toBe('<p class="asof">As of 15:15 ET · source: council, systems</p>');
  });
  test("says plainly what is not known, and escapes", () => {
    expect(asOf({ sources: ["x"] })).toBe('<p class="asof">Time not reported · source: x</p>');
    expect(asOf({ at: AT })).toBe('<p class="asof">As of 15:15 ET · source not reported</p>');
    expect(asOf({})).toBe('<p class="asof">No reading yet.</p>');
    expect(asOf(null)).toBe('<p class="asof">No reading yet.</p>');
    expect(asOf({ at: AT, sources: ['<b>"x"</b>'] })).not.toContain("<b>");
    expect(asOf({ at: iso(200), sources: ["x"], stale: true, now: NOW })).toContain("3 h 20 min ago");
  });
});
