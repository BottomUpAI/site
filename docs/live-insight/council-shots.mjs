// Writes the council page's pictures (docs/live-insight/screenshots/):
//   council-{desktop,phone}-{light,dark}-{full,stale,missing,partial,empty}.png
//   council-print.png (the full page as the print stylesheet draws it)
// from the fixtures in sites/apex/tests/fixtures/live-council, as a reader in
// Tokyo at a fixed clock. Not part of CI (the visual baselines are rendered in
// CI's container); run it by hand:
//
//   cd sites/apex && npm run build:fixtures
//   PORT=4399 node ../../packages/site-tools/serve.mjs &
//   PORT=4399 node ../../docs/live-insight/council-shots.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = new URL(".", import.meta.url);
const fixtures = new URL("../../sites/apex/tests/fixtures/live-council/", here);
const out = fileURLToPath(new URL("screenshots/", here));
const { chromium } = createRequire(new URL("../../sites/apex/package.json", here))("@playwright/test");
const port = process.env.PORT ?? "4399";

/** 09:10 in New York on the fixtures' day: five minutes after the snapshots. */
const NOW = new Date("2026-12-21T14:10:00Z");
const read = (dir, feed) => {
  for (const d of [dir, "full"]) {
    try {
      return readFileSync(new URL(`${d}/${feed}.json`, fixtures), "utf8");
    } catch {
      /* next */
    }
  }
};
const SCENES = {
  full: { now: NOW, variant: "full", drop: [] },
  // The same snapshots, two and a half hours old: everything faded.
  stale: { now: new Date("2026-12-21T16:35:00Z"), variant: "full", drop: [] },
  // The council feed is missing: its two panels hide, the others stay.
  missing: { now: NOW, variant: "full", drop: ["council"] },
  // The Mac slept: its last report is old, the hours stop at it, the days are there.
  partial: { now: NOW, variant: "partial", drop: [] },
  // Every feed missing: the panels hide; the page is its heading and the list of the agents.
  empty: { now: NOW, variant: "full", drop: ["council", "activity", "incidents"] },
};
const VIEWPORTS = { desktop: { width: 1280, height: 900 }, phone: { width: 390, height: 844 } };

const browser = await chromium.launch();
for (const [scene, { now, variant, drop }] of Object.entries(SCENES)) {
  for (const [vp, viewport] of Object.entries(VIEWPORTS)) {
    for (const scheme of ["light", "dark"]) {
      const ctx = await browser.newContext({ viewport, colorScheme: scheme, timezoneId: "Asia/Tokyo" });
      const page = await ctx.newPage();
      await page.clock.setFixedTime(now);
      await page.route("**/live/v1/*.json", (route) => {
        const feed = /\/live\/v1\/([a-z]+)\.json$/.exec(new URL(route.request().url()).pathname)?.[1];
        const body = feed && !drop.includes(feed) ? read(variant, feed) : undefined;
        return body === undefined ? route.fulfill({ status: 404 }) : route.fulfill({ status: 200, contentType: "application/json", body });
      });
      await page.goto(`http://localhost:${port}/council/`, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: `${out}council-${vp}-${scheme}-${scene}.png`, fullPage: true });
      await ctx.close();
    }
  }
}
{
  const ctx = await browser.newContext({ viewport: { width: 816, height: 1056 }, colorScheme: "light", timezoneId: "Asia/Tokyo" });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(NOW);
  await page.route("**/live/v1/*.json", (route) => {
    const feed = /\/live\/v1\/([a-z]+)\.json$/.exec(new URL(route.request().url()).pathname)?.[1];
    const body = feed ? read("full", feed) : undefined;
    return body === undefined ? route.fulfill({ status: 404 }) : route.fulfill({ status: 200, contentType: "application/json", body });
  });
  await page.goto(`http://localhost:${port}/council/`, { waitUntil: "networkidle" });
  await page.emulateMedia({ media: "print" });
  await page.screenshot({ path: `${out}council-print.png`, fullPage: true });
  await ctx.close();
}
await browser.close();
