import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { contrast, ensureContrast } from "../src/contrast";
import { CODE_BG } from "../src/shiki";

describe("contrast", () => {
  test("matches known WCAG ratios", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
    expect(contrast("#6e7781", "#f3f0e9")).toBeCloseTo(3.99, 2);
  });
});

describe("ensureContrast", () => {
  test("leaves a colour that already passes alone", () => {
    expect(ensureContrast("#1f2328", "#f3f0e9", 4.5)).toBe("#1f2328");
  });

  test("darkens on a light background and lightens on a dark one, just enough", () => {
    const light = ensureContrast("#8250df", CODE_BG.light, 4.6);
    expect(contrast(light, CODE_BG.light)).toBeGreaterThanOrEqual(4.6);
    expect(contrast(light, CODE_BG.light)).toBeLessThan(5);
    const dark = ensureContrast("#444c56", CODE_BG.dark, 4.6);
    expect(contrast(dark, CODE_BG.dark)).toBeGreaterThanOrEqual(4.6);
    expect(contrast(dark, CODE_BG.dark)).toBeLessThan(5);
  });
});

test("CODE_BG matches --color-code-bg in tokens.css", () => {
  const css = readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8");
  const values = [...css.matchAll(/--color-code-bg:\s*(#[0-9a-f]{6})/gi)].map((m) => m[1]!.toLowerCase());
  expect(values).toEqual([CODE_BG.light, CODE_BG.dark]);
});
