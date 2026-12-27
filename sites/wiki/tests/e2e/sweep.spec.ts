// Every card on every page, opened and measured; every page's text checked for text over text (packages/site-tools/sweep.ts).
import { sweepSpec } from "../../../../packages/site-tools/sweep";
import { PAGES } from "./pages";

// "moved" sends the reader on at once, so it cannot be held still and measured; csp.spec.ts and the unit tests cover it.
sweepSpec(PAGES.filter((p) => p.name !== "moved"), async (page, path) => {
  await page.goto(path, { waitUntil: "load" });
}, ["page-described"]);
