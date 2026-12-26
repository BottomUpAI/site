// The browser tests' page list says which pages carry a script, so the CSP
// test's titles and checks are right for each.
import { expect, test } from "vitest";
import { PAGES } from "../e2e/pages";

test("home, the weather map, the council page and the agent pages are the pages with a script", () => {
  expect(PAGES.filter((p) => p.script).map((p) => p.name)).toEqual(["home", "research page (weather map)", "council", ...PAGES.filter((p) => p.name.startsWith("agent page (")).map((p) => p.name)]);
  expect(PAGES.filter((p) => p.name.startsWith("agent page (")).map((p) => p.script)).not.toContain(undefined);
});

test("the council page has a visual baseline once the page is on: every page is checked", () => {
  expect(PAGES.filter((p) => p.visual === false).map((p) => p.name)).toEqual([]);
  expect(PAGES.find((p) => p.name === "council")).toBeDefined();
});
