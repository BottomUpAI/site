// The browser tests' page list says which pages carry a script, so the CSP
// test's titles and checks are right for each.
import { expect, test } from "vitest";
import { PAGES } from "../e2e/pages";

test("home, the weather map, the council page and the agent pages are the pages with a script", () => {
  expect(PAGES.filter((p) => p.script).map((p) => p.name)).toEqual(["home", "research page (weather map)", "opera (put out by his own hand)", "council", ...PAGES.filter((p) => p.name.startsWith("agent page (")).map((p) => p.name)]);
  expect(PAGES.filter((p) => p.name.startsWith("agent page (")).map((p) => p.script)).not.toContain(undefined);
});

test("the council page has a visual baseline once the page is on: every page is checked", () => {
  // (the play page is a still and a script until Begin: its own spec, opera.spec.ts, tests it, and the CI container makes no baseline of it)
  expect(PAGES.filter((p) => p.visual === false).map((p) => p.name)).toEqual(["opera (put out by his own hand)"]);
  expect(PAGES.find((p) => p.name === "council")).toBeDefined();
});
