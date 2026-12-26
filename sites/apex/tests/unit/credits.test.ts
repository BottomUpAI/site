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

test("the weather map's sheets: the officials named on them and the one printer's line, each from a source, and its data sources", () => {
  const group = (h: string) => GROUPS.find((g) => g.h === h)!.people;
  const sheets = group("The weather map’s sheets and their makers");
  for (const n of ["Albert J. Myer", "W. B. Hazen", "Mark W. Harrington", "Willis L. Moore", "H. A. Hazen", "H. C. Frankenfield & H. J. Cox", "Signal Office Lith."]) {
    expect(sheets.map((p) => p.n)).toContain(n);
  }
  // what is printed on a sheet is sourced to that sheet's scan in the NOAA Central Library
  for (const p of sheets.filter((p) => /sheet of|printer/.test(p.l))) expect(p.s, p.n).toMatch(/^https:\/\/library\.oarcloud\.noaa\.gov\/docs\.lib\/htdocs\/rescue\/dwm\/\d{4}\/\d{8}\.pdf$/);
  const data = group("What the weather map is drawn from").map((p) => p.n);
  expect(data).toEqual(["National Weather Service", "NOAA Aviation Weather Center", "US Census Bureau", "Mike Bostock", "Natural Earth", "Open-Meteo"]);
});
