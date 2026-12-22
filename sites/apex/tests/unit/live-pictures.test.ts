// The live snapshots the pictures use (tests/fixtures/live: plausible text,
// not the contract's test strings) are snapshots the contract accepts, so a
// picture never shows something the gate would refuse.
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { checkSnapshot } from "@bottomuplabs/ui/live/check";
import { FEEDS } from "@bottomuplabs/ui/live/core";

const PICTURES = new URL("../fixtures/live/", import.meta.url);
/** Just after the snapshots were taken (live-fixtures.ts FIXTURE_NOW). */
const NOW = new Date("2026-12-21T14:10:00Z");

for (const feed of FEEDS) {
  test(`the ${feed} picture snapshot passes the contract`, () => {
    const value = JSON.parse(readFileSync(new URL(`${feed}.json`, PICTURES), "utf8")) as { feed: string };
    expect(value.feed).toBe(feed);
    expect(checkSnapshot(feed, value, { now: NOW })).toEqual([]);
  });
}
