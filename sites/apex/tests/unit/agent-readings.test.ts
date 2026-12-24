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
