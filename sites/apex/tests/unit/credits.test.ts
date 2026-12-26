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

test("the shelf's bindings: each maker from a source, the doubtful left out, and the typeface that letters the spines", () => {
  const group = (h: string) => GROUPS.find((g) => g.h === h)!;
  const bindings = group("The bindings on the notebook shelf");
  expect(bindings.sub).toContain("1840 to 1910");
  const names = bindings.people.map((p) => p.n);
  for (const n of ["Archibald Leighton", "Joseph Zaehnsdorf & Joseph William Zaehnsdorf", "Thomas James Cobden-Sanderson", "The Doves Bindery", "Robert Riviere"]) expect(names).toContain(n);
  // unverified or doubtful in the research notes: not credited
  for (const n of ["Walter Crane", "Will Bradley", "Owen Jones", "Francis Bedford", "Louis Bouland", "Edward Bayntun"]) expect(names.join(" ")).not.toContain(n);
  expect(bindings.people.find((p) => p.n === "Robert Riviere")!.l).toContain("deficient in originality");
  const letters = group("Letters");
  expect(letters.sub).toMatch(/^Five typefaces/);
  expect(letters.people.map((p) => p.l).join(" ")).toContain("Playfair Display SC");
});
