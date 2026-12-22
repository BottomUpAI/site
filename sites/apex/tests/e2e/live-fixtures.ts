// Serves the live snapshots for browser tests, their dates moved to the
// test's today in New York, so the page draws them as today's: the shared
// good fixtures (packages/ui/tests/live/fixtures/good), which hold the
// contract's test strings, or the plausible set the pictures use
// (tests/fixtures/live, checked against the contract in live-pictures.test.ts).
// Without this, every /live/v1/*.json 404s, as it does when the house is down.
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { FEEDS, HOME_ZONE, todayIn } from "@bottomuplabs/ui/live/core";

const SETS = {
  good: new URL("../../../../packages/ui/tests/live/fixtures/good/", import.meta.url),
  pictures: new URL("../fixtures/live/", import.meta.url),
};
export type FixtureSet = keyof typeof SETS;
/** The day the fixtures were written for. */
const FIXTURE_DAY = "2026-12-21";
/** 09:10 on that day in New York, five minutes after the fixtures' snapshots
 *  and on the day of the fixture line: every slot is fresh and ✎ shows. Tests
 *  that draw home fix the page's clock here, so their pictures never move. */
export const FIXTURE_NOW = new Date("2026-12-21T14:10:00Z");
const DAY = 86_400_000;

function shift(value: unknown, days: number): unknown {
  if (typeof value === "string") {
    if (/^\d{4}-\d\d-\d\d$/.test(value)) return new Date(Date.parse(value) + days * DAY).toISOString().slice(0, 10);
    if (/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(value)) return new Date(Date.parse(value) + days * DAY).toISOString();
    return value;
  }
  if (Array.isArray(value)) return value.map((v) => shift(v, days));
  if (typeof value === "object" && value !== null) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shift(v, days)]));
  return value;
}

/** Each feed's fixture from `set`, as of `now`'s day in New York. */
export function snapshots(now: Date, set: FixtureSet = "good"): Record<string, unknown> {
  const days = Math.round((Date.parse(todayIn(HOME_ZONE, now)) - Date.parse(FIXTURE_DAY)) / DAY);
  return Object.fromEntries(FEEDS.map((feed) => [feed, shift(JSON.parse(readFileSync(new URL(`${feed}.json`, SETS[set]), "utf8")), days)]));
}

/** Answers /live/v1/<feed>.json with the fixtures from `set` as of `now`. */
export async function serveLive(page: Page, now = new Date(), set: FixtureSet = "good"): Promise<void> {
  const snaps = snapshots(now, set);
  await page.route("**/live/v1/*.json", (route) => {
    const feed = /\/live\/v1\/([a-z]+)\.json$/.exec(new URL(route.request().url()).pathname)?.[1] ?? "";
    const snap = snaps[feed];
    return snap === undefined ? route.fulfill({ status: 404 }) : route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(snap) });
  });
}
