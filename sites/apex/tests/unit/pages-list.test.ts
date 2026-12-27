// The browser tests' page list says which pages carry a script, so the CSP
// test's titles and checks are right for each.
import { expect, test } from "vitest";
import { PAGES } from "../e2e/pages";
import { published } from "../../src/opera/gate.mjs";

// the plays, as the door says (not as pages.ts says): a play page carries its own script and has no baseline
const plays = published().map((p) => `opera (${String(p.record.title).toLowerCase()})`);

test("home, the weather map, the council page and the agent pages are the pages with a script", () => {
  expect(PAGES.filter((p) => p.script).map((p) => p.name)).toEqual(["home", "research page (weather map)", ...plays, "wardian case (crystals)", "wardian case (slime mould)", "council", ...PAGES.filter((p) => p.name.startsWith("agent page (")).map((p) => p.name)]);
  expect(PAGES.filter((p) => p.name.startsWith("agent page (")).map((p) => p.script)).not.toContain(undefined);
});

test("the council page has a visual baseline once the page is on: every page is checked", () => {
  // (the play page is a still and a script until Begin: its own spec, opera.spec.ts, tests it, and the CI container makes no baseline of it)
  // (nor of the house, a front drawn as SVG and three painted boards: opera-house.test.ts and a11y test it). Both are named here on purpose.
  // (nor of the paper at its dated addresses, or its list of back numbers: /paper/ is the same sheet and has one, taken of the fixtures' edition)
  const papers = PAGES.filter((p) => p.name.startsWith("paper (")).map((p) => p.name);
  expect(plays.length).toBeGreaterThan(0);
  expect(PAGES.find((p) => p.name === "paper")?.visual).not.toBe(false);
  expect(PAGES.filter((p) => p.visual === false).map((p) => p.name)).toEqual(["opera house", ...plays, ...papers]);
  expect(PAGES.find((p) => p.name === "council")).toBeDefined();
});
