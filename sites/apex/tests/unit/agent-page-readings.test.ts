// The readers: each feed field becomes a reading the kit can draw, or "missing". Fixtures only; the
// gap rules are metrics.json's (a missing day is a gap, a late feed is missing, an absent office key in a
// fresh feed is a true 0).
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { FUTURE_MINUTES, checkSnapshot } from "@bottomuplabs/ui/live/check";
import { describe, expect, test } from "vitest";
import { FUTURE_MS, readAlerts, readBuilds, readCrowd, readDays, readFlux, readIncidents, readNodes, readQueue, readQuestions, readWaiting, readWorking, type Snaps } from "../../src/lib/agent-page-readings.ts";

const OFFICE = "the Goldentooth Works";
const NOW = new Date("2026-12-21T14:10:00Z");
const json = (p: string) => JSON.parse(readFileSync(fileURLToPath(new URL(p, import.meta.url)), "utf8"));
const snaps = (): Snaps => ({
  systems: json("../../../../packages/ui/tests/live/fixtures/good/systems.json"),
  council: json("../fixtures/live-council/full/council.json"),
  activity: json("../fixtures/live-council/full/activity.json"),
  incidents: json("../fixtures/live-council/full/incidents.json"),
});
const light = (s: Snaps, id: string): any => (s.systems as any).lights.find((l: any) => l.id === id);

describe("nodes", () => {
  test("a reading", () => expect(readNodes(snaps(), NOW)).toMatchObject({ state: "ok", value: 7, of: 8, source: "Prometheus" }));
  test("a true 0 of 8 is a reading", () => {
    const s = snaps();
    light(s, "cluster-nodes").value = 0;
    expect(readNodes(s, NOW)).toMatchObject({ state: "ok", value: 0, of: 8 });
  });
  test("older than 20 minutes is stale, never missing", () => expect(readNodes(snaps(), new Date("2026-12-21T14:26:00Z")).state).toBe("stale"));
  test.each([
    ["no systems feed", (s: Snaps) => delete s.systems],
    ["no such light", (s: Snaps) => ((s.systems as any).lights = [])],
    ["unknown", (s: Snaps) => (light(s, "cluster-nodes").state = "unknown")],
    ["a string", (s: Snaps) => (light(s, "cluster-nodes").value = "7")],
    ["negative", (s: Snaps) => (light(s, "cluster-nodes").value = -1)],
    ["fractional", (s: Snaps) => (light(s, "cluster-nodes").value = 7.5)],
    ["huge", (s: Snaps) => (light(s, "cluster-nodes").value = 1e12)],
    ["more than the whole", (s: Snaps) => (light(s, "cluster-nodes").value = 9)],
    ["no whole", (s: Snaps) => delete light(s, "cluster-nodes").of],
    ["a whole of 0", (s: Snaps) => (light(s, "cluster-nodes").of = 0)],
    ["a time from the future", (s: Snaps) => (light(s, "cluster-nodes").at = "2026-12-22T14:05:00Z")],
    ["no time", (s: Snaps) => delete light(s, "cluster-nodes").at],
    ["a feed of another name", (s: Snaps) => ((s.systems as any).feed = "council")],
  ])("%s is not reported", (_n, edit) => {
    const s = snaps();
    edit(s);
    const r = readNodes(s, NOW);
    expect(r.state).toBe("missing");
    expect(r).not.toHaveProperty("value");
  });
  test("a source that is not a name is replaced by the feed's own", () => {
    const s = snaps();
    light(s, "cluster-nodes").source = "<script>x</script>";
    expect(readNodes(s, NOW).source).toBe("systems");
  });
});

describe("alerts", () => {
  test("a reading with its day's range", () => expect(readAlerts(snaps(), NOW)).toMatchObject({ state: "ok", value: 0, lo: 0, hi: 1 }));
  test("a bad sample drops the range, not the reading", () => {
    const s = snaps();
    light(s, "cluster-alerts").spark = [0, -1, 2];
    const r = readAlerts(s, NOW);
    expect(r).toMatchObject({ state: "ok", value: 0 });
    expect(r).not.toHaveProperty("hi");
  });
  test("the range always holds the value now", () => {
    const s = snaps();
    light(s, "cluster-alerts").value = 4;
    expect(readAlerts(s, NOW)).toMatchObject({ hi: 4, lo: 0 });
  });
  test("negative or unknown is not reported", () => {
    const s = snaps();
    light(s, "cluster-alerts").value = -2;
    expect(readAlerts(s, NOW).state).toBe("missing");
    const t = snaps();
    light(t, "cluster-alerts").state = "unknown";
    expect(readAlerts(t, NOW).state).toBe("missing");
  });
});

