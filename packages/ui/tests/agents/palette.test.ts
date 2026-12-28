// The agents' palette and tokens: contrast of what must be read, and the standing colour rules
// (never green, never the miss colour's neighbourhood, never the site's ok or bad tokens).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { contrast } from "../../src/contrast";
import { agentPaletteCss, HANDLES, PALETTE } from "../../src/agents/palette";

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");
const rgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
function hsl(h: string) {
  const [r, g, b] = rgb(h).map((v) => v / 255) as [number, number, number];
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const d = mx - mn;
  const l = (mx + mn) / 2;
  if (!d) return { h: 0, s: 0 };
  const s = d / (1 - Math.abs(2 * l - 1));
  const H = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (H * 60 + 360) % 360, s };
}

const SCHEMES = ["light", "dark"] as const;
// [foreground, background, minimum ratio, what it is]. 3:1 is WCAG 2.2 SC 1.4.11 (parts of a graphic); 4.5:1 is text.
const PAIRS: [string, string, number, string][] = [
  ["svg-ink", "sky-top", 4.5, "numerals on the glass"],
  ["svg-ink", "sky-bot", 4.5, "numerals on the glass"],
  ["plate-ink", "plate", 4.5, "label plate text"],
  ["needle", "sky-top", 3, "needle on the glass"],
  ["needle", "sky-bot", 3, "needle on the glass"],
  ["h2o-edge", "sky-top", 3, "water edge against air"],
  ["h2o-edge", "sky-bot", 3, "water edge against air"],
  ["paint-a", "paint-b", 3, "staff blocks"],
];
const WINDOWS = ["house", "rook", "postern"];

describe("the palette", () => {
  test("holds the house block and the fifteen agents", () => {
    expect(HANDLES).toEqual(expect.arrayContaining(["house", "rook", "postern", "akmon", "lintel", "tickwright", "detent", "isobath", "collator", "hindcast", "halfrung", "concordator", "evenhand", "cartulary", "stet", "sightline"]));
    expect(HANDLES).toHaveLength(16);
  });

  for (const handle of Object.keys(PALETTE.agents)) {
    for (const scheme of SCHEMES) {
      const v = PALETTE.agents[handle]![scheme];
      test(`${handle} ${scheme}: every pair that must be read is readable`, () => {
        for (const [fg, bg, min, what] of PAIRS) {
          expect(v[fg], `${fg}`).toMatch(/^#[0-9a-f]{6}$/i);
          expect(contrast(v[fg]!, v[bg]!), `${what}: ${fg} on ${bg}`).toBeGreaterThanOrEqual(min);
        }
        if (WINDOWS.includes(handle)) {
          expect(contrast(v.lit!, v.ring!), "lit window on its ring").toBeGreaterThanOrEqual(3);
          expect(contrast(v.lit!, v.unlit!), "lit against unlit").toBeGreaterThanOrEqual(3);
          expect(contrast(v["unlit-edge"]!, v.ring!), "unlit outline on its ring").toBeGreaterThanOrEqual(3);
        }
      });
      test(`${handle} ${scheme}: no green and nothing in the miss colour's neighbourhood`, () => {
        for (const [key, c] of Object.entries(v)) {
          if (!/^#[0-9a-f]{6}$/i.test(c)) continue;
          const { h, s } = hsl(c);
          expect(h >= 100 && h <= 180 && s >= 0.15, `${key} ${c} is in the reserved green band`).toBe(false);
          expect((h < 29 || h > 345) && s >= 0.35, `${key} ${c} is in the miss colour's neighbourhood`).toBe(false);
        }
      });
    }
  }
});

describe("agentPaletteCss", () => {
  test("scopes one agent's variables in both schemes", () => {
    const css = agentPaletteCss("rook");
    expect(css).toMatch(/^\[data-agent="rook"\]\{--w-hi:#[0-9a-f]{6}/i);
    expect(css).toContain("@media (prefers-color-scheme:dark){[data-agent=\"rook\"]{");
    expect(css.length).toBeLessThan(2400);
  });
  test("unknown, inherited and hostile handles give nothing", () => {
    for (const h of ["", "nobody", "__proto__", "constructor", "toString", 'rook"]{}', "ROOK"]) expect(agentPaletteCss(h)).toBe("");
  });
});

describe("agents.css", () => {
  const css = read("../../src/styles/agents.css");
  test("declares Fraunces from the self-hosted Latin weight-only file and nothing external", () => {
    expect(css).toMatch(/font-family: "Fraunces"/);
    expect(css).toMatch(/fraunces-latin-wght-normal\.woff2/);
    expect(css).not.toMatch(/https?:|\/\/fonts\./);
  });
  test("no green, no ok or bad token", () => {
    expect(css).not.toMatch(/--color-state-(ok|bad)|--color-voice-me/);
  });
  test("the instrument ink reaches 7:1 on the page in both schemes", () => {
    expect(contrast("#3d5071", "#fbf9f5")).toBeGreaterThanOrEqual(7);
    expect(contrast("#9db4d6", "#171614")).toBeGreaterThanOrEqual(7);
  });
  test("Base does not load it: a page that draws no agent downloads no Fraunces", () => {
    expect(read("../../src/Base.astro")).not.toMatch(/agents\.css/);
    expect(read("../../src/styles/fonts.css")).not.toMatch(/Fraunces/);
  });
});
