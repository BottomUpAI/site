// The browser tests' page list says which pages carry a script, so the CSP
// test's titles and checks are right for each.
import { expect, test } from "vitest";
import { PAGES } from "../e2e/pages";

test("home and the council page are the pages with a script", () => {
  expect(PAGES.filter((p) => p.script).map((p) => p.name)).toEqual(["home", "council"]);
});

test("the council page has no visual baseline until CI renders one", () => {
  expect(PAGES.find((p) => p.name === "council")!.visual).toBe(false);
  expect(PAGES.filter((p) => p.visual === false).map((p) => p.name)).toEqual(["council"]);
});