describe("gitops", () => {
  test("synced is a pennant, failing is bad", () => {
    expect(readFlux(snaps(), NOW)).toMatchObject({ state: "ok", word: "synced", s: "ok" });
    const s = snaps();
    light(s, "cluster-flux").value = "failing";
    light(s, "cluster-flux").state = "bad";
    expect(readFlux(s, NOW)).toMatchObject({ word: "failing", s: "bad" });
  });
  test.each(["unknown", "<b>synced</b>", 3, "up"])("%s is not reported", (v) => {
    const s = snaps();
    light(s, "cluster-flux").value = v;
    expect(readFlux(s, NOW).state).toBe("missing");
  });
});

describe("queue", () => {
  test("the office's own row", () => expect(readQueue(snaps(), OFFICE, NOW)).toMatchObject({ state: "ok", open: 22, held: 14, finished: 1 }));
  test("an office with no key in a fresh feed is a true 0", () => {
    const s = snaps();
    delete (s.activity as any).queue.offices[OFFICE];
    expect(readQueue(s, OFFICE, NOW)).toMatchObject({ state: "ok", open: 0, held: 0, finished: 0 });
  });
  test("in a late feed the same absence is not reported, and a present row is stale", () => {
    const late = new Date("2026-12-21T15:00:00Z");
    const s = snaps();
    expect(readQueue(s, OFFICE, late).state).toBe("stale");
    delete (s.activity as any).queue.offices[OFFICE];
    expect(readQueue(s, OFFICE, late).state).toBe("missing");
  });
  test("one bad count, no office, an unknown office: not reported", () => {
    const s = snaps();
    (s.activity as any).queue.offices[OFFICE].held = -1;
    expect(readQueue(s, OFFICE, NOW).state).toBe("missing");
    expect(readQueue(snaps(), null, NOW).state).toBe("missing");
    expect(readQueue(snaps(), "the Moon", NOW).state).toBe("missing");
    expect(readQueue(snaps(), "__proto__", NOW).state).toBe("missing");
  });
});

describe("turns a day", () => {
  test("31 days ending today, today partial", () => {
    const r = readDays(snaps(), OFFICE, NOW) as any;
    expect(r.state).toBe("ok");
    expect(r.days.length).toBeLessThanOrEqual(31);
    expect(r.days.at(-1)).toMatchObject({ date: "2026-12-21", partial: true });
    expect(r.days.filter((d: any) => d.partial)).toHaveLength(1);
  });
  test("a date the feed lacks is a gap, an absent office key on a listed date is 0", () => {
    const s = snaps();
    const days = (s.council as any).days;
    const gone = days.splice(5, 1)[0].date;
    days[2].offices = {};
    const r = readDays(s, OFFICE, NOW) as any;
    expect(r.days.find((d: any) => d.date === gone)).toBeUndefined();
    expect(r.days.find((d: any) => d.date === days[2].date).v).toBe(0);
  });
  test("a day the feed has not given yet is a gap today, never 0", () => {
    const s = snaps();
    (s.council as any).days = (s.council as any).days.filter((d: any) => d.date !== "2026-12-21");
    const r = readDays(s, OFFICE, NOW) as any;
    expect(r.days.at(-1)).toMatchObject({ date: "2026-12-21", v: null });
  });
  test("a repeated date, a future date, a bad count: the date is not counted", () => {
    const s = snaps();
    const days = (s.council as any).days;
    days.push({ ...days[0] }, { date: "2027-01-01", count: 1, offices: { [OFFICE]: 1 } }, { date: "2026-12-20", count: 1, offices: { [OFFICE]: "many" } });
    const r = readDays(s, OFFICE, NOW) as any;
    expect(r.days.find((d: any) => d.date === days[0].date).v).toBeNull();
    expect(r.days.some((d: any) => d.date === "2027-01-01")).toBe(false);
    expect(r.days.find((d: any) => d.date === "2026-12-20").v).toBeNull();
  });
  test("nothing counted, no list, a stale feed", () => {
    const s = snaps();
    (s.council as any).days = [];
    expect(readDays(s, OFFICE, NOW).state).toBe("missing");
    expect(readDays({ council: { ...(snaps().council as object), days: "x" } }, OFFICE, NOW).state).toBe("missing");
    expect(readDays(snaps(), OFFICE, new Date("2026-12-21T16:00:00Z")).state).toBe("stale");
  });
});

