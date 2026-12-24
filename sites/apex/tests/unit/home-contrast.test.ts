// Home's agents' marks (home-agents.css) must reach 3:1 against the page (WCAG 1.4.11) in both schemes, fresh and stale: the
// slate, the warn flag and the open incident's lamp. The colours are read from the tokens and the stylesheet, not copied here.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { contrast } from "../../../../packages/ui/src/contrast";

const read = (p: string) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), "utf8");
const TOKENS = read("../../../../packages/ui/src/styles/tokens.css");
const AGENTS = read("../../../../packages/ui/src/styles/agents-tokens.css");
const CSS = read("../../../../packages/ui/src/styles/home-agents.css").replace(/\/\*[\s\S]*?\*\//g, "");

const pick = (sheet: string, name: string, scheme: "light" | "dark") => {
  const [light, dark] = sheet.split("@media (prefers-color-scheme: dark)");
  const m = new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, "i").exec(scheme === "light" ? light! : dark!);
  if (!m) throw new Error(`no ${name} in ${scheme}`);
  return m[1]!;
};
/** `a` over `b` at strength t (an opacity, or a color-mix percentage). */
const mix = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [A, B] = [p(a), p(b)];
  return `#${A!.map((c, i) => Math.round(c * t + B![i]! * (1 - t)).toString(16).padStart(2, "0")).join("")}`;
};

/** The declarations of the one rule whose selector is exactly `sel`. */
const rule = (sel: string) => {
  const found = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1]!.trim().replace(/\s+/g, " ") === sel);
  expect(found, sel).toHaveLength(1);
  return found[0]![2]!;
};
/** A background that is the warn token, or the warn token mixed with black: its colour in a scheme. */
const warnFill = (decls: string, scheme: "light" | "dark") => {
  const warn = pick(TOKENS, "color-state-warn", scheme);
  const bg = /background:\s*([^;]+)/.exec(decls)![1]!.trim();
  if (bg === "var(--color-state-warn)") return warn;
  const m = /^color-mix\(in srgb, var\(--color-state-warn\) (\d+)%, #000\)$/.exec(bg);
  if (!m) throw new Error(`unread background ${bg}`);
  return mix(warn, "#000000", Number(m[1]) / 100);
};
const ring = (decls: string, scheme: "light" | "dark") => {
  const m = /box-shadow:\s*inset 0 0 0 [\d.]+px color-mix\(in srgb, var\(--color-state-warn\) (\d+)%, #000\)/.exec(decls);
  return m ? mix(pick(TOKENS, "color-state-warn", scheme), "#000000", Number(m[1]) / 100) : undefined;
};

// Every opacity under 1 in the sheet: the stale strengths.
const fades = [...CSS.matchAll(/(?<![-\w])opacity:\s*([\d.]+)/g)].map((m) => Number(m[1])).filter((o) => o < 1);

describe("home: non-text contrast", () => {
  test("the parser finds the stale fades", () => {
    expect(fades.length).toBeGreaterThanOrEqual(3);
  });

  for (const scheme of ["light", "dark"] as const) {
    const bg = pick(TOKENS, "color-bg", scheme);
    const slate = pick(AGENTS, "color-instrument", scheme);
    const weakest = Math.min(...fades);

    test(`${scheme}: the slate, at the weakest fade (${weakest}), is still 3:1`, () => {
      expect(contrast(mix(slate, bg, weakest), bg)).toBeGreaterThanOrEqual(3);
    });

    test(`${scheme}: the warn flag is 3:1 fresh and at the weakest fade`, () => {
      const fill = warnFill(rule('#lights .light[data-state="warn"]::before'), scheme);
      expect(contrast(fill, bg)).toBeGreaterThanOrEqual(3);
      expect(contrast(mix(fill, bg, weakest), bg)).toBeGreaterThanOrEqual(3);
    });

    test(`${scheme}: the open incident's lamp, fill or ring, is 3:1 fresh and at the weakest fade`, () => {
      for (const sel of ['#incidents > .cell[data-level="4"] .ln-st::before', '#incidents > .light[data-state="bad"]::before']) {
        const decls = rule(sel);
        const best = (o: number) => Math.max(...[warnFill(decls, scheme), ring(decls, scheme)].flatMap((c) => (c ? [contrast(mix(c, bg, o), bg)] : [])));
        expect(best(1), sel).toBeGreaterThanOrEqual(3);
        expect(best(weakest), sel).toBeGreaterThanOrEqual(3);
      }
    });
  }
});
