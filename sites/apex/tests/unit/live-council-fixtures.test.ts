// The council page's snapshots (tests/fixtures/live-council: plausible text,
// made-up values) are snapshots the contract accepts, so a picture or a test
// never shows something the gate would refuse.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { checkSnapshot } from "@bottomuplabs/ui/live/check";
import { FEEDS, type Feed } from "@bottomuplabs/ui/live/core";

const ROOT = fileURLToPath(new URL("../fixtures/live-council/", import.meta.url));
const NOW = new Date("2026-12-21T14:10:00Z");

for (const dir of readdirSync(ROOT)) {
  for (const file of readdirSync(`${ROOT}${dir}`)) {
    test(`${dir}/${file} passes the contract`, () => {
      const value = JSON.parse(readFileSync(`${ROOT}${dir}/${file}`, "utf8")) as { feed: Feed };
      expect(value.feed).toBe(file.replace(".json", ""));
      expect(FEEDS).toContain(value.feed);
      expect(checkSnapshot(value.feed, value, { now: NOW })).toEqual([]);
    });
  }
}

test("the full activity set has queue.days, the old one has not, and the checks set has checks", () => {
  const read = (p: string) => JSON.parse(readFileSync(`${ROOT}${p}`, "utf8"));
  expect(read("full/activity.json").queue.days).toHaveLength(31);
  expect(read("old-activity/activity.json").queue).not.toHaveProperty("days");
  expect(read("full/council.json").today.some((t: { check?: string }) => t.check)).toBe(false);
  expect(read("checks/council.json").today.some((t: { check?: string }) => t.check)).toBe(true);
});

test("a now with missing passes the contract, and an empty one does not", () => {
  const activity = JSON.parse(readFileSync(`${ROOT}full/activity.json`, "utf8"));
  activity.now.missing = ["the laptop", "the server"];
  expect(checkSnapshot("activity", activity, { now: NOW })).toEqual([]);
  activity.now.missing = [];
  expect(checkSnapshot("activity", activity, { now: NOW })).not.toEqual([]);
});