describe("incidents", () => {
  test("only this office's, open ones have no closing", () => {
    const r = readIncidents(snaps(), OFFICE, NOW) as any;
    expect(r.rows.map((x: any) => x.id)).toEqual(["2026-12-04-disk-pressure", "2026-12-19-flux-stuck"]);
    expect(r.rows[1].closed).toBeNull();
    expect(r.rows.every((x: any) => x.office === OFFICE)).toBe(true);
  });
  test("a true empty list is a reading of none", () => {
    const s = snaps();
    (s.incidents as any).items = [];
    expect(readIncidents(s, OFFICE, NOW)).toMatchObject({ state: "ok", rows: [] });
  });
  test("a garbled item of this office makes the log not reported; another office's garbage is not ours", () => {
    const s = snaps();
    (s.incidents as any).items.push({ id: "x", opened: "soon", by: OFFICE });
    expect(readIncidents(s, OFFICE, NOW).state).toBe("missing");
    const t = snaps();
    (t.incidents as any).items.push({ id: 7, opened: "soon", by: "the Workshop" });
    expect(readIncidents(t, OFFICE, NOW).state).toBe("ok");
  });
  test("a postmortem link is only said when it is an allowed https link", () => {
    const s = snaps();
    (s.incidents as any).items[1].postmortem = "javascript:alert(1)";
    const rows = (readIncidents(s, OFFICE, NOW) as any).rows;
    expect(rows.every((r: any) => r.postmortem === undefined)).toBe(true);
  });
});

