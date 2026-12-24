// Feed to reading (src/lib/agent-readings.ts), from the library's own good fixtures: what the parts are given, and what is left out.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { hourLabel, nowReadings } from "../../src/lib/agent-readings";
import { shapedLoose } from "../../src/scripts/council-render";

const ROOT = fileURLToPath(new URL("../../../../packages/ui/tests/live/fixtures/good/", import.meta.url));
const fx = (name: string): Record<string, any> => JSON.parse(readFileSync(`${ROOT}${name}.json`, "utf8"));
const loose = (v: unknown) => shapedLoose("activity", v);
const NOW = new Date("2026-12-21T14:10:00Z");

describe("nowReadings", () => {
  test("a good activity feed: the figure, the roles with a total, the hall", () => {
    const r = nowReadings(loose(fx("activity")), NOW);
    expect(r.big).toEqual({ state: "ok", n: 5, unit: "agents working now", notes: [] });
    expect(r.onwatch).toEqual({ state: "ok", items: [{ label: "the Castellan", n: 1 }, { label: "session", n: 1 }, { label: "building", n: 2 }, { label: "reading", n: 1 }], total: { label: "all together", n: 5 } });
    expect((r.hall as any).windows).toHaveLength(1);
    expect(r.at).toBe("2026-12-21T14:04:10Z");
  });
  test("one agent is singular", () => {
    const a = fx("activity");
    a.now.total = 1;
    expect(nowReadings(loose(a), NOW).big!["unit"]).toBe("agent working now");
  });
  test("a silent source never reads as zero: none reported working, no roles", () => {
    const a = fx("activity-missing-both");
    const r = nowReadings(loose(a), NOW);
    expect(r.onwatch).toBeUndefined();
    if (a.now?.total === 0) expect(r.big).toMatchObject({ words: "none reported working" });
  });
  test("no now: no figure, no roles; the hours are stale, because nothing covers them", () => {
    const a = fx("activity");
    delete a.now;
    const r = nowReadings(loose(a), NOW);
    expect(r.big).toBeUndefined();
    expect(r.onwatch).toBeUndefined();
    expect((r.hall as any).state).toBe("stale");
    expect(r.at).toBe(a.at);
  });
  test("an hour that began after the count is not reported, whatever it says; the lamp is the hour that holds the count", () => {
    const a = fx("activity");
    a.now.at = "2026-12-21T14:04:10Z";
    a.hours = [{ at: "2026-12-21T12:00:00Z", peak: 2 }, { at: "2026-12-21T13:00:00Z", peak: 4 }, { at: "2026-12-21T14:00:00Z", peak: 5 }, { at: "2026-12-21T15:00:00Z", peak: 9 }];
    const h = nowReadings(loose(a), NOW).hall as any;
    expect(h.windows.map((w: any) => w.v)).toEqual([2, 4, 5, null]);
    expect(h.lamp).toBe(false); // the last listed hour began after the count
    a.hours.pop();
    const h2 = nowReadings(loose(a), NOW).hall as any;
    expect(h2.lamp).toBe(true);
    expect(h2.windows.map((w: any) => w.label)).toEqual(["7h", "8h", "now"]);
  });
  test("a bad count or bad hours are left out", () => {
    const a = fx("activity");
    a.now.total = -3;
    a.hours = [{ at: "nope", peak: 2 }, { at: "2026-12-21T13:00:00Z", peak: 1.5 }, 7, null];
    const r = nowReadings(loose(a), NOW);
    expect(r.big).toBeUndefined();
    expect(r.hall).toBeUndefined();
  });
  test("nothing in, nothing out", () => {
    expect(nowReadings(undefined, NOW)).toEqual({});
  });
  test("the hour is New York's: 05:00Z is midnight in December and 04:00Z in July", () => {
    expect(hourLabel("2026-12-21T05:00:00Z")).toBe("0h");
    expect(hourLabel("2026-07-21T04:00:00Z")).toBe("0h");
    expect(hourLabel("2026-12-21T21:00:00Z")).toBe("16h");
  });
});

