// Every animation the chart room adds sits inside a prefers-reduced-motion: no-preference block, so reduced motion stops all of it
// (home's scene and the builds portholes).
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const FILES = ["../../src/styles/scene.css", "../../src/styles/builds-chart.css"];

/** The css with the no-preference blocks (and their nested braces) cut out. */
function outsideNoPreference(css: string): string {
  let out = "";
  let i = 0;
  const marker = "@media (prefers-reduced-motion: no-preference)";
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
});
