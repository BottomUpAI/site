// The credits data: every line has a source that is an https address, no name twice, and the footer links the page.
import { expect, test } from "vitest";
import { chartMap } from "@bottomuplabs/ui/nav";
import { GROUPS, STAGE } from "../../src/data/credits";

test("every credit has a name, a line and an https source", () => {
  const all = GROUPS.flatMap((g) => g.people);
  expect(all.length).toBeGreaterThan(50);
  for (const p of all) {
    expect(p.n.trim(), "name").not.toBe("");
    expect(p.l.trim(), p.n).not.toBe("");
    expect(p.s, p.n).toMatch(/^https:\/\//);
  }
  const names = all.map((p) => p.n);
  expect(new Set(names).size).toBe(names.length);
  expect(STAGE.map((s) => s.part)).toContain("Wave boards");
});

test("the footer links /credits/ on every host", () => {
  for (const apex of [true, false]) {
    const links = chartMap(apex, true, true).flatMap((g) => g.links);
    expect(links.find((l) => l.label === "Credits")?.href).toBe("https://bottomuplabs.ai/credits/");
  }
});
