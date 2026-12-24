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
const states: unknown[] = ["ok", "missing", "stale", undefined, 7, "<script>"];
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

const isGood = (r: unknown) => !guard(r).missing;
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
        expect(html, `${label}: a drawn unit`).not.toMatch(/class="[^"]*\bhk-lit-edge\b/);
        expect(html, label).toContain("h-miss");
      }
    });
  }
  test("a reading with no value at all, or only a state flag of ok, is never drawn as zero", () => {
    for (const h of HERO_ORDER) for (const r of [undefined, {}, { state: "ok" }, { state: "ok", of: 9 }, { state: "ok", value: 0 }]) expect(hero(h, r)).not.toMatch(/hero-fig" aria-hidden="true">0/);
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

describe("good readings", () => {
  for (const h of HERO_ORDER) {
    test(`${h}: the figure is the count, a true zero is drawn as 0, a full count as all of it`, () => {
      const s = SAMPLE[h];
      const html = hero(h, ok(s.value, s.of));
      expect(html).toContain(`>${s.value}<span class="hero-of">of ${s.of}</span>`);
      expect(html).toContain('data-state="ok"');
      expect(html).not.toContain("not reported");
      expect(aria(html)).toContain(`${s.value} of ${s.of}`);
      expect(hero(h, ok(0, s.of))).toContain('hero-fig" aria-hidden="true">0<span');
      expect(hero(h, ok(s.of, s.of))).toContain(`>${s.of}<span class="hero-of">of ${s.of}</span>`);
    });
    test(`${h}: a count past what the picture can show still draws, and a lit mark is never none for a real count`, () => {
      const mark = ({ halfrung: "hk-now", concordator: "hf-now", collator: "hf-carve", evenhand: "hk-ring" } as Record<string, string>)[h] ?? "hk-lit-edge";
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
    test(`${h}: a page that loads only its own css does not load another hero's`, () => {
      for (const o of HERO_ORDER) if (o !== h) expect(css(`agents-hero-${h}.css`)).not.toContain(`hero-${o}`);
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
  ["isobath", "e-edge", "sky-top", 3, "a contour on the sheet"],
  ["isobath", "lit-edge", "sky-top", 3, "a held contour on the sheet"],
  ["collator", "carve", "sky-top", 4.5, "a checked line on the glass"],
  ["hindcast", "lit", "unlit", 3, "a lit peg from an unlit one"],
  ["hindcast", "lit-edge", "ring", 3, "a lit peg on the board"],
  ["hindcast", "unlit-edge", "ring", 3, "an unlit peg on the board"],
  ["concordator", "now", "sky-top", 3, "a moved tab on the page"],
  ["concordator", "m-lo", "sky-top", 3, "an outline tab on the page"],
  ["halfrung", "svg-ink", "w-mid", 4.5, "a waiting half rung on the wall"],
  ["evenhand", "svg-ink", "w-mid", 4.5, "a weight that has not reached him"],
  ["evenhand", "lit-edge", "unlit", 3, "the lit from the unlit"],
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

describe("the sample counts are only fixtures", () => {
  test("every fixture reads as a good reading and the registry holds exactly the nine", () => {
    expect(HERO_ORDER).toHaveLength(9);
    for (const h of HERO_ORDER) {
      expect(isHeroHandle(h)).toBe(true);
      expect(isGood(ok(SAMPLE[h].value, SAMPLE[h].of))).toBe(true);
    }
  });
});