describe("todayReadings", () => {
  const council = () => fx("council");
  test("lanes for the offices with a turn today, the turns in order, each at its New York time of day", async () => {
    const { todayReadings } = await import("../../src/lib/agent-readings");
    const c = council();
    c.at = "2026-12-21T14:05:00Z";
    c.today = [
      { at: "2026-12-21T14:00:00Z", by: "the Workshop", summary: "b", check: "held" },
      { at: "2026-12-21T10:07:00Z", by: "the Castellan", summary: "a" },
      { at: "2026-12-21T09:00:00Z", by: "the Mayor", summary: "x" },
      { at: "2026-12-20T09:00:00Z", by: "the Library", summary: "yesterday" },
    ];
    const r = todayReadings(shapedLoose("council", c), NOW) as any;
    expect(r.lanes.lanes.map((l: any) => l.label)).toEqual(["the Castellan", "the Workshop"]);
    expect(r.lanes.lanes[0].turns[0].x).toBeCloseTo((5 * 60 + 5) / 1440, 4); // 10:07Z is 05:07 ET, drawn at 05:05
    expect(r.lanes.lanes[0].turns[0].card).toBe("the Castellan · 05:05 · a");
    expect(r.turns.rows.map((x: any) => x.shown)).toEqual(["05:05", "09:00"]);
    expect(r.checks).toEqual({ state: "ok", items: [{ label: "passed", n: 0 }, { label: "sent back, then passed", n: 0 }, { label: "held", n: 1 }] });
    expect(r.lanes.nowX).toBeCloseTo(0.3819, 3);
  });
  test("nothing today, or no feed: nothing", async () => {
    const { todayReadings } = await import("../../src/lib/agent-readings");
    const c = council();
    c.today = [];
    expect(todayReadings(shapedLoose("council", c), NOW)).toEqual({});
    expect(todayReadings(undefined, NOW)).toEqual({});
  });
});

describe("officesReading", () => {
  test("one count a day, ascending, the last of a date wins, bad and future days dropped", async () => {
    const { officesReading } = await import("../../src/lib/agent-readings");
    const c = fx("council");
    c.at = "2026-12-21T14:05:00Z";
    c.days = [
      { date: "2026-12-21", count: 3, offices: {} },
      { date: "2026-12-19", count: 7, offices: {} },
      { date: "2026-12-19", count: 9, offices: {} },
      { date: "2026-12-22", count: 5, offices: {} },
      { date: "2026-02-30", count: 5, offices: {} },
      { date: "2026-12-20", count: -1, offices: {} },
      { date: "2026-12-18", count: "4", offices: {} },
      { date: "2026-12-17", count: 4 },
      null,
    ];
    const r = officesReading(shapedLoose("council", c), NOW);
    expect(r.reading).toEqual({ state: "ok", at: "2026-12-21T14:05:00Z", days: [{ date: "2026-12-19", v: 9 }, { date: "2026-12-21", v: 3 }] });
    expect(r.at).toBe("2026-12-21T14:05:00Z");
  });
  test("no day with an action, or no feed: nothing", async () => {
    const { officesReading } = await import("../../src/lib/agent-readings");
    const c = fx("council");
    c.days = [{ date: "2026-12-21", count: 0, offices: {} }];
    expect(officesReading(shapedLoose("council", c), NOW)).toEqual({});
    expect(officesReading(undefined, NOW)).toEqual({});
  });
  test("an old feed is stale", async () => {
    const { officesReading } = await import("../../src/lib/agent-readings");
    expect(officesReading(shapedLoose("council", fx("council")), new Date("2026-12-21T20:00:00Z")).reading!["state"]).toBe("stale");
  });
});