// ---- the three counts, working now and the hours (fixtures only; the counts block is the contract's example) ----
const COUNTS = { at: "2026-12-21T14:05:00Z", waiting: 2, builds: { used: 3, limit: 5 }, questions: 1 };
const ALL = ["waiting", "builds", "questions"];
const withCounts = (counts: unknown): Snaps => {
  const s = snaps();
  (s.activity as any).counts = counts;
  return s;
};
describe("counts: absent, stale or malformed is never 0", () => {
  test("no counts block at all: all three are not reported (the feed as it is today)", () => {
    for (const read of [readWaiting, readBuilds, readQuestions]) expect(read(snaps(), NOW)).toMatchObject({ state: "missing" });
    expect(readWaiting(snaps(), NOW)).not.toHaveProperty("value");
  });
  test("readings from a fresh block", () => {
    const s = withCounts(COUNTS);
    expect(readWaiting(s, NOW)).toMatchObject({ state: "ok", value: 2, of: 10, source: "agent counter" });
    expect(readBuilds(s, NOW)).toMatchObject({ state: "ok", value: 3, of: 5 });
    expect(readQuestions(s, NOW)).toMatchObject({ state: "ok", value: 1 });
  });
  test("true zeros are readings, in a fresh block only", () => {
    const s = withCounts({ at: COUNTS.at, waiting: 0, builds: { used: 0, limit: 5 }, questions: 0 });
    expect(readWaiting(s, NOW)).toMatchObject({ state: "ok", value: 0 });
    expect(readBuilds(s, NOW)).toMatchObject({ state: "ok", value: 0, of: 5 });
    expect(readQuestions(s, NOW)).toMatchObject({ state: "ok", value: 0 });
    expect(readWaiting(s, new Date("2026-12-21T15:36:00Z")).state).toBe("missing");
    expect(readWaiting(s, new Date("2026-12-21T15:35:00Z")).state).toBe("ok");
  });
  test("the waiting dial's scale is the page's round scale above the value: 10, 20, 50, 100, then pinned at 100", () => {
    for (const [v, of] of [[0, 10], [9, 10], [10, 20], [11, 20], [49, 50], [50, 100], [99, 100], [100, 100], [4000, 100]] as const) expect(readWaiting(withCounts({ at: COUNTS.at, waiting: v }), NOW), String(v)).toMatchObject({ value: v, of });
  });
  test("a limit above 100 is a real limit", () => expect(readBuilds(withCounts({ at: COUNTS.at, builds: { used: 40, limit: 250 }, missing: ["waiting", "questions"] }), NOW)).toMatchObject({ state: "ok", value: 40, of: 250 }));
  test("used above the limit is drawn as given", () => expect(readBuilds(withCounts({ at: COUNTS.at, builds: { used: 7, limit: 5 }, missing: ["waiting", "questions"] }), NOW)).toMatchObject({ state: "ok", value: 7, of: 5 }));
  test("builds are the builder's UTC day: a block from before 00:00 UTC is not reported after it", () => {
    const s = withCounts({ at: "2026-12-24T23:50:00Z", waiting: 1, builds: { used: 5, limit: 5 }, questions: 0 });
    expect(readBuilds(s, new Date("2026-12-24T23:59:00Z"))).toMatchObject({ state: "ok", value: 5, of: 5 });
    expect(readBuilds(s, new Date("2026-12-25T00:01:00Z")).state).toBe("missing");
    expect(readBuilds(s, new Date("2026-12-25T01:15:00Z"))).not.toHaveProperty("value");
    // the other counts are not day counts: they stay drawn
    expect(readWaiting(s, new Date("2026-12-25T00:01:00Z"))).toMatchObject({ state: "ok", value: 1 });
    // a block a little ahead of a slow clock across midnight is the new day's: not yesterday's count
    expect(readBuilds(withCounts({ at: "2026-12-25T00:01:00Z", builds: { used: 0, limit: 5 }, missing: ["waiting", "questions"] }), new Date("2026-12-24T23:59:00Z")).state).toBe("missing");
  });
  test("one field missing leaves the others drawn", () => {
    const s = withCounts({ at: COUNTS.at, questions: 3, missing: ["waiting", "builds"] });
    expect(readWaiting(s, NOW).state).toBe("missing");
    expect(readBuilds(s, NOW).state).toBe("missing");
    expect(readQuestions(s, NOW)).toMatchObject({ state: "ok", value: 3 });
  });
  test("a count named in missing is not reported; one also given is a contract break the gate refuses, so the whole block is not read", () => {
    const named = withCounts({ at: COUNTS.at, builds: COUNTS.builds, questions: 1, missing: ["waiting"] });
    expect(readWaiting(named, NOW).state).toBe("missing");
    expect(readBuilds(named, NOW).state).toBe("ok");
    const s = withCounts({ at: COUNTS.at, waiting: 2, builds: COUNTS.builds, questions: 1, missing: ["waiting"] });
    for (const read of [readWaiting, readBuilds, readQuestions]) expect(read(s, NOW).state).toBe("missing");
    const all = withCounts({ at: COUNTS.at, missing: ALL });
    for (const read of [readWaiting, readBuilds, readQuestions]) expect(read(all, NOW).state).toBe("missing");
  });
  test("a count that is neither given nor named is not reported (never 0)", () => {
    const s = withCounts({ at: COUNTS.at, waiting: 2 });
    expect(readWaiting(s, NOW)).toMatchObject({ state: "ok", value: 2 });
    expect(readQuestions(s, NOW).state).toBe("missing");
  });
  test("a time up to the contract's 5 minutes ahead is read (a slow visitor clock); 6 minutes ahead is not a reading", () => {
    expect(readWaiting(withCounts({ ...COUNTS, at: "2026-12-21T14:12:00Z" }), NOW)).toMatchObject({ state: "ok", value: 2 });
    expect(readWaiting(withCounts({ ...COUNTS, at: "2026-12-21T14:16:00Z" }), NOW).state).toBe("missing");
    const s = snaps();
    light(s, "cluster-nodes").at = "2026-12-21T14:12:00Z";
    expect(readNodes(s, NOW).state).toBe("ok");
    light(s, "cluster-nodes").at = "2026-12-21T14:16:00Z";
    expect(readNodes(s, NOW).state).toBe("missing");
    expect(FUTURE_MS).toBe(FUTURE_MINUTES * 60_000);
  });
  test.each([
    ["no time", { ...COUNTS, at: undefined }],
    ["a bad time", { ...COUNTS, at: "yesterday" }],
    ["a time from the future", { ...COUNTS, at: "2026-12-21T15:00:00Z" }],
    ["91 minutes old (held an hour by design, read for 90)", { ...COUNTS, at: "2026-12-21T12:39:00Z" }],
    ["an unknown key", { ...COUNTS, extra: 1 }],
    ["the old names", { at: COUNTS.at, waiting_on_him: 2, builds_today: { used: 3, limit: 5 }, questions_week: 1 }],
    ["a missing that is not an array", { ...COUNTS, missing: "waiting" }],
    ["an empty missing", { ...COUNTS, missing: [] }],
    ["a missing with a duplicate", { at: COUNTS.at, questions: 1, builds: COUNTS.builds, missing: ["waiting", "waiting"] }],
    ["a missing with an unknown name", { ...COUNTS, missing: ["money"] }],
    ["a missing that is null", { ...COUNTS, missing: null }],
    ["a count both given and named in missing", { ...COUNTS, missing: ["waiting"] }],
    ["a time without seconds (the gate refuses it)", { ...COUNTS, at: "2026-12-21T14:05Z" }],
    ["a time without Z", { ...COUNTS, at: "2026-12-21T14:05:00" }],
    ["null", null],
    ["an array", [COUNTS]],
    ["a string", "counts"],
  ])("a block with %s draws nothing", (_n, block) => {
    for (const read of [readWaiting, readBuilds, readQuestions]) expect(read(withCounts(block), NOW).state).toBe("missing");
  });
  test.each([
    ["a string", "2"], ["negative", -1], ["fractional", 1.5], ["huge", 1e12], ["over 100000", 100001], ["null", null], ["a boolean", true], ["an object", {}], ["NaN as null", Number.NaN],
  ])("a waiting count that is %s is not reported", (_n, v) => expect(readWaiting(withCounts({ ...COUNTS, waiting: v }), NOW).state).toBe("missing"));
  test.each([
    ["limit 0", { used: 0, limit: 0 }], ["limit a string", { used: 1, limit: "5" }], ["no limit", { used: 1 }], ["no used", { limit: 5 }], ["negative used", { used: -1, limit: 5 }],
    ["fractional", { used: 1.5, limit: 5 }], ["a limit over 100000", { used: 1, limit: 100001 }], ["an extra key", { used: 1, limit: 5, left: 4 }], ["a number", 3],
  ])("builds with %s is not reported", (_n, b) => {
    const r = readBuilds(withCounts({ ...COUNTS, builds: b }), NOW);
    expect(r.state).toBe("missing");
    expect(r).not.toHaveProperty("value");
  });
  test("a poisoned prototype key is nothing", () => {
    const s = withCounts(JSON.parse('{"at":"2026-12-21T14:05:00Z","__proto__":{"waiting":5}}'));
    expect(readWaiting(s, NOW).state).toBe("missing");
  });
});

