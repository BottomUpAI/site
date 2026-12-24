// The drawing kit under hostile readings (ported from the ship mock's test.mjs): a missing reading never draws as zero,
// whatever arrives, whatever the options; nothing prints undefined, null, NaN or Infinity; no style attribute, no script.
import { describe, expect, test } from "vitest";
import * as D from "../../src/agents/draw";
import { AT, NOW, days } from "./fixtures";
import { unitWord } from "../../src/agents/text";

const KINDS = ["dial", "level", "tide", "strip", "tally", "lamp", "log"] as const;
const at = AT;
const base = { state: "ok", at, source: "s" };
const hostile: any[] = [
  { ...base },
  { ...base, value: null, of: 9 }, { ...base, value: undefined }, { ...base, value: NaN },
  { ...base, parts: [{ label: "a", n: null, cls: "open" }], open: null },
  { ...base, days: [] },
  { state: "missing", at: null, source: "s", value: 7, of: 9, days: [{ date: "2026-12-23", v: 5 }], samples: [3, 4], rows: [{ at, text: "x" }], open: 4, held: 1, finished: 2, word: "up", s: "ok" },
  { ...base, value: 3 }, { ...base, value: 3, of: 0 }, { ...base, value: 3, of: 9.5 }, { ...base, value: 3, of: -4 }, { ...base, value: 3, of: 1e5 },
  { ...base, value: Infinity, of: 9 }, { ...base, value: -2, of: 9 }, { ...base, value: 15, of: 9 }, { ...base, value: "3", of: 9 },
  { ...base, value: 3, scale: 0, hi: NaN, lo: 1 }, { ...base, value: 3, hi: 5 },
  { ...base, open: NaN, held: 1, finished: 2 }, { ...base, open: Infinity, held: 1, finished: 2 }, { ...base, open: "4", held: 1, finished: 2 },
  { ...base, days: [{ date: "2026-12-23", v: NaN }] }, { ...base, samples: [NaN, 1] },
  { ...base, days: Array.from({ length: 5000 }, () => ({ date: "2026-12-23", v: 1 })) }, { ...base, samples: Array(5000).fill(1) },
  { state: "missing", at: null, source: "s" },
  { ...base, value: 0.1 + 0.2, of: 9 }, { ...base, value: 50, scale: 10 }, { ...base, value: 1e300 }, { ...base, value: 3, scale: 1e300 },
];
const flatten = (d: any) => [d.body, d.lead, d.readout].flatMap((b) => (typeof b === "string" ? [b] : b ? Object.values(b) : [])).join("");
const figures = (html: string) => [...html.matchAll(/<div class="figure[^"]*"[^>]*>([^<]*)/g)].map((m) => m[1]!);

describe("hostile readings through every draw kind", () => {
  test("nothing throws, nothing prints a non-value, nothing runs, a missing figure has no digit", () => {
    let n = 0;
    for (const agent of ["house", "rook", "postern", "akmon"]) for (const hero of [false, true]) for (const variant of ["", "fan"]) for (const kind of KINDS) for (const r of hostile) {
      const html = flatten(D.KINDS[kind](r, { agent, hero, variant, unit: "u", aria: "x", id: "t", word: "w", now: NOW }));
      n++;
      for (const bad of ["null", "undefined", "NaN", "Infinity", "[object"]) expect(html, `${kind} holds ${bad}`).not.toContain(bad);
      expect(html).not.toMatch(/ style="/);
      expect(html).not.toMatch(/<script|\son\w+="/);
      if (/figure none|glass-miss|class="none"|class="reading none"/.test(html)) {
        for (const m of html.matchAll(/<div class="yaxis"[^>]*>(.*?)<\/div>/g)) expect(m[1], `${kind}: numeral on a missing axis`).not.toMatch(/\d/);
        for (const f of figures(html)) expect(f, `${kind}: a missing reading shows "${f}"`).not.toMatch(/\d/);
        for (const m of html.matchAll(/<dd[^>]*>([^<]*)/g)) expect(m[1]).not.toMatch(/\d/);
        // (the scale's own numerals on a hero's face and staff are the instrument, not a reading, and stay)
        for (const m of html.matchAll(/<text(?![^>]*(?:gauge-num|onplate|nlabel))[^>]*>([^<]*)/g)) expect(m[1], `${kind}: numeral on a missing drawing`).not.toMatch(/\d/);
      }
    }
    expect(n).toBe(4 * 2 * 2 * 7 * hostile.length);
  });

  test("a reading that cannot be drawn is drawn hatched, and says so", () => {
    for (const r of [{ ...base }, { ...base, value: null, of: 9 }, { ...base, value: NaN }, { ...base, value: 3, of: 0 }, { ...base, value: 3, of: 9.5 }, { ...base, value: 3, of: -4 }, { ...base, value: 3, of: 1e5 }, { ...base, value: Infinity, of: 9 }, { ...base, value: -2, of: 9 }, { ...base, value: 15, of: 9 }, { ...base, value: "3", of: 9 }, { state: "missing", value: 3, of: 9 }]) {
      const d = D.dial(r, { agent: "rook", scale: 9, hero: false });
      expect(flatten(d), JSON.stringify(r).slice(0, 60)).toMatch(/not reported/);
      expect(flatten(d)).toMatch(/class="figure none"/);
    }
    expect(D.tally({ state: "missing" }, {}).body).toMatch(/class="figure none"|class="none"/);
    expect(flatten(D.lamp({ state: "ok" }, {}))).toMatch(/class="figure none"[^>]*>—/);
  });

  test("a dial counts whole units, and a level stays on its glass: anything else is not reported", () => {
    for (const hero of [false, true]) for (const variant of ["", "fan", "gauge"]) {
      const d = flatten(D.dial({ ...base, value: 0.1 + 0.2, of: 9 }, { agent: "rook", hero, variant }));
      expect(d).not.toContain("0.3");
      expect(d).toContain("not reported");
    }
    for (const r of [{ ...base, value: 50, scale: 10 }, { ...base, value: 1e300 }, { ...base, value: 3, scale: 1e300 }]) {
      const l = flatten(D.level(r, { unit: "u" }));
      expect(l, JSON.stringify(r)).toMatch(/class="figure none"/);
      expect(l).not.toMatch(/>50<|e\+/);
    }
    const good = flatten(D.level({ ...base, value: 0.1 + 0.2, scale: 10, lo: 0.1 + 0.2, hi: 0.1 + 0.2 }, { unit: "u" }));
    expect(good).toMatch(/class="figure"[^>]*>0\.3</);
    expect(good).toContain("highest 0.3, lowest 0.3");
    expect(good).not.toContain("0.30000000000000004");
  });

  test("true zeros are drawn as zero, not as missing", () => {
    for (const variant of ["", "fan"]) for (const hero of [false, true]) {
      const z = flatten(D.dial({ ...base, value: 0, of: 9 }, { agent: "postern", hero, variant }));
      expect(z).toMatch(/>0<span class="of">/);
      expect(z).not.toContain("not reported");
    }
    expect(flatten(D.level({ ...base, value: 0, lo: 0, hi: 4 }, { unit: "u" }))).toMatch(/class="figure"[^>]*>0</);
    expect(flatten(D.log({ ...base, rows: [] }, { unit: "turns" }))).toMatch(/>0<span class="unit">turns/);
  });

  test("bare calls with odd readings and odd options do not throw", () => {
    const nullProto = Object.assign(Object.create(null), { state: "ok", value: 3, of: 9, days: [{ date: "2026-12-23", v: 1 }], samples: [1], rows: [], parts: [] });
    const throwing = { get state(): string { throw new Error("boom"); } };
    const thrower = { toString() { throw new Error("no"); } };
    const odd: any[] = [undefined, null, {}, { state: "ok" }, nullProto, Object.create(null), throwing, [], "x", 7, () => 1, { state: "ok", days: "x", rows: 7, parts: {}, samples: "abc", word: 7, value: "3", of: "9" }, { state: "ok", days: [null], rows: [null], parts: [null], samples: [null] }, { state: "ok", days: [{ date: "x", v: 1 }], rows: [{ at: "nope", text: {} }], parts: [{ label: {}, n: 1 }], word: {}, s: {} }, { ...base, source: thrower, word: thrower }, JSON.parse('{"__proto__":{"polluted":1},"state":"ok"}')];
    const opts: any[] = [undefined, null, {}, { hero: true }, Object.create(null), { agent: {}, id: {}, unit: {}, aria: {}, word: {}, window: "x", axis: "x", spans: 1, now: "x" }, { agent: "postern", variant: "fan", scale: NaN }, { unit: thrower, aria: thrower, agent: thrower }];
    for (const kind of KINDS) for (const r of odd) for (const o of opts) {
      const html = flatten(D.KINDS[kind](r, o));
      for (const bad of ["null", "undefined", "NaN", "Infinity", "[object"]) expect(html, `${kind} ${bad}`).not.toContain(bad);
    }
    expect(({} as any).polluted).toBeUndefined();
  });

  test("the clock is a parameter: `now` decides the age, and nothing else does", () => {
    const r = { state: "stale", at: "2026-12-23T18:00:00Z", source: "s" };
    expect(D.readingLine(r, NOW)).toContain("2 h 20 min ago");
    expect(D.readingLine(r, NOW + 3600000)).toContain("3 h 20 min ago");
    const open = { ...base, rows: [{ id: "a-b", opened: "2026-12-01T19:00:00Z", closed: null }] };
    const a = D.log(open, { spans: true, unit: "x", now: NOW }).body;
    const b = D.log(open, { spans: true, unit: "x", now: NOW + 86400000 * 3 }).body;
    expect(a).not.toBe(b);
    expect(a).toContain("open 22 d");
  });
});

describe("a day with no reading in a tide is a hatched cell, never a full-height bar", () => {
  const withGap = { ...base, days: days({ n: 10, seed: 3, missing: [4] }), samples: [1] };
  const html = D.tide(withGap, { agent: "rook", unit: "u", aria: "a", id: "t", window: 31 }).body as string;
  test("the gap is a short hatched rect, with its words under the chart", () => {
    expect(html).toMatch(/<rect class="hatched ne" fill="url\(#hatchT-rook\)"[^>]*height="13"/);
    expect(html).not.toMatch(/stroke-dasharray="3 3"[^>]*y1="6" y2="97"/);
    expect(D.tide(withGap, { agent: "rook", unit: "u", aria: "a", id: "t" }).readout).toContain("hatched: 1 not reported");
    expect(D.defs("rook")).toContain('id="hatchT-rook"');
  });
});

describe("a strip or tide with nothing to draw has no numbers on its axis, and says so", () => {
  const yaxis = (html: string) => html.match(/<div class="yaxis"[^>]*>(.*?)<\/div>/)![1]!;
  test("missing, and every sample not reported", () => {
    const cases: [string, any, number?][] = [
      ["strip", { state: "missing" }], ["strip", { ...base, samples: [null, null, null] }], ["strip", { ...base, samples: "x" }],
      ["tide", { state: "missing" }], ["tide", { ...base, days: [] }],
      ["tide", { ...base, days: [{ date: "2026-12-22", v: null }, { date: "2026-12-23", v: null }] }],
      // older days have figures, but none of the drawn window does
      ["tide", { ...base, days: [{ date: "2026-12-21", v: 7 }, { date: "2026-12-22", v: null }, { date: "2026-12-23", v: null }] }, 2],
    ];
    for (const [kind, r, window] of cases) {
      const html = flatten((D.KINDS as any)[kind](r, { agent: "rook", unit: "u", aria: "a", id: "t", now: NOW, window }));
      expect(yaxis(html), `${kind} ${JSON.stringify(r)}`).not.toMatch(/\d/);
      expect(html, `${kind} ${JSON.stringify(r)}`).toContain("not reported");
    }
  });
  test("a good tide's axis says its top and its floor", () => {
    const html = D.tide({ ...base, days: days({ n: 10, seed: 3 }) }, { agent: "rook", unit: "u", aria: "a", id: "t" }).body as string;
    expect(yaxis(html)).toMatch(/^<span>\d+<\/span><span>0<\/span>$/);
    const strip = D.strip({ ...base, samples: [1, 5, null] }, { agent: "rook" }).body as string;
    expect(yaxis(strip)).toBe("<span>5</span><span>0</span>");
  });
});

describe("a pinned dial still reads only a whole count up to 100000", () => {
  const fig = (value: any) => flatten(D.dial({ ...base, value, of: 10 }, { agent: "postern", pin: true, id: "d" }));
  test("over its scale is drawn pinned and printed; huge, fractional or negative is not reported", () => {
    expect(fig(14)).toMatch(/class="figure"[^>]*>14</);
    expect(fig(100000)).toMatch(/class="figure"[^>]*>100000</);
    for (const v of [1e15, 100001, 2.5, 10.5, -3]) {
      const html = fig(v);
      expect(html, String(v)).toContain("not reported");
      expect(html, String(v)).not.toMatch(/class="figure[^"]*"[^>]*>-?\d/); // no figure printed, only the dash
    }
  });
});

describe("the log's count is said in the singular for one", () => {
  test("1 entry, not 1 entrie", () => {
    const unit = (o: any) => (D.log({ ...base, rows: [{ at, text: "x" }] }, o).body as string).match(/<span class="unit">([^<]*)/)?.[1];
    expect(unit({ unit: "entries" })).toBe("entry");
    expect(unit({ unit: "turns" })).toBe("turn");
    expect(unit({ unit: "people", one: "person" })).toBe("person");
  });
  test("a plural it cannot undo stays as written, never a made-up word; an explicit singular wins", () => {
    const one = (many: string, single?: string) => unitWord(1, many, single);
    for (const w of ["status", "fixes", "patches", "series", "species", "glass", "boxes", "wishes"]) expect(one(w), w).toBe(w);
    expect(one("fixes", "fix")).toBe("fix");
    expect(one("patches", "patch")).toBe("patch");
    // the plain ones still come back singular
    expect([one("entries"), one("turns"), one("lines"), one("nodes"), one("items"), one("alerts")]).toEqual(["entry", "turn", "line", "node", "item", "alert"]);
    expect(unitWord(2, "fixes")).toBe("fixes");
  });
});

describe("an incident's postmortem is words, not a link to nowhere", () => {
  test("no <a> in a spans log", () => {
    const html = D.log({ ...base, rows: [{ id: "a-b", opened: "2026-12-15T11:00:00Z", closed: "2026-12-15T16:30:00Z", postmortem: true }] }, { spans: true, unit: "incidents", now: NOW }).body as string;
    expect(html).not.toMatch(/<a\b/);
    expect(html).toContain("postmortem filed");
  });
});

describe("a strip's lead is text, never markup", () => {
  test("escaped, and an object is nothing", () => {
    expect(D.strip({ ...base, samples: [1, 2] }, { lead: '<img src=x onerror="a()">' }).lead).toBe("&lt;img src=x onerror=&quot;a()&quot;&gt;");
    expect(D.strip({ ...base, samples: [1, 2] }, { lead: { a: 1 } }).lead).toBe("");
  });
});

describe("a tide's days are on the calendar", () => {
  test("2026-02-31 is not a day, so the tide is not reported", () => {
    const html = flatten(D.tide({ ...base, days: [{ date: "2026-02-28", v: 1 }, { date: "2026-02-31", v: 9 }] }, { agent: "rook", id: "t" }));
    expect(html).toMatch(/glass-miss/);
    expect(html).not.toContain("Mar 3");
  });
});

describe("helpers", () => {
  test("esc, safeId and the time helpers", () => {
    expect(D.esc(`<a href="x">&'`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
    expect(D.esc({ toString() { throw new Error("x"); } })).toBe("");
    expect(D.safeId('Rook"><x')).toBe("rookx");
    expect(D.safeId(undefined)).toBe("house");
    expect(D.fmtTime("2026-12-23T20:20:00Z")).toBe("15:20");
    expect(D.fmtTime("nonsense")).toBe("");
    for (const v of [null, undefined, 0, 1766520000000, true, [], {}]) {
      expect(D.fmtTime(v), String(v)).toBe("");
      expect(D.fmtDay(v), String(v)).toBe("");
    }
    expect(D.fmtDay("2026-12-23T17:00:00Z")).toBe("Dec 23");
    expect(D.ago("2026-12-23T20:19:50Z", NOW)).toBe("just now");
    expect(D.ago("2026-12-20T20:20:00Z", NOW)).toBe("3 d ago");
  });
  test("defs ids stay inside [a-z0-9-] whatever the agent is called", () => {
    for (const m of D.defs('"><script>').matchAll(/\bid="([^"]*)"/g)) expect(m[1]).toMatch(/^[A-Za-z0-9-]+$/);
  });
});

describe("akmon's gauge", () => {
  const gauge = (r: any) => D.KINDS.dial(r, { hero: true, agent: "akmon", pin: true, unit: "builds", word: "used today", aria: "Builds", id: "g" }) as any;
  const labels = (html: string) => [...html.matchAll(/class="svgtext gauge-num"[^>]*>([^<]*)</g)].map((m) => m[1]);
  test("a valid limit above 100 draws, with only 0 and the limit labelled, whole numbers", () => {
    const g = gauge({ ...base, value: 140, of: 250 });
    expect(g.body.object).toContain('class="needle"');
    expect(labels(g.body.object)).toEqual(["0", "250"]);
  });
  test("labels are whole numbers whatever the limit", () => {
    for (const of of [1, 2, 5, 7, 12, 13, 25, 99, 100, 1000]) for (const l of labels(gauge({ ...base, value: 1, of }).body.object)) expect(l).toMatch(/^\d+$/);
  });
  test("a limit that is not whole, or over 100000, is not reported: the instrument stays whole (ticks), with no needle and no solid fill", () => {
    for (const of of [2.5, 0, 100001]) {
      const html = gauge({ ...base, value: 1, of }).body.object;
      expect(html).not.toContain('class="needle"');
      expect(html).toContain('class="tick"');
      expect(html).toContain("miss-arc");
      expect(html).not.toContain("miss-wash");
    }
  });
});

describe("a hero dial with no reading keeps the whole instrument and says its one word on a plate inside it", () => {
  const miss = { state: "missing", at: null, source: "x" };
  test.each([["rook", { scale: 8 }], ["postern", { scale: 10 }], ["akmon", { scale: 5, pin: true }]])("%s: frame and glass stay, ticks or staff numerals show, no needle, one word", (agent, extra) => {
    const d = D.KINDS.dial(miss, { hero: true, agent, unit: "u", word: "x", aria: "a", id: "m", ...extra }) as any;
    const svg: string = d.body.object;
    expect(svg).not.toContain('class="needle"');
    expect(svg.match(/not reported/g)).toHaveLength(1);
    expect(d.body.read).not.toContain("not reported"); // not said a second time beside it
    expect(svg).toMatch(agent === "rook" ? /class="nlabel/ : /class="tick/);
  });
});
