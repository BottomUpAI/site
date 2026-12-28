// The nine heroes: hostile readings, escapes, ids, the standing colour rules and the contrast of what must be told apart.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { contrast } from "../../src/contrast";
import { HERO_ORDER, HEROES, hero, guard, isHeroHandle, renderHero, resetIds, type HeroHandle } from "../../src/agents/heroes";
import { PALETTE } from "../../src/agents/palette";
import { ok, SAMPLE } from "./heroes-fixtures";

const at = "2026-12-23T20:15:00Z";
const css = (n: string) => readFileSync(fileURLToPath(new URL(`../../src/styles/${n}`, import.meta.url)), "utf8");

// every way a reading can arrive wrong: the product of odd values, odd `of`, odd `at` and odd state
const values: unknown[] = [undefined, null, NaN, Infinity, -Infinity, -1, -2, 2.5, "4", "", [], {}, true, 1e5 + 1, 1e308, 0.1];
const ofs: unknown[] = [undefined, null, NaN, 0, -3, 9.5, "9", 101, 1e5, 1e308, Infinity];
const ats: unknown[] = [undefined, null, 12345, {}, "x", "", "9".repeat(200), at];
const states: unknown[] = ["ok", "missing", "stale", undefined, null, 7, "<script>", "bad", "OK", "fresh", "", true, {}];
const HOSTILE: unknown[] = [];
for (const value of values) for (const of of ofs) HOSTILE.push({ state: "ok", value, of, at, source: "s" });
for (const a of ats) if (a !== at) HOSTILE.push({ state: "ok", value: 3, of: 9, at: a, source: "s" });
for (const state of states) if (state !== "ok") HOSTILE.push({ state, value: 3, of: 9, at, source: "s" }, { state, at });
HOSTILE.push(
  { value: 4, of: 3, at }, { value: 9, of: 9, at, state: "missing" }, { value: 3, of: 9, at, source: 1e308 }, { value: 3, of: 9, at, source: {} },
  { value: 100001, of: 100, at }, { value: 3, of: 100001, at }, undefined, null, [], "text", 7, true, () => 1, Symbol("s"), new Date(), Object.create(null),
);
for (const state of ["missing", "stale"]) for (const value of values) for (const of of [9, undefined, NaN]) HOSTILE.push({ state, value, of, at });
for (const o of [-1, 0, 1, 99, 100, 101, 1.5]) HOSTILE.push({ state: "ok", value: o, of: -o, at }, { state: "ok", value: -o, of: o, at });
// a missing reading that merely says it is fine: no value at all
HOSTILE.push({ state: "ok", at }, { state: "ok" }, {}, { of: 9 }, { value: 3 });

// the oracle, written from the rules (docs/agents.md, "Heroes, as ported"), not from guard(): a reading is drawn only if it is
// a plain object whose state is exactly "ok", whose value is a whole count from 0 to its `of`, whose `of` is a whole
// count from 1 to 100, and whose `at`, if given, is a short string that is a date
const isGood = (r: unknown): boolean => {
  if (r === null || typeof r !== "object" || Array.isArray(r)) return false;
  const { state, value, of, at: when } = r as { state?: unknown; value?: unknown; of?: unknown; at?: unknown };
  if (state !== "ok") return false;
  if (typeof of !== "number" || !Number.isInteger(of) || of < 1 || of > 100) return false;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > of) return false;
  return when === undefined || when === null || (typeof when === "string" && when.length <= 40 && !Number.isNaN(new Date(when).getTime()));
};
const readBody = (html: string) => html.match(/<div class="hero-read">[\s\S]*<\/div><\/div>$/)?.[0] ?? "";
const svgText = (html: string) => [...html.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]).join(" ");
const aria = (html: string) => html.match(/aria-label="([^"]*)"/)?.[1] ?? "";