describe("one bad item is left out, never the whole reading", () => {
  const AT = "2026-12-21T14:05:00Z";
  test("a blank turn summary drops that turn; a long one is clipped to 300 characters", async () => {
    const { todayReadings } = await import("../../src/lib/agent-readings");
    const c = fx("council");
    c.at = AT;
    c.today = [
      { at: "2026-12-21T10:00:00Z", by: "the Castellan", summary: "   " },
      { at: "2026-12-21T10:05:00Z", by: "the Castellan", summary: "" },
      { at: "2026-12-21T10:10:00Z", by: "the Castellan", summary: "w".repeat(900) },
      { at: "2026-12-21T10:15:00Z", by: "the Workshop", summary: "fine" },
    ];
    const r = todayReadings(shapedLoose("council", c), NOW) as any;
    expect(r.turns.rows).toHaveLength(2);
    expect(r.turns.rows[0].text).toHaveLength(300);
    expect(r.turns.rows[0].text.endsWith("…")).toBe(true);
    expect(r.lanes.lanes[0].turns[0].card.length).toBeLessThanOrEqual(400);
  });
  test("more than 400 days of almanac keep the newest 400", async () => {
    const { officesReading } = await import("../../src/lib/agent-readings");
    const c = fx("council");
    c.at = AT;
    c.days = Array.from({ length: 450 }, (_, i) => ({ date: new Date(Date.parse("2026-12-21T12:00:00Z") - i * 86_400_000).toISOString().slice(0, 10), count: i + 1, offices: {} }));
    const days = (officesReading(shapedLoose("council", c), NOW).reading as any).days;
    expect(days).toHaveLength(400);
    expect(days.at(-1).date).toBe("2026-12-21");
  });
  const feed = (over: Record<string, unknown>) => shapedLoose("incidents", { ...fx("incidents"), at: AT, ...over });
  test("incidents: a bad id drops that incident; 101 keep the newest 100; counts above 100000 or bad are left out one by one", async () => {
    const { incidentsReadings } = await import("../../src/lib/agent-readings");
    const base = Date.parse("2026-06-01T00:00:00Z");
    const mk = (id: string, i: number) => ({ id, by: "the Workshop", opened: new Date(base + i * 3_600_000).toISOString() });
    const items = [mk("", 0), mk("x".repeat(121), 1), ...Array.from({ length: 101 }, (_, i) => mk(`i${i}`, i + 2))];
    const r = incidentsReadings(feed({ items, open: 100_001, closed: 4 }), NOW) as any;
    expect(r.log.items).toHaveLength(100);
    expect(r.log.items.some((i: any) => i.id === "i0")).toBe(false);
    expect(r.log.items.some((i: any) => i.id === "i100")).toBe(true);
    expect(r.counts.items).toEqual([{ label: "closed in 90 days", n: 4 }]);
  });
  test("incidents: the axis names its real end, the latest of the snapshot and the incident times", async () => {
    const { incidentsReadings } = await import("../../src/lib/agent-readings");
    const r = incidentsReadings(feed({ items: [{ id: "later", by: "the Workshop", opened: "2026-12-21T14:01:00Z", closed: "2026-12-21T14:08:00Z" }] }), NOW) as any;
    expect(r.log.to).toBe("2026-12-21T14:08:00.000Z");
  });
  test("incidents: a time more than five minutes after the snapshot is unreadable and does not stretch the axis", async () => {
    const { incidentsReadings } = await import("../../src/lib/agent-readings");
    const r = incidentsReadings(feed({ items: [{ id: "future", by: "the Workshop", opened: "2099-01-01T00:00:00Z" }, { id: "now", by: "the Workshop", opened: "2026-12-20T09:00:00Z", closed: "2026-12-20T10:00:00Z" }] }), NOW) as any;
    expect(r.log.to).toBe("2026-12-21T14:05:00.000Z");
    const f = r.log.items.find((i: any) => i.id === "future");
    expect(f.bad).toBe("future");
    expect(r.log.items.find((i: any) => i.id === "now").x0).toBeGreaterThan(0.5);
  });
  test("incidents: a stale feed with counts and no items shows its counts, as one with items does", async () => {
    const { incidentsReadings } = await import("../../src/lib/agent-readings");
    const r = incidentsReadings(feed({ items: [], open: 0, closed: 3 }), new Date("2026-12-21T20:00:00Z")) as any;
    expect(r.counts.state).toBe("stale");
    expect(r.counts.items).toEqual([{ label: "open", n: 0 }, { label: "closed in 90 days", n: 3 }]);
  });
  test("incidents: an empty fresh feed is a log of none with its counts; stale or a nonzero count is not", async () => {
    const { incidentsReadings } = await import("../../src/lib/agent-readings");
    const none = incidentsReadings(feed({ items: [], open: 0, closed: 0 }), NOW) as any;
    expect(none.log.items).toEqual([]);
    expect(none.counts.items).toEqual([{ label: "open", n: 0 }, { label: "closed in 90 days", n: 0 }]);
    expect((incidentsReadings(feed({ items: [], open: 0, closed: 0 }), new Date("2026-12-21T20:00:00Z")) as any).log).toBeUndefined();
    const counted = incidentsReadings(feed({ items: [], open: 2, closed: 0 }), NOW) as any;
    expect(counted.log).toBeUndefined();
    expect(counted.counts.items[0].n).toBe(2);
    expect(incidentsReadings(feed({ items: "x", open: 0, closed: 0 }), NOW)).toEqual({ counts: { state: "ok", items: [{ label: "open", n: 0 }, { label: "closed in 90 days", n: 0 }] }, at: AT });
  });
});