// The contract's own good fixtures go through the gate's checker AND the readers: what the schema accepts
// the page draws, under the same names (the oracle is the fixture's own block: a count given is drawn as
// given, a count named in `missing` is not reported).
describe("counts: the contract's good fixtures are read under the schema's names", () => {
  const dir = "../../../../packages/ui/tests/live/fixtures/good/";
  const files = readdirSync(fileURLToPath(new URL(dir, import.meta.url))).filter((f) => /^activity-counts.*\.json$/.test(f));
  test("there are fixtures to read", () => expect(files.length).toBeGreaterThanOrEqual(5));
  test.each(files)("%s", (file) => {
    const activity = json(dir + file);
    const at = new Date(Date.parse(activity.counts.at) + 5 * 60_000);
    expect(checkSnapshot("activity", activity, { now: at })).toEqual([]);
    const c = activity.counts as Record<string, any>;
    const named: string[] = c.missing ?? [];
    const s: Snaps = { activity };
    const expectOf = (name: string, r: Record<string, unknown>, ok: Record<string, unknown>) =>
      named.includes(name) ? expect(r.state, `${file} ${name}`).toBe("missing") : expect(r, `${file} ${name}`).toMatchObject({ state: "ok", at: c.at, ...ok });
    expectOf("waiting", readWaiting(s, at), { value: c.waiting });
    expectOf("builds", readBuilds(s, at), { value: c.builds?.used, of: c.builds?.limit });
    expectOf("questions", readQuestions(s, at), { value: c.questions });
  });
  test("a block under the old names is refused by both", () => {
    const activity = json(dir + "activity-counts.json");
    activity.counts = { at: activity.counts.at, waiting_on_him: 2, builds_today: { used: 3, limit: 5 }, questions_week: 1 };
    const at = new Date(Date.parse(activity.counts.at) + 60_000);
    expect(checkSnapshot("activity", activity, { now: at })).not.toEqual([]);
    for (const read of [readWaiting, readBuilds, readQuestions]) expect(read({ activity }, at).state).toBe("missing");
  });
});

