// A stale mark is faded, but its ink must still reach 3:1 against the page
// (WCAG 1.4.11) in both schemes, and a hatch is drawn in full ink: the pairs
// are read from the tokens and the council stylesheet, not copied here.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { contrast } from "../../../../packages/ui/src/contrast";

const read = (p: string) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), "utf8");
const TOKENS = read("../../../../packages/ui/src/styles/tokens.css");
const CSS = read("../../src/styles/council.css");
const PARTS_CSS = read("../../../../packages/ui/src/styles/agents-council.css");
const AGENTS = read("../../../../packages/ui/src/styles/agents-tokens.css");

/** A token's value in the light block (the first) or the dark one (inside the media query). */
function token(name: string, scheme: "light" | "dark"): string {
  const [light, dark] = TOKENS.split("@media (prefers-color-scheme: dark)");
  const m = new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, "i").exec(scheme === "light" ? light! : dark!);
  if (!m) throw new Error(`no ${name} in ${scheme}`);
  return m[1]!;
}

const mix = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [A, B] = [p(a), p(b)];
  return `#${A!.map((c, i) => Math.round(c * t + B![i]! * (1 - t)).toString(16).padStart(2, "0")).join("")}`;
};

const stale = Number(/--stale:\s*([\d.]+)/.exec(PARTS_CSS)![1]);
/** The instrument slate, the ink every part draws its marks in: the light value, then the one inside the dark media query. */
const slate = (scheme: "light" | "dark") => {
  const [light, dark] = AGENTS.split("@media (prefers-color-scheme: dark)");
  return /--color-instrument:\s*(#[0-9a-f]{6})/i.exec(scheme === "light" ? light! : dark!)![1]!;
};

describe("non-text contrast", () => {
  for (const scheme of ["light", "dark"] as const) {
    const ink = slate(scheme);
    const bg = token("color-bg", scheme);

    test(`${scheme}: the ink is at least 3:1 on the page`, () => {
      expect(contrast(ink, bg)).toBeGreaterThanOrEqual(3);
    });

    test(`${scheme}: faded to ${stale} it is still at least 3:1, and visibly fainter than fresh`, () => {
      expect(stale).toBeLessThan(1);
      const faded = mix(ink, bg, stale);
      expect(contrast(faded, bg)).toBeGreaterThanOrEqual(3);
      expect(contrast(ink, bg) - contrast(faded, bg)).toBeGreaterThan(0.5);
    });
  }

  test("no hatch line is drawn at partial strength", () => {
    for (const css of [CSS, PARTS_CSS]) expect(css).not.toMatch(/color-mix\(in srgb, var\(--ink\) \d+%, transparent\)/);
  });

  // Every rule in the agent sheets that sets an opacity, found by parsing, not by a list of selectors: a mark's ink faded to that
  // strength must still reach 3:1 on the page in both schemes. Only drawing that carries no meaning of its own is exempt, by name.
  const SHEETS = [read("../../../../packages/ui/src/styles/agents.css"), read("../../../../packages/ui/src/styles/agents-instruments.css"), read("../../../../packages/ui/src/styles/agents-parts.css"), PARTS_CSS, CSS].map((c) => c.replace(/\/\*[\s\S]*?\*\//g, ""));
  const EXEMPT = /halo|grain|shade|mullion|win-floor|wall|glow|rivet|sheen|caustics|sill-hi|streak|glint|glossfill|star|spill|cast|rose|spark|innerglow/; // lighting and trim of the instruments: no meaning of its own
  const opacities = SHEETS.flatMap((c) => [...c.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap((m) => [...m[2]!.matchAll(/(?<![-\w])opacity:\s*([^;]+)/g)].map((o) => ({ sel: m[1]!.trim().replace(/\s+/g, " "), value: o[1]!.trim() }))));
  test("the parser finds the faded rules (so the check below is not empty)", () => {
    expect(opacities.length).toBeGreaterThan(5);
    expect(opacities.some((o) => o.value === "var(--stale)")).toBe(true);
  });
  for (const scheme of ["light", "dark"] as const) {
    test(`${scheme}: every rule with an opacity leaves its ink at 3:1 or better, except what carries no meaning`, () => {
      const ink = slate(scheme), bg = token("color-bg", scheme);
      const faults: string[] = [];
      for (const { sel, value } of opacities) {
        if (EXEMPT.test(sel)) continue;
        const o = value === "var(--stale)" ? stale : /^[\d.]+$/.test(value) ? Number(value) : NaN;
        if (!Number.isFinite(o)) faults.push(`${sel}: opacity ${value} is neither a number nor --stale`);
        else if (contrast(mix(ink, bg, o), bg) < 3) faults.push(`${sel}: opacity ${value} gives ${contrast(mix(ink, bg, o), bg).toFixed(2)}:1`);
      }
      expect(faults).toEqual([]);
    });
  }
});
