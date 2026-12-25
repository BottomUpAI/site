// Every card on every page template, opened and measured; every page's text checked for text over text.
// The walker and its rules are in packages/site-tools/sweep.ts. Marks come from the live snapshots on home, the council page and the agent pages.
import { type Page, test } from "@playwright/test";
import { sweepSpec } from "../../../../packages/site-tools/sweep";
import { councilSnapshots, FIXTURE_NOW, serveCouncil, serveLive, snapshots } from "./live-fixtures";
import { PAGES, researchStudies } from "./pages";

// One page of each template: the research studies share a page per chart kind, and the agents' pages (one template; each hero is its own drawing, with no card) one page.
const seen = new Set<string>();
const study = new Map(researchStudies().map(({ slug, study }) => [`/research/${slug}/`, study.chart.kind]));
const TEMPLATES = PAGES.filter(({ path }) => {
  const key = study.has(path) ? `study:${study.get(path)}` : path.startsWith("/agents/") ? "agent" : path;
  return !seen.has(key) && seen.add(key);
});

test.use({ timezoneId: "Asia/Tokyo" });

async function open(page: Page, path: string) {
  await page.clock.setFixedTime(FIXTURE_NOW);
  // The council page's feeds, and for an agent's page the systems feed as well.
  if (path === "/council/") await serveCouncil(page, FIXTURE_NOW, councilSnapshots(FIXTURE_NOW));
  else if (path.startsWith("/agents/")) await serveCouncil(page, FIXTURE_NOW, { ...councilSnapshots(FIXTURE_NOW), systems: snapshots(FIXTURE_NOW).systems });
  else await serveLive(page, FIXTURE_NOW, "pictures");
  await page.goto(path, { waitUntil: "networkidle" });
}

// Pages known to hold cards: finding none on one of these is a fault in the sweep, not a quiet page.
sweepSpec(TEMPLATES, open, ["home", "about", "timeline", "council"]);
