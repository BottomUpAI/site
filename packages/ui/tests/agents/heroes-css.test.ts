// The hero stylesheets match what the heroes draw, exactly: nothing unstyled, nothing unused.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { HERO_ORDER } from "../../src/agents/heroes";
import { commonCss, generate, heroCss } from "./heroes-css";

const path = (name: string) => fileURLToPath(new URL(`../../src/styles/${name}`, import.meta.url));
if (process.env.WRITE_HERO_CSS) {
  writeFileSync(path("agents-hero-common.css"), commonCss());
  for (const h of HERO_ORDER) writeFileSync(path(`agents-hero-${h}.css`), heroCss(h));
}

describe("hero css", () => {
  test("agents-hero-common.css is what the heroes share", () => {
    expect(readFileSync(path("agents-hero-common.css"), "utf8")).toBe(commonCss());
  });
  for (const h of HERO_ORDER) {
    test(`agents-hero-${h}.css is what ${h} draws beyond the common file`, () => {
      expect(readFileSync(path(`agents-hero-${h}.css`), "utf8")).toBe(heroCss(h));
    });
  }
  test("the common file holds only what every hero uses", () => {
    const { per, shared } = generate();
    for (const h of HERO_ORDER) for (const c of shared) expect(per[h].has(c), `${h} uses ${c}`).toBe(true);
  });
});
