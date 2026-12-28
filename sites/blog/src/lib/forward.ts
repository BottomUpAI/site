import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Post } from "./content.ts";

// The one switch: forward-posts.json at the site's root. Nathan has copied his posts to darkdell.net, so it is "on": each old address shows a
// short page that sends the reader to the post's own page there (a map, not a base: the addresses differ), says so in its canonical link, and
// builds none of the post's text. The post's file is never changed. A post on the list with no address in the map fails the build.
export type Forward = { on: boolean; map: Record<string, string> };

const HOST = "https://darkdell.net/";

export function forwardSetting(): Forward {
  const file = resolve(process.env["FORWARD_FILE"] || "forward-posts.json");
  const raw = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  const map = raw["map"] as Record<string, unknown> | undefined;
  const bad = () => new Error(`${file}: expected {"on": true or false, "map": {"/old/post/address/": "${HOST}new/address/"}}`);
  if (typeof raw["on"] !== "boolean" || Object.keys(raw).length !== 2 || typeof map !== "object" || map === null || Array.isArray(map)) throw bad();
  for (const [from, to] of Object.entries(map)) if (!/^\/\d{4}\/\d{2}\/\d{2}\/[a-z0-9-]+\/$/.test(from) || typeof to !== "string" || !to.startsWith(HOST) || !/^https:\/\/[^\s"<>]+$/.test(to)) throw bad();
  return { on: raw["on"], map: map as Record<string, string> };
}

/** Where a post goes, or undefined while the switch is off. */
export function forwardedTo(post: Pick<Post, "url">, setting: Forward = forwardSetting()): string | undefined {
  if (!setting.on) return undefined;
  const to = setting.map[post.url];
  if (to === undefined) throw new Error(`forward-posts.json is on, and ${post.url} has no address in its map`);
  return to;
}

/** The days page on darkdell.net: where /days/ goes, and a day that has no page of its own there. */
export const DAYS_HOME = `${HOST}days/`;

// Darkdell makes a page for a day at /days/YYYY/MM/DD/, from days.json. These days have none there (looked at Dec 27, 2026; Dec 26 had none yet either, being the day before: left off, its page comes at Darkdell's next build); they go to its days page.
// A new day on this site goes to its page: the days are built there from days.json, and a day with a page here gets one there at its next build.
const NO_DAY_PAGE = new Set(["2026-10-29", "2026-11-01"]);

/** Where a day's page goes: its page on Darkdell, or its days page when it has none. */
export function dayForwardedTo(date: string): string {
  return NO_DAY_PAGE.has(date) ? DAYS_HOME : `${DAYS_HOME}${date.replaceAll("-", "/")}/`;
}
