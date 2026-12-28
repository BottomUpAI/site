// Every animation the chart room adds sits inside a prefers-reduced-motion: no-preference block, so reduced motion stops all of it
// (home's scene and the builds portholes).
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const FILES = ["../../src/styles/scene.css", "../../src/styles/builds-chart.css"];
const STAGE = "../../src/styles/stage.css";

/** The css with the no-preference blocks (and their nested braces) cut out. */
function outsideNoPreference(css: string, marker = "@media (prefers-reduced-motion: no-preference)"): string {
  let out = "";
  let i = 0;
  while (i < css.length) {
    const at = css.indexOf(marker, i);
    if (at < 0) return out + css.slice(i);
    out += css.slice(i, at);
    let depth = 0;
    let j = css.indexOf("{", at);
    for (; j < css.length; j++) {
      if (css[j] === "{") depth++;
      if (css[j] === "}" && --depth === 0) break;
    }
    i = j + 1;
  }
  return out;
}

describe("reduced motion", () => {
  for (const f of FILES) {
    test(`${f}: no animation or transition outside the no-preference block`, () => {
      const rest = outsideNoPreference(readFileSync(new URL(f, import.meta.url), "utf8"));
      expect(rest).not.toMatch(/animation\s*:(?!\s*none)/);
      expect(rest).not.toMatch(/transition\s*:/);
    });
  }

  // The stage's sheet (stage.css) moves things by script, which stops itself under reduced motion; what its css animates is held here.
  describe("the stage's sheet", () => {
    const whole = readFileSync(new URL(STAGE, import.meta.url), "utf8");
    // The opening (dark, held boards, lights up) lives in one block that needs scripting and no reduced-motion preference; with either missing the page is whole at once.
    const OPENING = "@media (scripting: enabled) and (prefers-reduced-motion: no-preference)";
    const css = outsideNoPreference(whole, OPENING);
    const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1]!.trim(), body: m[2]! }));
    test("a transition only exists once the script has run (.stage.ready) and the script's .still turns each of them off", () => {
      const moving = rules.filter((r) => /transition\s*:(?!\s*none)/.test(r.body));
      expect(moving.length).toBeGreaterThan(0);
      for (const r of moving) {
        expect(r.sel, r.sel).toMatch(/^\.stage\.(ready|glide) /); // (glide: the script adds it a few seconds after ready, for the minute glides of the sun and the moon)
        for (const one of r.sel.split(",").map((x) => x.trim().replace(/^\.stage\.(ready|glide) /, ""))) {
          expect(rules.some((o) => /transition\s*:\s*none/.test(o.body) && o.sel.split(",").some((x) => x.trim() === `.stage.still ${one}`)), `${one} is not stilled`).toBe(true);
        }
      }
    });
    test("the lamps' glow (the one css animation) is off under reduced motion with or without the script, and when paused", () => {
      expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.glow i \{ animation: none; \} \}/);
      expect(rules.some((r) => r.sel === ".stage.still .glow i" && /animation:\s*none/.test(r.body))).toBe(true);
      const animated = rules.filter((r) => /(^|[;\s])animation\s*:(?!\s*none)/.test(r.body));
      expect(animated.map((r) => r.sel)).toEqual([".glow i"]);
    });
    test("the opening's holds and fades sit only in the scripting-and-no-preference block", () => {
      expect(whole).toContain(OPENING);
      const inside = whole.slice(whole.indexOf(OPENING));
      expect(inside).toMatch(/\.stage:not\(\.up\)/);
      expect(css).not.toMatch(/\.stage:not\(\.(up|dressed|draped|hung)\)/);
    });
    test("nothing in it is scroll- or hover-driven motion", () => {
      expect(css).not.toMatch(/scroll-behavior|animation-timeline|:hover/);
    });
  });
});