describe("working now", () => {
  const OFFICE = "the Small Council";
  test("an office's count", () => {
    const s = snaps();
    (s.activity as any).now.roles[OFFICE] = 2;
    expect(readWorking(s, OFFICE, NOW)).toMatchObject({ state: "ok", value: 2 });
  });
  test("no key in a fresh now is 0; with a silent source it is not reported", () => {
    const s = snaps();
    delete (s.activity as any).now.roles[OFFICE];
    expect(readWorking(s, OFFICE, NOW)).toMatchObject({ state: "ok", value: 0 });
    (s.activity as any).now.missing = ["the laptop"];
    expect(readWorking(s, OFFICE, NOW).state).toBe("missing");
  });
  test.each([
    ["a string", "the laptop"], ["null", null], ["an object", {}], ["an empty list", []], ["an unknown source", ["the attic"]], ["a duplicate", ["the laptop", "the laptop"]], ["a number", 1],
  ])("a now.missing that is %s is a broken block: not reported, never 0", (_n, m) => {
    const s = snaps();
    delete (s.activity as any).now.roles[OFFICE];
    (s.activity as any).now.missing = m;
    expect(readWorking(s, OFFICE, NOW).state).toBe("missing");
    expect(readWorking(s, OFFICE, NOW)).not.toHaveProperty("value");
    (s.activity as any).now.roles[OFFICE] = 2;
    expect(readWorking(s, OFFICE, NOW).state).toBe("missing");
  });
  test("a well-formed now.missing still lets a given count be drawn; only an absent key allows the 0", () => {
    const s = snaps();
    (s.activity as any).now.roles[OFFICE] = 2;
    (s.activity as any).now.missing = ["the server"];
    expect(readWorking(s, OFFICE, NOW)).toMatchObject({ state: "ok", value: 2 });
    delete (s.activity as any).now.roles[OFFICE];
    delete (s.activity as any).now.missing;
    expect(readWorking(s, OFFICE, NOW)).toMatchObject({ state: "ok", value: 0 });
  });
  test("a late now is stale, never missing and never 0; no now is not reported", () => {
    const s = snaps();
    (s.activity as any).now.roles[OFFICE] = 2;
    expect(readWorking(s, OFFICE, new Date("2026-12-21T14:30:00Z"))).toMatchObject({ state: "stale", value: 2 });
    delete (s.activity as any).now;
    expect(readWorking(s, OFFICE, NOW).state).toBe("missing");
  });
  test.each([["a string", "2"], ["negative", -2], ["fractional", 2.5]])("a count that is %s is not reported", (_n, v) => {
    const s = snaps();
    (s.activity as any).now.roles[OFFICE] = v;
    expect(readWorking(s, OFFICE, NOW).state).toBe("missing");
  });
});

describe("busiest each hour", () => {
  test("24 hours ending at the feed's hour", () => {
    const r = readCrowd(snaps(), NOW);
    expect(r.state).toBe("ok");
    const samples = r["samples"] as (number | null)[];
    expect(samples).toHaveLength(24);
    expect(samples.some((v) => typeof v === "number")).toBe(true);
  });
  test("an hour the feed lacks is null, not 0; a listed 0 is 0", () => {
    const s = snaps();
    (s.activity as any).hours = [{ at: "2026-12-21T14:00:00Z", peak: 0 }, { at: "2026-12-21T12:00:00Z", peak: 3 }];
    const samples = readCrowd(s, NOW)["samples"] as (number | null)[];
    expect(samples[23]).toBe(0);
    expect(samples[22]).toBeNull();
    expect(samples[21]).toBe(3);
  });
  test("a repeated or bad hour is a gap; nothing readable is not reported", () => {
    const s = snaps();
    (s.activity as any).hours = [{ at: "2026-12-21T14:00:00Z", peak: 1 }, { at: "2026-12-21T14:00:00Z", peak: 2 }, { at: "2026-12-21T13:00:00Z", peak: -1 }, { at: "2026-12-21T12:30:00Z", peak: 4 }, { at: "2026-12-21T11:00:00Z", peak: 5 }];
    const samples = readCrowd(s, NOW)["samples"] as (number | null)[];
    expect(samples.slice(-4)).toEqual([5, null, null, null]);
    (s.activity as any).hours = [{ at: "2026-12-21T14:00:00Z", peak: "x" }];
    expect(readCrowd(s, NOW).state).toBe("missing");
    (s.activity as any).hours = [];
    expect(readCrowd(s, NOW).state).toBe("missing");
  });
  test("a late feed is stale; a feed from the future is not a reading", () => {
    expect(readCrowd(snaps(), new Date("2026-12-21T14:40:00Z")).state).toBe("stale");
    expect(readCrowd(snaps(), new Date("2026-12-21T13:00:00Z")).state).toBe("missing");
  });
});
