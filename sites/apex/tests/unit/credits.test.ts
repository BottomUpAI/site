// The credits data: every line has a source that is an https address, no name twice, and the footer links the page.
import { expect, test } from "vitest";
import { chartMap } from "@bottomuplabs/ui/nav";
import { GROUPS, STAGE, WALL } from "../../src/data/credits";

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

test("the builds wall credits its painter tool, lettering, tide data and idea", () => {
  expect(WALL.map((w) => w.part)).toEqual(["The painted boards", "Lettering", "The tide gauge", "One wall of things made"]);
  const text = WALL.map((w) => w.owes + w.ours).join(" ");
  for (const k of ["Playfair Display", "Claus Eggers Sørensen", "9418767", "famelos.com", "no painter is named"]) expect(text).toContain(k);
  for (const w of WALL) { expect(w.owes.trim()).not.toBe(""); expect(w.ours.trim()).not.toBe(""); }
});

test("the footer links /credits/ on every host", () => {
  for (const apex of [true, false]) {
    const links = chartMap(apex, true, true).flatMap((g) => g.links);
    expect(links.find((l) => l.label === "Credits")?.href).toBe("https://bottomuplabs.ai/credits/");
  }
});