describe("hostile readings", () => {
  test("there are at least 315 of them", () => {
    expect(HOSTILE.length).toBeGreaterThanOrEqual(315);
  });
  for (const h of HERO_ORDER) {
    test(`${h}: a malformed reading is drawn not reported, never a digit, never a zero`, () => {
      for (const reading of HOSTILE) {
        const html = hero(h, reading);
        expect(html, "bad word").not.toMatch(/NaN|Infinity|undefined|\bnull\b|\[object/);
        if (isGood(reading)) continue;
        const label = `${h}: ${String(typeof reading === "object" ? JSON.stringify(reading) : typeof reading)}`;
        expect(html, label).toContain('data-state="missing"');
        expect(html, label).toMatch(/not reported/);
        expect(readBody(html), `${label}: a digit in the figure or word`).not.toMatch(/\d/);
        expect(svgText(html), `${label}: a digit in svg text`).not.toMatch(/\d/);
        expect(aria(html), `${label}: a digit in the label`).not.toMatch(/\d/);
        expect(html, `${label}: a drawn unit`).not.toMatch(/class="[^"]*\bhk-(?:lit-edge|now)\b/);
        expect(html, `${label}: a dashed stencil instead of the object`).not.toContain("h-miss");
        expect(html, `${label}: the full material object`).toMatch(/<linearGradient/);
        expect(html, label).not.toMatch(/class="hero-fig/);
        expect((readBody(html).match(/not reported/g) ?? []).length, `${label}: "not reported" said once`).toBe(1);
      }
    });
  }
  test("a reading with no value at all, or only a state flag of ok, is never drawn as zero", () => {
    for (const h of HERO_ORDER) for (const r of [undefined, {}, { state: "ok" }, { state: "ok", of: 9 }, { state: "ok", value: 0 }]) expect(hero(h, r)).not.toMatch(/hero-fig" aria-hidden="true">0/);
  });
  test("only the state ok is drawn: any other state, however well formed the rest, is not reported", () => {
    for (const state of ["bad", 7, "<script>", "OK", "fresh", "", null, undefined, true, {}, "stale", "missing"]) {
      expect(guard({ state, value: 3, of: 9, at }).missing, String(state)).toBe(true);
      for (const h of HERO_ORDER) expect(hero(h, { state, value: 3, of: 9, at, source: "s" }), `${h} ${String(state)}`).toContain('data-state="missing"');
    }
    expect(guard({ state: "ok", value: 3, of: 9, at }).missing).toBe(false);
  });
  test("the oracle agrees with guard on every hostile reading", () => {
    for (const r of HOSTILE) expect(!guard(r).missing, JSON.stringify(r) ?? String(r)).toBe(isGood(r));
  });
  test("a stale reading is not drawn as a number", () => {
    for (const h of HERO_ORDER) expect(hero(h, { state: "stale", value: 3, of: 9, at })).toContain('data-state="missing"');
  });
  test("an absent timestamp is fine, a present bad one is malformed", () => {
    expect(guard({ state: "ok", value: 3, of: 9 }).missing).toBe(false);
    expect(guard({ state: "ok", value: 3, of: 9, at: "x" }).missing).toBe(true);
    expect(guard({ state: "ok", value: 3, of: 9, at: 5 }).missing).toBe(true);
  });
});

describe("evenhand: the picture and the count agree", () => {
  const pips = (html: string) => ({ lit: (html.match(/class="hk-gold-hi"/g) ?? []).length, all: (html.match(/<circle[^>]*class="(?:hk-gold-hi|hk-paint-b)"/g) ?? []).length });
  const ev = (v: number) => hero("evenhand", ok(v, Math.max(21, v)));
  test.each([0, 1, 2, 3, 7, 20, 21, 22, 40, 100])("%i questions: that many lit pips, 21 or more in the bank, and the label reads what is drawn", (v) => {
    const html = ev(v);
    expect(pips(html)).toEqual({ lit: v, all: Math.max(21, v) });
    expect(aria(html)).toBe(`${v} reached him this week.`);
    expect(html).toContain(`<p class="hero-fig" aria-hidden="true">${v}</p>`);
    expect(html).not.toMatch(/hero-of|\bof\b \d/);
  });
  test("no word of build status in its word", () => {
    for (const v of [0, 1, 21]) expect(readBody(ev(v))).not.toMatch(/yes|approv|needs/i);
    expect(readBody(ev(0))).toContain("none reached him");
  });
  test("past 100 is a real count the picture cannot hold: a full bank, said as more than 100 (never not reported); past 100000, or with a bad time, it is not reported", () => {
    for (const v of [101, 5000, 100000]) {
      const html = hero("evenhand", ok(v, v));
      expect(html).toContain('data-state="ok"');
      expect(pips(html)).toEqual({ lit: 100, all: 100 });
      expect(aria(html)).toBe("More than 100 reached him this week.");
      expect(html).toContain('<p class="hero-fig" aria-hidden="true">100+</p>');
      expect(html).not.toContain("not reported");
    }
    expect(hero("evenhand", ok(100001, 100001))).toContain('data-state="missing"');
    expect(hero("evenhand", { ...ok(101, 101), state: "stale" })).toContain('data-state="missing"');
    expect(hero("evenhand", { ...ok(101, 101), at: "nope" })).toContain('data-state="missing"');
    expect(hero("evenhand", ok(0, 21))).toContain('data-state="ok"');
  });
  test("a missing bank has 21 hatched pips, none lit", () => {
    const html = hero("evenhand", undefined);
    expect(pips(html)).toEqual({ lit: 0, all: 21 });
    expect(html).toContain("not reported");
  });
});

describe("good readings", () => {
  for (const h of HERO_ORDER) {
    test(`${h}: the figure is the count, a true zero is drawn as 0, a full count as all of it`, () => {
      const s = SAMPLE[h];
      if (h === "evenhand") return; // its figure is a count with no scale of its own: see the evenhand tests below
      const html = hero(h, ok(s.value, s.of));
      expect(html).toContain(`>${s.value}<span class="hero-of">of ${s.of}</span>`);
      expect(html).toContain('data-state="ok"');
      expect(html).not.toContain("not reported");
      expect(aria(html)).toContain(`${s.value} of ${s.of}`);
      expect(hero(h, ok(0, s.of))).toContain('hero-fig" aria-hidden="true">0<span');
      expect(hero(h, ok(s.of, s.of))).toContain(`>${s.of}<span class="hero-of">of ${s.of}</span>`);
    });
    test(`${h}: a count past what the picture can show still draws, and a lit mark is never none for a real count`, () => {
      const mark = ({ lintel: "hk-now", halfrung: "hk-now", concordator: "hf-now", collator: "hf-carve", cartulary: "hf-carve", stet: "hf-carve", evenhand: "hk-gold-hi" } as Record<string, string>)[h] ?? "hk-lit-edge";
      const lit = (v: number, of: number) => (hero(h, ok(v, of)).match(new RegExp(`class="[^"]*\\b${mark}\\b`, "g")) ?? []).length;
      expect(lit(1, 100)).toBeGreaterThan(0);
      expect(lit(0, 100)).toBe(0);
      expect(lit(100, 100)).toBeGreaterThan(0);
      expect(lit(99, 100)).toBeGreaterThan(0);
    });
    test(`${h}: no style attribute, script, animation, handler, link or foreign object`, () => {
      for (const r of [undefined, ok(SAMPLE[h].value, SAMPLE[h].of)]) expect(hero(h, r)).not.toMatch(/ style=|<script|<animate|<set |\son\w+=|<a |href=|xlink|foreignObject|<image|<use/i);
    });
    test(`${h}: no hex or colour function in the markup: colour comes from the palette only`, () => {
      expect(hero(h, ok(SAMPLE[h].value, SAMPLE[h].of))).not.toMatch(/#[0-9a-f]{3,8}\b(?!\))|rgba?\(|hsla?\(/i);
    });
  }
  test("the figure for any count is the count and the readings are unchanged by case of the page", () => {
    for (let v = 0; v <= 12; v++) expect(hero("lintel", ok(v, 12))).toContain(`aria-hidden="true">${v}<span`);
  });
});

describe("ids and references", () => {
  test("one page of all nine, every state: ids unique, every reference lands", () => {
    resetIds();
    const page = HERO_ORDER.flatMap((h) => [undefined, ok(SAMPLE[h].value, SAMPLE[h].of), ok(0, 9), ok(3, 9)].map((r) => hero(h, r))).join("\n");
    const ids = [...page.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1]!);
    expect(ids.filter((x, i) => ids.indexOf(x) !== i)).toEqual([]);
    const have = new Set(ids);
    for (const m of page.matchAll(/url\(#([^)]*)\)|href="#([^"]*)"/g)) expect(have.has(m[1] ?? m[2]!), `dangling ${m[0]}`).toBe(true);
  });
  test("the same hero twice on a page has no repeated id", () => {
    const html = hero("lintel", ok(1, 6)) + hero("lintel", ok(1, 6));
    const ids = [...html.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1]!);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("escapes", () => {
  const evil = ['<script>alert(1)</script>', '"><svg onload=x>', "&amp;", "'; drop", "1e308", "\u0000"];
  for (const h of HERO_ORDER) {
    test(`${h}: every string that reaches markup is escaped`, () => {
      for (const e of evil) {
        const bad = { ...HEROES[h], name: e, office: e, caption: e, label: e, means: e, handle: HEROES[h].handle, draw: (K: Parameters<typeof HEROES.lintel.draw>[0], r: Parameters<typeof HEROES.lintel.draw>[1]) => ({ ...HEROES[h].draw(K, r), word: e }) };
        for (const rd of [undefined, ok(SAMPLE[h].value, SAMPLE[h].of), { state: "ok", value: 3, of: 9, at, source: e }, { state: e, value: e, of: e, at: e }]) {
          const html = renderHero(bad, rd);
          expect(html).not.toContain("<script");
          expect(html).not.toContain("<svg onload");
          if (e.includes("<")) expect(html).not.toContain(e);
          expect(html.replace(/&(?:amp|lt|gt|quot|#39);/g, "")).not.toMatch(/&/);
        }
      }
    });
  }
  test("an unknown handle is refused, not drawn", () => {
    for (const x of ["", "rook", "__proto__", "constructor", "toString", "LINTEL", 7, null, undefined]) expect(isHeroHandle(x)).toBe(false);
  });
});

describe("the standing colour rules", () => {
  const HEROES_CSS = ["agents-hero-common.css", ...HERO_ORDER.map((h) => `agents-hero-${h}.css`)];
  test("no green, no miss colour, no state-ok or state-bad token in any hero css", () => {
    for (const f of HEROES_CSS) {
      const c = css(f);
      expect(c, f).not.toMatch(/--color-state-(ok|bad)|--color-voice-me|green|red\b/i);
      for (const lit of c.match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/gi) ?? []) expect(["#000", "#fff", "#808080"]).toContain(lit.toLowerCase());
    }
  });
  for (const h of HERO_ORDER) {
    test(`${h}: every variable its css reads exists in its palette, light and dark`, () => {
      const text = css("agents-hero-common.css") + css(`agents-hero-${h}.css`);
      const ambient = new Set(["font-display", "font-ui", "space-3", "step-1", "color-fg", "color-muted"]);
      for (const m of text.matchAll(/var\(--([a-z0-9-]+)/g)) {
        if (ambient.has(m[1]!)) continue;
        for (const s of ["light", "dark"] as const) expect(PALETTE.agents[h]![s][m[1]!], `${h} ${s} --${m[1]}`).toBeDefined();
      }
    });
    test(`${h}: every class the picture uses has a rule in the common css or its own`, () => {
      const text = css("agents-hero-common.css") + css(`agents-hero-${h}.css`);
      for (const r of [undefined, ok(SAMPLE[h].value, SAMPLE[h].of), ok(0, 9), ok(9, 9)])
        for (const m of hero(h, r).matchAll(/class="([^"]*)"/g)) for (const c of m[1]!.split(/\s+/)) if (/^h[fks]?-/.test(c)) expect(text, `${h}: .${c}`).toContain(`.${c}{`);
    });
    test(`${h}: its own css carries no rule for a class only another hero draws (a page loads only its own)`, () => {
      const drawn = new Set<string>();
      for (const r of [undefined, ok(SAMPLE[h].value, SAMPLE[h].of), ok(0, 9), ok(9, 9), ok(1, 1), ok(37, 100), ok(100, 100), ok(1, 12), ok(12, 12)])
        for (const m of hero(h, r).matchAll(/class="([^"]*)"/g)) for (const c of m[1]!.split(/\s+/)) drawn.add(c);
      const rules = [...css(`agents-hero-${h}.css`).matchAll(/\.(h[fks]?-[a-z0-9-]+)\{/g)].map((m) => m[1]!);
      expect(rules.length, `${h}: its sheet has rules`).toBeGreaterThan(0);
      for (const c of rules) expect(drawn.has(c), `${h}'s sheet styles .${c}, which ${h} never draws`).toBe(true);
    });
  }
});

// [hero, foreground, background, minimum] : what must be told apart. Floors are the measured values rounded down.
const SEPARATION: [HeroHandle, string, string, number, string][] = [
  ["lintel", "lit", "unlit", 3, "a lit roundel from a dark one"],
  ["lintel", "unlit-edge", "unlit", 3, "a dark roundel from its beam"],
  ["lintel", "f-hi", "a-mid", 3, "the doorway from its jambs"],
  ["tickwright", "lit-edge", "sky-top", 3, "a lit tick on the face"],
  ["tickwright", "unlit-edge", "sky-bot", 3, "an unlit tick on the face"],
  ["detent", "lit", "f-lo", 3, "a lit window from an empty one"],
  ["detent", "lit-edge", "f-hi", 3, "a lit window's edge"],
  ["collator", "carve", "sky-top", 4.5, "a checked line on the glass"],
  ["cartulary", "carve", "sky-top", 4.5, "a signed line on the page"],
  ["stet", "carve", "sky-top", 4.5, "a checked line on the proof"],
  ["sightline", "lit", "f-lo", 3, "a lit card on the dark stage"],
  ["sightline", "unlit-edge", "f-hi", 3, "an unread card's outline at the top of the stage"],
  ["sightline", "unlit-edge", "f-lo", 3, "an unread card's outline on the stage"],
  ["hindcast", "lit", "unlit", 3, "a lit peg from an unlit one"],
  ["hindcast", "lit-edge", "ring", 3, "a lit peg on the board"],
  ["hindcast", "unlit-edge", "ring", 3, "an unlit peg on the board"],
  ["concordator", "now", "sky-top", 3, "a moved tab on the page"],
  ["concordator", "m-lo", "sky-top", 3, "an outline tab on the page"],
  ["halfrung", "svg-ink", "w-mid", 4.5, "a waiting half rung on the wall"],
  ["evenhand", "paint-b", "paint-a", 4.5, "an empty pip in the bank"],
  ["evenhand", "gold-mid", "paint-a", 3, "a lit pip in the bank"],
];
describe("what must be told apart", () => {
  for (const [h, a, b, min, what] of SEPARATION)
    for (const s of ["light", "dark"] as const)
      test(`${h} ${s}: ${what} (${a} on ${b}) is at least ${min}:1`, () => {
        const v = PALETTE.agents[h]![s];
        expect(contrast(v[a]!, v[b]!)).toBeGreaterThanOrEqual(min);
      });
  test("lintel dark: the jambs stand off the wall (the old muddy pair)", () => {
    const v = PALETTE.agents.lintel!.dark;
    expect(contrast(v["a-hi"]!, v["w-hi"]!)).toBeGreaterThanOrEqual(3);
    expect(contrast(v["a-mid"]!, v["w-mid"]!)).toBeGreaterThanOrEqual(2.5);
  });
  test("isobath dark: the sheet stands off the plate", () => {
    const v = PALETTE.agents.isobath!.dark;
    expect(contrast(v["sky-top"]!, v["w-mid"]!)).toBeGreaterThanOrEqual(1.8);
  });
});

// A lit mark must stand off what it sits on, not only off an unlit one. Each row finds the lit mark's rim in the markup
// (its stroke class and width), the ground it sits on (the gradient stops it spans, with what is laid between), and the floor.
// Halfrung and detent lay a blurred copy of the lit shape (hf-halo, at the halo opacity) under it, so the ground beside
// the rim carries that halo: the test reads the blur from the markup and composites the halo at the worse of two
// coverages, one half (the blurred shape's own edge, under the rim's middle) and the coverage at the rim's outer edge.
// Floors are 3:1 or, under a Ruling, the measured worst rounded down, so they cannot get worse unseen:
// Ruling (halfrung light, 1.93:1): the lit half rung's amber rim on the pale wall's foot (w-lo with the halo) stays under
// 3:1. Why: the approved look is a glowing amber bar on a light wall, and a rim dark enough for 3:1 would read as a
// dark outline the design does not have. Cost if wrong: a low-vision reader in light mode sees the lit bar's edge soft
// against the wall; lit is still told from waiting by its fill and by the dashed ink outline (4.5:1) of a waiting one.
// Ruling (detent, light 1.02:1 and dark 1.35:1): the lit window's rim on the gear's bright brass (o-hi with the halo)
// does not stand off it; a brass gear lit from the top-left carries a pale glow there by design. Why: lifting it needs a
// dark rim round every lit window or a darker gear, both changes to the approved object. Cost if wrong: where a lit
// window sits on the gear's highlight its outline merges with the brass, so its shape there is read from the dark
// gear beyond and the hub; lit from unlit stays clear, which the next test holds on the drawn markup. The light rim has
// no floor at all (a floor of about 1 cannot fail); the dark one is held at its measured 1.35.
describe("a lit mark stands off what it sits on", () => {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const hex = (c: number[]) => `#${c.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("")}`;
  const over = (top: string, a: number, under: string) => hex(rgb(top).map((x, i) => x * a + rgb(under)[i]! * (1 - a)));
  const dim = Number(css("agents-hero-lintel.css").match(/\.hf-dim\{opacity:([.\d]+)\}/)?.[1]);
  // the standard normal's cumulative share (Abramowitz and Stegun 7.1.26): a blurred straight edge's coverage at distance d is Phi(-d / sd)
  const phi = (z: number) => {
    const x = Math.abs(z) / Math.SQRT2, t = 1 / (1 + 0.3275911 * x);
    const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
  };
  test("the coverage helper is the normal's cumulative share", () => {
    expect(phi(0)).toBeCloseTo(0.5, 6);
    expect(phi(-1)).toBeCloseTo(0.158655, 5);
    expect(phi(1.96)).toBeCloseTo(0.975002, 5);
  });
  /** the halo laid under the lit mark: its blur's standard deviation, read from the markup (undefined when there is none) */
  const haloBlur = (html: string) => {
    const id = html.match(/class="hf-halo h-halo" filter="url\(#([^)]+)\)"/)?.[1];
    return id ? Number(html.match(new RegExp(`<filter id="${id}"[^>]*><feGaussianBlur stdDeviation="([.\\d]+)"`))?.[1]) : undefined;
  };
  type Row = { h: HeroHandle; r: unknown; rim: RegExp; base: (v: Record<string, string>) => string[]; halo: boolean; floor: { light: number | null; dark: number } };
  const ROWS: Row[] = [
    // the roundel's rim sits on its ring (o-lo at the dim opacity) over the beam (o-hi to o-lo), with half the lamp's halo between
    { h: "lintel", r: ok(1, 6), rim: /<circle[^>]*fill="url\(#[^)]*\)" class="(hk-[a-z-]+)" stroke-width="(3.5)"\/>/, floor: { light: 3, dark: 3 }, halo: false,
      base: (v) => ["o-hi", "o-mid", "o-lo"].map((k) => over(v["o-lo"]!, dim, over(v["halo"]!, Number(v["halo-o"]) * 0.5, v[k]!))) },
    // the lit half rung's rim on the wall (w-hi to w-lo), over its halo; dark measured 3.27, light 1.93 (Ruling above)
    { h: "halfrung", r: ok(1, 3), rim: /<rect[^>]*fill="url\(#[^)]*\)" class="(hk-[a-z-]+)" stroke-width="(2.5)"\/>/, floor: { light: 1.93, dark: 3 }, halo: true,
      base: (v) => [v["w-hi"]!, v["w-lo"]!] },
    // the lit window's rim on the gear (o-hi to o-lo), over its halo; dark measured 1.35, light 1.02 (Ruling above)
    { h: "detent", r: ok(1, 5), rim: /<path[^>]*fill="url\(#[^)]*\)" class="(hk-[a-z-]+)" stroke-width="(3.5)" stroke-linejoin="round"\/>/, floor: { light: null, dark: 1.35 }, halo: true,
      base: (v) => [v["o-hi"]!, v["o-mid"]!, v["o-lo"]!] },
  ];
  test("the lintel sheet's dim opacity was read", () => expect(dim).toBeGreaterThan(0));
  for (const { h, r, rim, base, halo, floor } of ROWS)
    for (const s of ["light", "dark"] as const) {
      const min = floor[s];
      if (min === null) continue;
      test(`${h} ${s}: a lit mark's rim is at least ${min}:1 on what it sits on`, () => {
        const v = PALETTE.agents[h]![s];
        const html = hero(h, r);
        const m = html.match(rim);
        expect(m?.[1], `${h}: the lit mark`).toMatch(/^hk-/);
        const key = m![1]!.slice(3), sw = Number(m![2]);
        let grounds = base(v);
        const sd = haloBlur(html);
        if (halo) {
          expect(sd, `${h}: the halo under the lit mark and its blur`).toBeGreaterThan(0);
          const a = Number(v["halo-o"]);
          grounds = grounds.flatMap((g) => [0.5, phi(-sw / 2 / sd!)].map((c) => over(v["halo"]!, a * c, g)));
        } else expect(sd, `${h}: no halo is laid under the rim unaccounted for`).toBeUndefined();
        for (const g of grounds) expect(contrast(v[key]!, g), `${h} ${s} ${key} on ${g}`).toBeGreaterThanOrEqual(min);
      });
    }
  // what holds detent's lit window apart where its rim does not: its fill, as drawn, against an empty window's fill
  for (const s of ["light", "dark"] as const)
    test(`detent ${s}: a lit window's fill, as drawn, is at least 3:1 from an empty window's`, () => {
      const v = PALETTE.agents.detent![s];
      const html = hero("detent", ok(2, 5));
      const fillOf = (cls: string) => html.match(new RegExp(`<path d="[^"]*" fill="url\\(#([^)]+)\\)" class="${cls}" stroke-width="3.5"`))?.[1];
      const stopsOf = (id: string | undefined) => {
        const g = id ? html.match(new RegExp(`<(?:linear|radial)Gradient id="${id}"[^>]*>([\\s\\S]*?)</(?:linear|radial)Gradient>`))?.[1] : undefined;
        return [...(g ?? "").matchAll(/class="hs-([a-z-]+)"/g)].map((x) => v[x[1]!]!);
      };
      const lit = stopsOf(fillOf("hk-lit-edge")), empty = stopsOf(fillOf("hk-o-edge"));
      expect(lit.length, "the lit window's stops").toBeGreaterThan(0);
      expect(empty.length, "the empty window's stops").toBeGreaterThan(0);
      for (const a of lit) for (const b of empty) expect(contrast(a, b), `${s} ${a} on ${b}`).toBeGreaterThanOrEqual(3);
    });
});

// Isobath's contours are nested loops on a sheet (the paper gradient, sky-top to sky-bot), over an island (the outermost
// loop filled e-hi). Each contour's line sits between what lies outside it and what lies inside it, and both are what
// the drawing stacks there: the sheet, the island, and every fill of the contours that enclose that side. This reads
// the layers from the markup (fill, its opacity, the stroke and its opacity) and composites them in sRGB as a browser
// does, so a change to the drawing or the palette that sinks a line into what it sits on fails here.
describe("isobath: every contour stands off what it sits on", () => {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const hex = (c: number[]) => `#${c.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("")}`;
  const over = (top: string, a: number, under: string) => hex(rgb(top).map((x, i) => x * a + rgb(under)[i]! * (1 - a)));
  type Layer = { fill: string | null; fillA: number; stroke: string | null; strokeA: number };
  const attr = (tag: string, n: string) => tag.match(new RegExp(`\\s${n}="([^"]*)"`))?.[1];
  const layer = (tag: string): Layer => {
    const cls = (attr(tag, "class") ?? "").split(/\s+/);
    const op = Number(attr(tag, "opacity") ?? 1);
    const fill = attr(tag, "fill") === "none" ? null : (cls.find((c) => c.startsWith("hf-"))?.slice(3) ?? null);
    const stroke = cls.find((c) => c.startsWith("hk-"))?.slice(3) ?? null;
    return { fill, fillA: op * Number(attr(tag, "fill-opacity") ?? 1), stroke, strokeA: op * Number(attr(tag, "stroke-opacity") ?? 1) };
  };
  const layers = (html: string) => {
    const group = html.match(/<g clip-path="url\(#[^)]*\)"><path[\s\S]*?<\/g>/)?.[0] ?? "";
    const paths = [...group.matchAll(/<path\b[^>]*>/g)].map((m) => layer(m[0]));
    return { island: paths[0]!, contours: paths.slice(1) };
  };
  const readings = [undefined, ok(0, 12), ok(12, 12), ok(6, 12), ok(1, 12), ok(3, 9), ok(9, 9), ok(0, 1), ok(1, 1)];
  for (const s of ["light", "dark"] as const)
    test(`${s}: each contour, held or not, is at least 3:1 against both sides of its line`, () => {
      const v = PALETTE.agents.isobath![s];
      for (const r of readings) {
        const { island, contours } = layers(hero("isobath", r));
        expect(island.fill, "the island").toBe("e-hi");
        expect(contours.length, "contours").toBeGreaterThan(0);
        for (const sheet of [v["sky-top"]!, v["sky-bot"]!]) {
          let outside = sheet;
          let inside = over(v["e-hi"]!, island.fillA, sheet);
          contours.forEach((c, k) => {
            if (c.fill) inside = over(v[c.fill]!, c.fillA, inside);
            expect(c.stroke, `contour ${k}`).not.toBeNull();
            for (const side of [outside, inside]) {
              const line = over(v[c.stroke!]!, c.strokeA, side);
              expect(contrast(line, side), `${s} ${JSON.stringify(r)} contour ${k} (${c.stroke}) on ${side}`).toBeGreaterThanOrEqual(3);
            }
            outside = inside;
          });
        }
      }
    });
});

describe("the sample counts are only fixtures", () => {
  test("every fixture reads as a good reading and the registry holds exactly the twelve", () => {
    expect(HERO_ORDER).toHaveLength(12);
    for (const h of HERO_ORDER) {
      expect(isHeroHandle(h)).toBe(true);
      expect(isGood(ok(SAMPLE[h].value, SAMPLE[h].of))).toBe(true);
    }
  });
});
