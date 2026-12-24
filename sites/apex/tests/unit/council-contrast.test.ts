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
const AGENTS = read("../../../../packages/ui/src/styles/agents.css");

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
    expect(PARTS_CSS).not.toMatch(/\.(?:lane|manifest|flowsvg|incs|hallsvg)[^{]*\{[^}]*opacity:\s*0\.[0-7]\d?;/);
  });
});
