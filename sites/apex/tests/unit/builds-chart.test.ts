// The builds porthole (home's builds band) in the chart look: the porthole is drawn in CSS (no image, nothing remote), the bob is off
// under reduced motion, the lamp is a shape, and the component adds no field a build entry does not have.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const css = read("../../src/styles/builds-chart.css");
const comp = read("../../src/components/BuildPorthole.astro");
const page = read("../../src/pages/builds/index.astro");

describe("builds-chart.css", () => {
  test("every animation sits inside a no-preference query", () => {
    const outside = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}\n/, "");
    expect(css).toMatch(/prefers-reduced-motion: no-preference/);
    expect(outside.replace(/animation: none/g, "")).not.toMatch(/animation\s*:/);
  });
  test("the bezel is drawn, not an image; nothing remote", () => {
    expect(css).toMatch(/conic-gradient/);
    expect(css).not.toMatch(/url\(/);
    expect(css).not.toMatch(/https?:/);
  });
  test("the lamp for invitation is a ring with a bar, drawn by shape", () => {
    expect(css).toMatch(/\[data-access="invitation"\] \.bp-lamp::after/);
  });
});

describe("BuildPorthole.astro", () => {
  test("the lamp has words beside it; the picture has its size and lazy-loads unless first", () => {
    expect(comp).toMatch(/Invitation only/);
    expect(comp).toMatch(/Open to anyone/);
    expect(comp).toMatch(/width="640" height="336"/);
    expect(comp).toMatch(/loading=\{eager \? "eager" : "lazy"\}/);
  });
  test("compact mode drops the sentence, the date and the host", () => {
    for (const f of ["build.line", "build.built", "host"]) expect(comp).toMatch(new RegExp(`!compact && .*${f.replace(".", "\\.")}`));
  });
  test("only fields of a build entry are read; no inline style", () => {
    const fields = new Set([...comp.matchAll(/\bbuild\.(\w+)/g)].map((m) => m[1]));
    for (const f of fields) expect(["name", "url", "line", "picture", "app", "built"]).toContain(f);
    expect(comp).not.toMatch(/\bstyle=/);
  });
});

describe("the page", () => {
  // /builds/ is the wall now (src/wall, tests/unit/wall-render.test.ts); the porthole stays for home's builds band.
  test("the page is the wall, drawn at build time from loadWallThings(), in the chart look or not", () => {
    expect(page).toMatch(/const things = loadWallThings\(offices\);/);
    expect(page).toMatch(/renderWall\(things,/);
    expect(page).not.toMatch(/BuildPorthole|chartLook/);
  });
});
