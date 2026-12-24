// The small pieces of the live contract that home's script needs: the feed
// names, the offices and roles, the light ids, the hosts a link may point at, and his
// day and staleness. check.ts
// re-exports them; the browser imports this file, so the validator and its
// JSON stay out of home's bundle.

export const FEEDS = ["today", "council", "systems", "incidents", "activity"] as const;
export type Feed = (typeof FEEDS)[number];

export const OFFICES = [
  "the Small Council",
  "the Castellan",
  "the Workshop",
  "the Citadel",
  "the Goldentooth Works",
  "the Garden",
  "the Library",
  "the Treasury",
  "the Night's Watch",
] as const;
export type Office = (typeof OFFICES)[number];

/** What a working agent can be counted as: an office's job, the on-call
 *  engineer, a loop, a session, or a subagent that is building (it edited
 *  files) or reading. A fixed list, in the order home draws them. */
export const ROLES = [...OFFICES, "the on-call engineer", "loop", "session", "building", "reading"] as const;
export type Role = (typeof ROLES)[number];

/** The values of a council turn's `check`, as the contract spells them (the
 *  schema's enum, which a test compares). */
export const CHECKS = ["passed", "sent back, then passed", "held"] as const;
export type Check = (typeof CHECKS)[number];

/** The sources of the agent count that may be named in `activity.now.missing`
 *  as not having reported (the schema's enum, which a test compares). */
export const MISSING = ["the laptop", "the server"] as const;
export type Missing = (typeof MISSING)[number];

/** The three public counts of `activity.counts`, each given as a value or named
 *  in its `missing` (the schema's enum, which a test compares). */
export const COUNT_NAMES = ["waiting", "builds", "questions"] as const;
export type CountName = (typeof COUNT_NAMES)[number];

export const LIGHT_IDS = ["cluster-nodes", "cluster-alerts", "cluster-flux", "site", "site-deploy", "forge-mirror", "downdelving-prs"] as const;
export type LightId = (typeof LIGHT_IDS)[number];

/** The hosts a snapshot's link may point at: rules.json's allowedHosts, copied
 *  here so the page needn't bundle rules.json (a test keeps the two equal). */
export const ALLOWED_HOSTS = ["bottomuplabs.ai", "*.bottomuplabs.ai", "bitterbridge.net", "*.bitterbridge.net"] as const;

/** Whether `host` is one of ALLOWED_HOSTS, a "*." entry covering subdomains. */
export function isAllowedHost(host: string): boolean {
  const h = host.toLowerCase();
  return ALLOWED_HOSTS.some((a) => (a.startsWith("*.") ? h.endsWith(a.slice(1)) : h === a));
}

/** Snapshots older than this are drawn faded. */
export const STALE_MINUTES = 20;
/** His day is a New York day. */
export const HOME_ZONE = "America/New_York";

/** Whether a snapshot time is older than STALE_MINUTES (or not a time at all). */
export function isStale(atTime: string, now: Date): boolean {
  const t = Date.parse(atTime);
  return Number.isNaN(t) || now.getTime() - t > STALE_MINUTES * 60_000;
}

/** The calendar date ("YYYY-MM-DD") at `now` in a time zone. */
export function todayIn(zone: string, now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
