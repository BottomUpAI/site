// Every card on every page, opened and measured; every page's text checked for text over text (packages/site-tools/sweep.ts).
import { sweepSpec } from "../../../../packages/site-tools/sweep";
import { PAGES } from "./pages";

sweepSpec(PAGES, async (page, path) => {
  await page.goto(path, { waitUntil: "load" });
}, ["post-voices", "day-full", "days"]);
