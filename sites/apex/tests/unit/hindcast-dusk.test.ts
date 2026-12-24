// Hindcast's stage is dusk in both schemes: the words on it (the caption in --dusk-mute, small mono; the word in
// --dusk-ink) must reach 4.5:1 against every point of the declared gradients, light and dark. The colours are read from
// agent-hindcast-page.css, not copied here; the arithmetic is the one the e2e spec runs on the computed style.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { groundAt, worstContrast } from "../e2e/gradient-contrast";

const CSS = readFileSync(fileURLToPath(new URL("../../src/styles/agent-hindcast-page.css", import.meta.url)), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const token = (n: string) => CSS.match(new RegExp(`--${n}:\\s*(#[0-9a-f]{6})`, "i"))?.[1] ?? "";
const grounds = [...CSS.matchAll(/background:\s*([^;]*linear-gradient[^;]*);/g)].map((m) => m[1]!.replace(/\s+/g, " ").trim());

describe("hindcast's dusk stage", () => {
  test("the css declares the two words' colours and a gradient ground for light and for dark", () => {
    expect(token("dusk-ink")).toMatch(/^#/);
    expect(token("dusk-mute")).toMatch(/^#/);
    expect(grounds).toHaveLength(2);
  });
  for (const [i, scheme] of ["light", "dark"].entries())
    for (const [name, min] of [["dusk-ink", 4.5], ["dusk-mute", 4.5]] as const)
      test(`${scheme}: --${name} is at least ${min}:1 at every point of the ground`, () => {
        const w = worstContrast(grounds[i]!, token(name));
        expect(w.ratio, `${scheme} ${name} worst at ${w.at}% on ${w.ground}`).toBeGreaterThanOrEqual(min);
      });
  test("the arithmetic: stops land where they are declared, and a light ground fails", () => {
    expect(groundAt("linear-gradient(180deg, #000000, #ffffff)", 0)).toBe("#000000");
    expect(groundAt("linear-gradient(180deg, #000000, #ffffff)", 100)).toBe("#ffffff");
    expect(groundAt("linear-gradient(rgba(255, 255, 255, 0.5) 50%, rgba(255, 255, 255, 0.5)), linear-gradient(#000000, #000000)", 80)).toBe("#808080");
    expect(groundAt("linear-gradient(#000000, #ff0000 50%, #ffffff)", 50)).toBe("#ff0000");
    expect(worstContrast("linear-gradient(180deg, #2a283c, #f0f0f0)", "#f1ecf7").ratio).toBeLessThan(1.1);
  });
  test("a part it cannot read is an error, not a stop left out", () => {
    for (const g of [
      "linear-gradient(#000000, color(srgb 1 1 1), #ffffff)",
      "linear-gradient(#000000, transparent, #ffffff)",
      "linear-gradient(#000000, color-mix(in srgb, #ffffff 50%, #000000), #ffffff)",
      "linear-gradient(#000000, #ffffff 40px)",
      "linear-gradient(#000000, #ffffff 20% 40%)",
      "linear-gradient(#000000, 180deg, #ffffff)",
      "linear-gradient(rgb(0 0 0), #ffffff)",
    ])
      expect(() => groundAt(g, 50), g).toThrow(/not a colour stop/);
    expect(groundAt("linear-gradient(to bottom, #000000, #ffffff)", 0)).toBe("#000000");
    expect(groundAt("linear-gradient(0.5turn, #000000, #ffffff)", 100)).toBe("#ffffff");
  });
});
