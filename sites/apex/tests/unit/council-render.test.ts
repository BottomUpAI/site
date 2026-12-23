// The council page's drawing (src/scripts/council-render.ts) on the page's
// real empty slots (CouncilSlots.astro rendered by the container), with a
// fixed clock. Times are New York times whatever the reader's zone.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { Window } from "happy-dom";
import { describe, expect, test } from "vitest";
import CouncilSlots from "../../src/components/CouncilSlots.astro";
import { along, dayFraction, dayWindow, drawCouncilPage, incidentSpan, MAX_SPAN_DAYS, packLanes, shapedLoose, todaysTurns } from "../../src/scripts/council-render";
import { isDate } from "../../src/scripts/render";
import { arrowTarget, enableRoving, settleRoving } from "../../src/scripts/roving";

const ROOT = fileURLToPath(new URL("../fixtures/live-council/", import.meta.url));
type Json = Record<string, any>;
const fx = (dir: string, feed: string): Json => JSON.parse(readFileSync(`${ROOT}${dir}/${feed}.json`, "utf8"));
const full = (): Record<string, Json> => ({ council: fx("full", "council"), activity: fx("full", "activity"), incidents: fx("full", "incidents") });

/** 09:10 in New York on Dec 21, five minutes after the snapshots. */
const NOW = new Date("2026-12-21T14:10:00Z");
const LATER = new Date("2026-12-21T16:35:00Z");

async function page(): Promise<Document> {
  const html = await (await AstroContainer.create()).renderToString(CouncilSlots, {});
  const window = new Window();
  window.document.body.innerHTML = `<main><div class="council"><div class="turn"><div class="said">${html}</div></div></div></main>`;
  return window.document as unknown as Document;
}
const $ = (doc: Document, sel: string) => [...doc.querySelectorAll(sel)] as HTMLElement[];
const cardOf = (doc: Document, el: Element) => doc.getElementById(el.getAttribute("aria-describedby")!)!.textContent;
const shown = (doc: Document) => $(doc, "section.panel").filter((p) => !p.hidden).map((p) => p.id);
const draw = async (snaps: Record<string, unknown>, now = NOW) => {
  const doc = await page();
  drawCouncilPage(doc, snaps, now);
  return doc;
};

describe("scale math", () => {
  const ny = (iso: string) => Math.round(dayFraction(new Date(iso)) * 86400);
  test("a time's place in its New York day is by the wall clock", () => {
    expect(ny("2026-12-21T05:00:00Z")).toBe(0);
    expect(ny("2026-12-21T17:00:00Z")).toBe(12 * 3600);
    expect(dayFraction(new Date("2026-12-22T04:59:59Z"))).toBeLessThan(1);
    expect(ny("2026-12-22T04:59:59Z")).toBe(86399);
  });

  test("the spring change (Mar 8, 2026): 01:59 EST is followed by 03:00 EDT, and 02:30 never happens", () => {
    expect(ny("2026-03-08T06:59:00Z")).toBe(1 * 3600 + 59 * 60);
    expect(ny("2026-03-08T07:00:00Z")).toBe(3 * 3600);
    expect(ny("2026-03-09T03:59:59Z")).toBe(86399);
  });

  test("the autumn change (Nov 1, 2026): 01:30 happens twice and lands in one place", () => {
    expect(ny("2026-11-01T05:30:00Z")).toBe(ny("2026-11-01T06:30:00Z"));
    expect(ny("2026-11-01T05:30:00Z")).toBe(1.5 * 3600);
    expect(ny("2026-11-02T04:59:59Z")).toBe(86399);
  });

  test("lanes: marks closer than the gap take the next sub-lane; far ones reuse the first", () => {
    expect(packLanes([0.1, 0.11, 0.12, 0.5], 0.05)).toEqual([0, 1, 2, 0]);
    expect(packLanes([0.5, 0.1, 0.11], 0.05)).toEqual([0, 0, 1]);
    expect(packLanes([0.1, 0.16], 0.05)).toEqual([0, 0]);
    expect(packLanes([], 0.05)).toEqual([]);
  });

  test("along a span, clamped", () => {
    expect([along(5, 0, 10), along(-1, 0, 10), along(11, 0, 10), along(3, 3, 3)]).toEqual([0.5, 0, 1, 0]);
  });

  test("the days a grid covers: up to 31, oldest first, the unlisted between them included", () => {
    expect(dayWindow(["2026-12-21", "2026-12-19"])).toEqual(["2026-12-19", "2026-12-20", "2026-12-21"]);
    expect(dayWindow([])).toEqual([]);
    const many = dayWindow(["2026-01-01", "2026-12-21"]);
    expect(many).toHaveLength(31);
    expect(many[30]).toBe("2026-12-21");
    expect(many[0]).toBe("2026-11-21");
  });

  test("an incident axis covers the incidents and at least 30 days, ending at the snapshot's time", () => {
    const D = 86_400_000;
    const at = Date.parse("2026-12-21T14:05:00Z");
    expect(incidentSpan([at - 2 * D], [], at)).toEqual([at - 30 * D, at]);
    expect(incidentSpan([at - 50 * D], [at - 49 * D], at)).toEqual([at - 50 * D, at]);
  });
});

describe("today's turns", () => {
  const council = (...ats: string[]) => ({ version: 1, feed: "council", at: "2026-12-21T14:05:00Z", today: ats.map((at) => ({ at, by: "the Workshop", summary: "x" })), days: [] });
  test("New York's day decides, not the reader's: 22:00 in New York is already Dec 22 in Tokyo", () => {
    const s = shapedLoose("council", council("2026-12-22T03:00:00Z", "2026-12-21T04:59:59Z", "2026-12-21T05:00:00Z", "2026-12-22T05:00:00Z"))!;
    expect(todaysTurns(s, NOW).map((t) => t.at)).toEqual(["2026-12-21T05:00:00Z", "2026-12-22T03:00:00Z"]);
  });
  test("turns come earliest first, and bad ones are skipped", () => {
    const s = shapedLoose("council", council("2026-12-21T13:00:00Z", "2026-12-21T12:00:00Z"))!;
    (s.today as unknown[]).push({ at: "nope", by: "the Workshop", summary: "x" }, { at: "2026-12-21T12:30:00Z", by: "the Mayor", summary: "x" }, { at: "2026-12-21T12:30:00Z", by: "the Garden" }, 7, null);
    expect(todaysTurns(s, NOW).map((t) => t.at)).toEqual(["2026-12-21T12:00:00Z", "2026-12-21T13:00:00Z"]);
  });
});

describe("the page, normal", () => {
  test("every panel shows and fills", async () => {
    const doc = await draw(full());
    expect(shown(doc)).toEqual(["c-now", "c-today", "c-offices", "c-queue", "c-incidents"]);
    // now: the total, then a chip per role; the 24 hours.
    expect($(doc, "#c-chips .chip").map((c) => c.getAttribute("aria-label"))).toEqual([
      "6 agents working",
      "the Castellan: 1 working",
      "the Workshop: 1 working",
      "session: 1 working",
      "building: 2 working",
      "reading: 1 working",
    ]);
    expect($(doc, "#c-hours .cell")).toHaveLength(24);
    // today: a lane per office with a turn, a mark per turn, the same turns as a list.
    expect($(doc, "#c-lanes .lane")).toHaveLength(6);
    expect($(doc, "#c-lanes .turn-mark")).toHaveLength(12);
    expect($(doc, "#c-list ol > li")).toHaveLength(12);
    expect(doc.getElementById("c-checks")!.hidden).toBe(true);
    // offices: only offices with a count, 31 days each.
    expect($(doc, "#c-matrix .mrow").map((r) => r.querySelector(".lane-label")!.textContent)).toEqual([
      "the Castellan", "the Workshop", "the Citadel", "the Goldentooth Works", "the Garden", "the Library", "the Night's Watch",
    ]);
    expect($(doc, "#c-matrix .mrow:first-of-type .cell, #c-matrix .mrow .cell")).toHaveLength(7 * 31);
    // queue: eight offices and the total; the flow has 31 days.
    expect($(doc, "#c-bars .qrow")).toHaveLength(9);
    expect($(doc, "#c-flow .flow-day")).toHaveLength(31);
    // incidents: a strip each, the counts.
    expect($(doc, "#c-strips .inc")).toHaveLength(4);
    expect($(doc, "#c-strips .chips .chip").map((c) => c.textContent)).toEqual(["1open", "3closed"]);
    expect($(doc, "#c-fresh .cell")).toHaveLength(1);
  });

  test("lanes: each mark's card has office, time, summary; the list is in time order", async () => {
    const doc = await draw(full());
    // Lanes run in office order, so the Night's Watch, earliest in the day, is the last lane.
    const first = $(doc, "#c-lanes .turn-mark").find((m) => cardOf(doc, m).startsWith("the Night's Watch · 05:20"))!;
    expect(cardOf(doc, first)).toBe("the Night's Watch · 05:20 · Mirrored every repo to the forge; all fresh.");
    expect(first.getAttribute("role")).toBe("img");
    const times = $(doc, "#c-list time").map((t) => t.textContent);
    expect(times).toEqual([...times].sort());
    expect($(doc, "#c-list li")[0]!.textContent).toBe("05:20the Night's WatchMirrored every repo to the forge; all fresh.");
    // x is 05:20 of the day.
    expect(Number(first.style.getPropertyValue("--x"))).toBeCloseTo((5 * 60 + 20) / 1440, 4);
  });

  test("offices: one shared shading scale (hard-coded levels), the row total and day on the card", async () => {
    const council = fx("full", "council");
    // Peak 8, so a count n is level ceil(4n/8): 8 -> 4, 4 -> 2, 3 -> 2, 2 -> 1, 1 -> 1, 0 -> 0.
    council.days = [
      { date: "2026-12-19", count: 9, offices: { "the Castellan": 8, "the Workshop": 1 } },
      { date: "2026-12-20", count: 6, offices: { "the Castellan": 4, "the Workshop": 2 } },
      { date: "2026-12-21", count: 3, offices: { "the Castellan": 0, "the Workshop": 3 } },
    ];
    const doc = await draw({ ...full(), council });
    const levels = (office: string) => $(doc, "#c-matrix .mrow").find((r) => r.querySelector(".lane-label")!.textContent === office)!.querySelectorAll(".cell");
    expect([...levels("the Castellan")].map((c) => c.getAttribute("data-level"))).toEqual(["4", "2", "0"]);
    expect([...levels("the Workshop")].map((c) => c.getAttribute("data-level"))).toEqual(["1", "1", "2"]);
    expect(cardOf(doc, levels("the Castellan")[1]!)).toBe("the Castellan · Dec 20 · 4 actions · 12 in 3 days · office runner");
    expect(cardOf(doc, levels("the Workshop")[0]!)).toBe("the Workshop · Dec 19 · 1 action · 6 in 3 days · office runner");
  });

  test("queue: bars share one scale; the total has its own; flow heights share one", async () => {
    const doc = await draw(full());
    const widths = $(doc, "#c-bars .qrow.office").map((r) => [...r.querySelectorAll<HTMLElement>(".seg")].reduce((n, s) => n + parseFloat(s.style.getPropertyValue("--w")), 0));
    expect(Math.max(...widths)).toBeCloseTo(100, 0);
    const total = $(doc, "#c-bars .qrow.total .seg").reduce((n, s) => n + parseFloat(s.style.getPropertyValue("--w")), 0);
    expect(total).toBeCloseTo(100, 0);
    expect($(doc, "#c-bars .qrow.total .num")[0]!.textContent).toBe("268");
    const q = fx("full", "activity").queue.days as Json[];
    const top = Math.max(...q.flatMap((d) => [d.filed, d.finished]));
    const day = $(doc, "#c-flow .flow-day")[1]!;
    expect(parseFloat(day.querySelector<HTMLElement>(".up")!.style.getPropertyValue("--h"))).toBeCloseTo((q[1]!.filed / top) * 100, 1);
    expect(cardOf(doc, day)).toBe(`Nov 22: filed ${q[1]!.filed}, finished ${q[1]!.finished} · agent counter · 09:05`);
    // a day of zeros draws no bars but is still a mark
    expect(q[3]).toMatchObject({ filed: 0, finished: 0 });
    expect($(doc, "#c-flow .flow-day")[3]!.querySelectorAll("[data-zero]")).toHaveLength(2);
  });

  test("incidents: open ones run to the end and differ by state, links only to allowed hosts", async () => {
    const doc = await draw(full());
    const incs = $(doc, "#c-strips .inc");
    expect(incs.map((i) => i.getAttribute("data-state"))).toEqual(["closed", "closed", "closed", "open"]);
    expect(incs.map((i) => i.tagName)).toEqual(["A", "SPAN", "A", "SPAN"]);
    expect(incs[0]!.getAttribute("href")).toBe("https://shipped.bitterbridge.net/postmortems/mirror-lag");
    const open = incs[3]!;
    expect(Number(open.style.getPropertyValue("--x")) + Number(open.style.getPropertyValue("--w"))).toBeCloseTo(1, 6);
    expect(cardOf(doc, open)).toBe("incident 2026-12-19-flux-stuck: open · the Goldentooth Works · opened Dec 19 17:10");
  });
});

describe("checks", () => {
  test("no check anywhere: the tally hides and no mark has a shape", async () => {
    const doc = await draw(full());
    expect(doc.getElementById("c-checks")!.hidden).toBe(true);
    expect($(doc, "[data-check]")).toHaveLength(0);
  });

  test("with checks: a tally of each value, shapes on marks, names carry the value", async () => {
    const doc = await draw({ ...full(), council: fx("checks", "council") });
    const chips = $(doc, "#c-checks .chip");
    expect(chips.map((c) => c.getAttribute("aria-label")!.replace(/: \d+$/, ""))).toEqual(["passed", "sent back, then passed", "held"]);
    const by = (v: string) => $(doc, "#c-lanes .turn-mark").filter((m) => m.getAttribute("data-check") === v).length;
    expect(chips.map((c) => Number(c.querySelector(".n")!.textContent))).toEqual(["passed", "sent back, then passed", "held"].map(by));
    expect(chips.map((c) => c.querySelector(".sh")!.getAttribute("data-check"))).toEqual(["passed", "sent back, then passed", "held"]);
    expect($(doc, "#c-lanes .turn-mark[data-check]").every((m) => m.getAttribute("aria-label")!.endsWith(m.getAttribute("data-check")!))).toBe(true);
    const listed = $(doc, "#c-list .check-mark");
    expect(listed.length).toBeGreaterThan(0);
    expect(listed.every((m) => m.getAttribute("role") === "img" && m.hasAttribute("aria-label") && m.hasAttribute("tabindex"))).toBe(true);
    // One tab stop for the whole list; the arrows step between its marks.
    expect(listed.filter((m) => m.getAttribute("tabindex") === "0")).toHaveLength(1);
    expect(arrowTarget(listed[0]!, "ArrowRight")).toBe(listed[1]);
  });

  test("a check that is not one of the three draws nothing", async () => {
    const council = fx("full", "council");
    council.today[0].check = "approved";
    const doc = await draw({ ...full(), council });
    expect($(doc, "[data-check]")).toHaveLength(0);
    expect(doc.getElementById("c-checks")!.hidden).toBe(true);
  });
});

describe("missing", () => {
  test("no feed at all: every panel, slot and the freshness mark hides, and nothing is drawn", async () => {
    const doc = await draw({});
    expect(shown(doc)).toEqual([]);
    expect($(doc, "[data-slot]").every((s) => s.hidden && s.children.length === 0)).toBe(true);
    expect($(doc, ".m, .card")).toHaveLength(0);
    expect($(doc, "h2").every((h) => !h.hasAttribute("tabindex"))).toBe(true);
  });

  test("one feed missing: its panels hide and the rest stay", async () => {
    const { council, ...rest } = full();
    expect(shown(await draw(rest))).toEqual(["c-now", "c-queue", "c-incidents"]);
    const { activity, ...rest2 } = full();
    expect(shown(await draw(rest2))).toEqual(["c-today", "c-offices", "c-incidents"]);
    const { incidents, ...rest3 } = full();
    expect(shown(await draw(rest3))).toEqual(["c-now", "c-today", "c-offices", "c-queue"]);
  });

  test("an activity feed from before queue.days: the flow hides, the bars stay", async () => {
    const doc = await draw({ ...full(), activity: fx("old-activity", "activity") });
    expect(doc.getElementById("c-flow")!.hidden).toBe(true);
    expect($(doc, "#c-flow *")).toHaveLength(0);
    expect($(doc, "#c-bars .qrow")).toHaveLength(9);
    expect(doc.getElementById("c-queue")!.hidden).toBe(false);
  });

  test("no queue at all: the queue panel hides; now still shows", async () => {
    const activity = fx("full", "activity");
    delete activity.queue;
    expect(shown(await draw({ ...full(), activity }))).toEqual(["c-now", "c-today", "c-offices", "c-incidents"]);
  });

  describe("a source that did not report (now.missing)", () => {
    const chips = async (mutate: (now: Json) => void, at?: Date) => {
      const activity = fx("full", "activity");
      mutate(activity.now);
      const doc = await draw({ ...full(), activity }, at);
      return { doc, chips: $(doc, "#c-chips .chip") };
    };

    test("agents counted: the count and roles as usual, the total saying the laptop is not reporting", async () => {
      const { doc, chips: c } = await chips((n) => (n.missing = ["the laptop"]));
      expect(c.map((x) => x.getAttribute("aria-label"))).toEqual([
        "6 agents working, laptop not reporting",
        "the Castellan: 1 working, laptop not reporting",
        "the Workshop: 1 working, laptop not reporting",
        "session: 1 working, laptop not reporting",
        "building: 2 working, laptop not reporting",
        "reading: 1 working, laptop not reporting",
      ]);
      expect(cardOf(doc, c[0]!)).toBe("6 agents working · laptop not reporting · agent counter · 09:04");
      // Visible without hover: the total's own body says it; the role chips say it in their name.
      expect(c[0]!.textContent).toBe("6agentslaptop not reporting");
      expect(c[1]!.textContent).toBe("the Castellan1");
    });

    test.each([[[]], [null], ["the laptop"], [["the cloud"]], [["The Laptop"]], [[7]], [{ 0: "the laptop" }]])("a missing that is not understood (%j) counts as not all reporting", async (missing) => {
      const { doc, chips: c } = await chips((n) => (n.missing = missing));
      expect(c[0]!.getAttribute("aria-label")).toBe("6 agents working, not all reporting");
      expect(c[0]!.textContent).toBe("6agentsnot all reporting");
      expect(c[1]!.getAttribute("aria-label")).toBe("the Castellan: 1 working, not all reporting");
      expect(cardOf(doc, c[0]!)).toBe("6 agents working · not all reporting · agent counter · 09:04");
    });

    test.each([[[]], [null], ["the laptop"], [["the cloud"]], [{}]])("none counted and a missing not understood (%j): none reported working, nothing else", async (missing) => {
      const { chips: c } = await chips((n) => {
        n.total = 0;
        n.roles = {};
        n.missing = missing;
      });
      expect(c.map((x) => x.getAttribute("aria-label"))).toEqual(["none reported working"]);
      expect(c[0]!.textContent).toBe("none reported working");
    });

    test("none counted: none reported working, never 0 agents", async () => {
      const { doc, chips: c } = await chips((n) => {
        n.total = 0;
        n.roles = {};
        n.missing = ["the laptop"];
      });
      expect(c.map((x) => x.getAttribute("aria-label"))).toEqual(["none reported working, laptop not reporting"]);
      expect(cardOf(doc, c[0]!)).toBe("none reported working · laptop not reporting · agent counter · 09:04");
      expect(c[0]!.textContent).toBe("none reported workinglaptop not reporting");
    });

    test("both missing: both named, laptop first", async () => {
      const { chips: c } = await chips((n) => {
        n.total = 0;
        n.roles = {};
        n.missing = ["the server", "the laptop"];
      });
      expect(c.map((x) => x.getAttribute("aria-label"))).toEqual(["none reported working, laptop not reporting, server not reporting"]);
    });

    test("stale: faded as ever, the note kept; the hours after now.at are not reported yet", async () => {
      const { doc, chips: c } = await chips((n) => {
        n.at = "2026-12-21T13:00:00Z";
        n.missing = ["the server"];
      });
      expect(c.every((x) => x.hasAttribute("data-stale"))).toBe(true);
      expect(c[0]!.getAttribute("aria-label")).toBe("6 agents working, server not reporting");
      expect($(doc, "#c-hours .cell").some((x) => x.hasAttribute("data-unreported"))).toBe(true);
    });

    test("no now: no chips at all, never a zero", async () => {
      const activity = fx("full", "activity");
      delete activity.now;
      const doc = await draw({ ...full(), activity });
      expect($(doc, "#c-chips .chip")).toHaveLength(0);
      expect(doc.getElementById("c-chips")!.hidden).toBe(true);
    });
  });

  test("no now: no chips, and the hours still show, as not covered by a report", async () => {
    const activity = fx("full", "activity");
    delete activity.now;
    const doc = await draw({ ...full(), activity });
    expect(doc.getElementById("c-chips")!.hidden).toBe(true);
    expect($(doc, "#c-hours .cell")).toHaveLength(24);
    expect($(doc, "#c-hours .cell").every((c) => c.hasAttribute("data-stale"))).toBe(true);
  });

  test("never zero as data: no incidents, no turns, all-zero days, no hours all hide", async () => {
    const incidents = fx("full", "incidents");
    incidents.items = [];
    const council = fx("full", "council");
    council.today = [];
    for (const d of council.days) {
      d.count = 0;
      d.offices = {};
    }
    const activity = fx("full", "activity");
    activity.hours = [];
    delete activity.now;
    delete activity.queue;
    const doc = await draw({ council, activity, incidents });
    expect(shown(doc)).toEqual([]);
  });

  test("a council feed from another day has no turns today", async () => {
    const doc = await draw(full(), new Date("2026-12-23T14:10:00Z"));
    expect(doc.getElementById("c-lanes")!.hidden).toBe(true);
    expect(doc.getElementById("c-list")!.hidden).toBe(true);
  });
});

describe("malformed", () => {
  test("wrong shapes never throw and draw nothing they can't", async () => {
    const junk: unknown[] = [null, 7, "x", [], {}, { version: 2 }, { version: 1, feed: "council" }, { version: 1, feed: "council", at: "nope" }];
    for (const j of junk) {
      const doc = await draw({ council: j, activity: j, incidents: j });
      expect(shown(doc), JSON.stringify(j)).toEqual([]);
    }
  });

  test("fields of the wrong type are skipped one by one", async () => {
    const council = fx("full", "council");
    council.today = [null, 3, { at: 5, by: "the Workshop", summary: "x" }, ...council.today.slice(0, 2)];
    council.days = [{ date: "2026-12-21", count: "9", offices: {} }, { date: "2026-12-20", count: 2, offices: { "the Garden": 2, "the Mayor": 9, "the Workshop": "3" } }, 5];
    const activity = fx("full", "activity");
    activity.hours = "no";
    activity.now.roles = { session: "2", building: 3 };
    activity.queue.offices = { "the Garden": { open: "1", held: 1, finished: 1 }, "the Workshop": { open: 1, held: 1, finished: 1 } };
    activity.queue.days = [{ date: "bad", filed: 1, finished: 1 }, { date: "2026-12-21", filed: "1", finished: 1 }, { date: "2026-12-21", filed: 2, finished: 3 }];
    const incidents = fx("full", "incidents");
    incidents.items = [{ id: 4 }, { id: "ok", opened: "2026-12-19T22:10:00Z", by: "the Garden", closed: "garbage", postmortem: 5 }];
    const doc = await draw({ council, activity, incidents });
    expect($(doc, "#c-lanes .turn-mark")).toHaveLength(2);
    expect($(doc, "#c-matrix .mrow")).toHaveLength(1);
    expect($(doc, "#c-chips .chip").map((c) => c.getAttribute("aria-label"))).toEqual(["6 agents working", "building: 3 working"]);
    expect(doc.getElementById("c-hours")!.hidden).toBe(true);
    expect($(doc, "#c-bars .qrow.office")).toHaveLength(1);
    expect($(doc, "#c-flow .flow-day")).toHaveLength(1);
    expect($(doc, "#c-strips .inc")).toHaveLength(1);
    expect($(doc, "#c-strips .inc")[0]!.getAttribute("data-state")).toBe("unreadable");
  });
});

describe("hostile text", () => {
  test("markup in a summary, an id or a link stays text or is dropped", async () => {
    const council = fx("full", "council");
    const evil = `<img src=x onerror="window.pwned=1"><script>window.pwned=2</script>`;
    council.today[0].summary = evil;
    const incidents = fx("full", "incidents");
    incidents.items[0].postmortem = "javascript:alert(1)";
    incidents.items[1].postmortem = "https://evil.example/x";
    incidents.items[2].postmortem = "https://bottomuplabs.ai.evil.example/x";
    incidents.items[3].id = `"><b>x</b>`;
    const doc = await draw({ ...full(), council, incidents });
    const main = doc.querySelector("main")!;
    expect(main.querySelector("img, script, b")).toBeNull();
    expect($(doc, "#c-list li")[0]!.querySelector(".s")!.textContent).toBe(evil);
    expect($(doc, "#c-lanes .turn-mark").some((m) => cardOf(doc, m).includes(evil))).toBe(true);
    expect($(doc, "#c-strips .inc").map((i) => i.tagName)).toEqual(["SPAN", "SPAN", "SPAN", "SPAN"]);
    expect($(doc, "#c-strips a")).toHaveLength(0);
    expect((doc.defaultView as unknown as Record<string, unknown>)["pwned"]).toBeUndefined();
  });
});

describe("stale and the Mac asleep", () => {
  test("old feeds fade their marks, never their text, and show their date on the card", async () => {
    const doc = await draw(full(), LATER);
    const marks = $(doc, ".m").filter((m) => !m.classList.contains("fresh"));
    expect(marks.every((m) => m.hasAttribute("data-stale"))).toBe(true);
    expect($(doc, "#c-fresh .cell")[0]!.hasAttribute("data-stale")).toBe(true);
    expect($(doc, "h2").every((h) => h.hasAttribute("data-stale"))).toBe(true);
    expect(cardOf(doc, $(doc, "#c-chips .chip")[0]!)).toBe("6 agents working · agent counter · Dec 21 09:04");
    expect($(doc, "#c-list li").every((l) => l.hasAttribute("data-stale"))).toBe(true);
    // The text is the same as when fresh.
    expect($(doc, "#c-list li").map((l) => l.textContent)).toEqual($(await draw(full()), "#c-list li").map((l) => l.textContent));
  });

  test("fresh feeds are not marked stale", async () => {
    const doc = await draw(full());
    expect($(doc, "[data-stale]")).toHaveLength(0);
  });

  test("the page's freshness mark follows the oldest feed", async () => {
    const snaps = full();
    snaps.incidents!.at = "2026-12-21T12:00:00Z";
    const doc = await draw(snaps);
    const fresh = $(doc, "#c-fresh .cell")[0]!;
    expect(fresh.hasAttribute("data-stale")).toBe(true);
    expect(cardOf(doc, fresh)).toBe("oldest feed: Dec 21 07:00");
    expect($(doc, "#c-lanes .turn-mark").some((m) => m.hasAttribute("data-stale"))).toBe(false);
    expect($(doc, "#c-incidents h2")[0]!.hasAttribute("data-stale")).toBe(true);
  });

  test("Mac asleep: now is stale, its hours stop at it, hours after are not reported, days are present", async () => {
    const doc = await draw({ ...full(), activity: fx("partial", "activity") });
    expect($(doc, "#c-chips .chip").every((c) => c.hasAttribute("data-stale"))).toBe(true);
    expect($(doc, "#c-chips .chip")[0]!.hasAttribute("data-stale")).toBe(true);
    const hours = $(doc, "#c-hours .cell");
    expect(hours).toHaveLength(19);
    expect(hours.every((h) => h.hasAttribute("data-stale"))).toBe(true);
    // The queue has its own time and is not stale.
    expect($(doc, "#c-bars .bar").some((b) => b.hasAttribute("data-stale"))).toBe(false);
    expect($(doc, "#c-flow .flow-day")).toHaveLength(31);
  });

  test("an hour that began after now.at is unreported whatever its number", async () => {
    const activity = fx("full", "activity");
    activity.now.at = "2026-12-21T12:30:00Z";
    const doc = await draw({ ...full(), activity });
    const unreported = $(doc, "#c-hours .cell[data-unreported]");
    expect(unreported.length).toBeGreaterThan(0);
    for (const u of unreported) {
      expect(u.getAttribute("data-level")).toBe("0");
      expect(cardOf(doc, u)).toMatch(/^not reported yet · council agents · /);
    }
  });
});

describe("keyboard", () => {
  test("one tab stop per row of marks", async () => {
    const doc = await draw(full());
    for (const row of $(doc, "[data-row]")) {
      const stops = [...row.querySelectorAll(".m")].filter((m) => m.getAttribute("tabindex") === "0");
      expect(stops, row.className).toHaveLength(1);
    }
    // 1 per row, 5 headings, the freshness mark and the rail are all there is.
    const stops = $(doc, "[tabindex='0']");
    expect(stops.length).toBeLessThanOrEqual(1 + 5 + 3 + 6 + 7 + 9 + 1 + 1 + 4);
    expect($(doc, ".m:not([tabindex])")).toHaveLength(0);
  });

  test("arrows move along a row, Up and Down to the nearest in the next row, and Home and End", async () => {
    const doc = await draw(full());
    const marks = (row: Element) => [...row.querySelectorAll<HTMLElement>(".m")];
    const lane = $(doc, "#c-lanes .lane")[0]!;
    const [a, b] = marks(lane);
    expect(arrowTarget(a!, "ArrowRight")).toBe(b);
    expect(arrowTarget(b!, "ArrowLeft")).toBe(a);
    expect(arrowTarget(a!, "ArrowLeft")).toBeUndefined();
    expect(arrowTarget(a!, "End")).toBe(marks(lane).at(-1));
    expect(arrowTarget(marks(lane).at(-1)!, "Home")).toBe(a);
    const down = arrowTarget(a!, "ArrowDown")!;
    expect(down.closest("[data-row]")).toBe($(doc, "#c-lanes .lane")[1]);
    expect(arrowTarget(down, "ArrowUp")!.closest("[data-row]")).toBe(lane);
    expect(arrowTarget(marks($(doc, "#c-lanes .lane").at(-1)!)[0]!, "ArrowDown")).toBeUndefined();
    // The incidents are one flat row: all four arrows step along it.
    const incs = $(doc, "#c-strips .inc");
    expect(arrowTarget(incs[0]!, "ArrowDown")).toBe(incs[1]);
    expect(arrowTarget(incs[1]!, "ArrowUp")).toBe(incs[0]);
  });

  test("the keys move focus and the tab stop with it", async () => {
    const doc = await draw(full());
    enableRoving(doc);
    const [a, b] = [...$(doc, "#c-hours .cell")];
    a!.focus();
    a!.dispatchEvent(new (doc.defaultView as any).KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
    expect(doc.activeElement).toBe(b);
    expect(b!.getAttribute("tabindex")).toBe("0");
    expect(a!.getAttribute("tabindex")).toBe("-1");
  });
});

describe("accessible names and no stray text", () => {
  test("each panel is a labelled region with a real name, and its word is the quiet heading", async () => {
    const doc = await page();
    const regions = $(doc, "section.panel");
    expect(regions.map((r) => doc.getElementById(r.getAttribute("aria-labelledby")!)!.querySelector(".vh")!.textContent)).toEqual([
      "Agents working now",
      "Council turns today, New York time",
      "Council actions by office and day",
      "The queue, by office and by day",
      "Incidents",
    ]);
    expect(regions.map((r) => r.querySelector("h2 [aria-hidden]")!.textContent)).toEqual(["now", "today ET", "offices", "queue", "incidents"]);
    expect(regions.every((r) => r.hasAttribute("hidden"))).toBe(true);
    expect($(doc, "[data-slot]").every((s) => s.hidden && s.children.length === 0)).toBe(true);
  });

  test("every mark has a name and a card; every card has a unique id; text outside cards is a label, a number, a date or a turn's own words", async () => {
    const doc = await draw({ ...full(), council: fx("checks", "council") });
    const marks = $(doc, ".m");
    expect(marks.length).toBeGreaterThan(300);
    for (const m of marks) {
      expect(m.getAttribute("aria-label"), m.className).toBeTruthy();
      if (m.getAttribute("aria-describedby")) expect(doc.getElementById(m.getAttribute("aria-describedby")!)!.getAttribute("role")).toBe("tooltip");
    }
    const ids = $(doc, "[id]").map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    const labels = new Set<string>(["now", "today", "offices", "queue", "incidents", "total", "open", "held", "finished", "filed", "agents", "agent", "closed", "passed", "sent back, then passed", "held", "ET"]);
    const walker = doc.createTreeWalker(doc.querySelector("main")!, 4);
    const stray: string[] = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = n.textContent!.trim();
      const p = n.parentElement!;
      if (t === "" || p.closest(".card, .vh, template, .turns .s")) continue;
      const ok = /^(\d+|\d\d:\d\d|[A-Z][a-z]{2} \d+|\d+h)$/.test(t) || labels.has(t) || ["the Small Council", "the Castellan", "the Workshop", "the Citadel", "the Goldentooth Works", "the Garden", "the Library", "the Treasury", "the Night's Watch", "session", "building", "reading", "loop", "the on-call engineer"].includes(t);
      if (!ok) stray.push(t);
    }
    expect(stray).toEqual([]);
  });
});

describe("the flow, by date", () => {
  const withDays = (days: unknown[]) => {
    const activity = fx("full", "activity");
    activity.queue.days = days;
    return { ...full(), activity };
  };
  const day = (date: string, filed: number, finished: number) => ({ date, filed, finished });

  test("a day the feed lacks is a hatched, named column, not a closed gap", async () => {
    const doc = await draw(withDays([day("2026-12-18", 5, 4), day("2026-12-21", 2, 1)]));
    const cols = $(doc, "#c-flow .flow-day");
    expect(cols).toHaveLength(4);
    expect(cols.map((c) => c.hasAttribute("data-gap"))).toEqual([false, true, true, false]);
    expect(cardOf(doc, cols[1]!)).toBe("Dec 19: not reported · agent counter · 09:05");
    expect(cols[1]!.getAttribute("aria-label")).toBe("Dec 19: not reported");
    expect(cols[1]!.querySelectorAll(".up, .down")).toHaveLength(0);
    // x follows the date, not the position in the list.
    expect(cols.map((c) => Number(c.getAttribute("data-x")))).toEqual([0, 0.333, 0.667, 1]);
  });

  test("out-of-order and repeated days are sorted by date, the last of a date wins, labels come from the sorted dates", async () => {
    const doc = await draw(withDays([day("2026-12-21", 2, 1), day("2026-12-19", 7, 6), day("2026-12-20", 3, 3), day("2026-12-19", 9, 8)]));
    const cols = $(doc, "#c-flow .flow-day");
    expect(cols.map((c) => c.getAttribute("aria-label"))).toEqual(["Dec 19: filed 9, finished 8", "Dec 20: filed 3, finished 3", "Dec 21: filed 2, finished 1"]);
    expect(doc.querySelector("#c-flow .dates .first")!.textContent).toBe("Dec 19");
    expect(doc.querySelector("#c-flow .dates .last")!.textContent).toBe("Dec 21");
  });

  test("only the last 31 days ending at the newest are drawn", async () => {
    const doc = await draw(withDays([day("2026-01-01", 1, 1), day("2026-12-21", 1, 1)]));
    expect($(doc, "#c-flow .flow-day")).toHaveLength(31);
    expect(doc.querySelector("#c-flow .dates .first")!.textContent).toBe("Nov 21");
  });
});

describe("incidents, by the feed's own numbers and times", () => {
  const inc = (id: string, opened: string, closed?: string) => ({ id, opened, ...(closed ? { closed } : {}), by: "the Workshop" });
  const withIncidents = (over: Json) => ({ ...full(), incidents: { ...fx("full", "incidents"), ...over } });

  test("the chips carry the feed's open and closed numbers, not counts of the items listed", async () => {
    const items = Array.from({ length: 20 }, (_, i) => inc(`a-${i}`, "2026-12-01T10:00:00Z", "2026-12-01T11:00:00Z"));
    const doc = await draw(withIncidents({ open: 2, closed: 35, items }));
    const chips = $(doc, "#c-strips .chip");
    expect(chips.map((c) => c.textContent)).toEqual(["2open", "35closed"]);
    expect(chips.map((c) => c.getAttribute("aria-label"))).toEqual(["2 open", "35 closed"]);
    expect(cardOf(doc, chips[1]!)).toBe("closed in 90 days: 35 · incident log · 09:05");
  });

  test("the chips are marks in one row, and stale ones fade like the others, with the time on the card", async () => {
    const doc = await draw(full(), LATER);
    const chips = $(doc, "#c-strips .chip");
    expect(chips).toHaveLength(2);
    expect(chips.every((c) => c.hasAttribute("data-stale") && c.getAttribute("role") === "img")).toBe(true);
    expect(chips.every((c) => c.closest("[data-row]") !== null)).toBe(true);
    expect(cardOf(doc, chips[0]!)).toBe("open: 1 · incident log · Dec 21 09:05");
    expect($(await draw(full()), "#c-strips .chip[data-stale]")).toHaveLength(0);
  });

  test("a bad count is not shown", async () => {
    const doc = await draw(withIncidents({ open: "2", closed: -1 }));
    expect($(doc, "#c-strips .chip")).toHaveLength(0);
    expect($(doc, "#c-strips .inc")).toHaveLength(4);
  });

  test("an incident closed before it opened is no bar: an unreadable mark that still says its times", async () => {
    const doc = await draw(withIncidents({ items: [inc("backwards", "2026-12-10T10:00:00Z", "2026-12-09T10:00:00Z"), inc("fine", "2026-12-12T10:00:00Z", "2026-12-12T12:00:00Z")] }));
    const [bad, ok] = $(doc, "#c-strips .inc");
    expect(bad!.getAttribute("data-state")).toBe("unreadable");
    expect(Number(bad!.style.getPropertyValue("--w"))).toBe(0);
    expect(cardOf(doc, bad!)).toBe("incident backwards: times unreadable (closed before opened) · the Workshop · opened Dec 10 05:00, closed Dec 9 05:00");
    expect(ok!.getAttribute("data-state")).toBe("closed");
    // Its time doesn't stretch the axis: the axis still ends at the snapshot.
    expect(doc.querySelector("#c-strips .dates .first")!.textContent).toBe("Nov 21");
  });

  test(`the axis covers at most ${MAX_SPAN_DAYS} days; an older incident is pinned to the edge and says so, and the rest are not squeezed`, async () => {
    const D = 86_400_000;
    const end = Date.parse("2026-12-21T14:05:00Z");
    expect(incidentSpan([end - 2000 * D], [], end)).toEqual([end - MAX_SPAN_DAYS * D, end]);
    const doc = await draw(withIncidents({ items: [inc("ancient", "2024-01-05T10:00:00Z", "2024-01-06T10:00:00Z"), inc("recent", "2026-12-11T14:05:00Z", "2026-12-12T14:05:00Z")] }));
    const [old, recent] = $(doc, "#c-strips .inc");
    expect(old!.hasAttribute("data-early")).toBe(true);
    expect(Number(old!.getAttribute("data-x"))).toBe(0);
    expect(cardOf(doc, old!)).toContain("off this axis");
    expect(cardOf(doc, recent!)).not.toContain("off this axis");
    expect(Number(recent!.getAttribute("data-x"))).toBeCloseTo(390 / 400, 3);
  });
});

describe("roving re-settles", () => {
  test("a tab stop that a narrow screen hides moves to a mark that shows", async () => {
    const doc = await draw(full());
    const row = $(doc, "#c-flow .flow")[0]!;
    const marks = [...row.querySelectorAll<HTMLElement>(".m")];
    expect(marks[0]!.getAttribute("tabindex")).toBe("0");
    // The first day is hidden, as the container query does below 49rem.
    const wrapper = marks[0]!.closest(".d") as HTMLElement;
    wrapper.setAttribute("hidden", "");
    settleRoving(doc);
    expect(marks[0]!.getAttribute("tabindex")).toBe("-1");
    expect(marks.filter((m) => m.getAttribute("tabindex") === "0")).toEqual([marks[1]]);
    // And a stop on a mark that still shows is kept.
    marks[5]!.setAttribute("tabindex", "0");
    marks[1]!.setAttribute("tabindex", "-1");
    settleRoving(doc);
    expect(marks.filter((m) => m.getAttribute("tabindex") === "0")).toEqual([marks[5]]);
  });
});

describe("unreadable counts, dates and keys", () => {
  const withQueue = (q: Json) => {
    const activity = fx("full", "activity");
    Object.assign(activity.queue, q);
    return { ...full(), activity };
  };
  const withDays = (days: unknown[]) => ({ ...full(), council: { ...fx("full", "council"), days } });
  const row = (date: string, offices: Json) => ({ date, count: Object.values(offices).reduce((n: number, v) => n + (Number.isInteger(v) ? (v as number) : 0), 0), offices });

  test("a negative, fractional or oversized queue count is no bar: that office's row is skipped, never drawn", async () => {
    for (const bad of [-9, 1.5, 100_001, "3", null]) {
      const doc = await draw(withQueue({ offices: { "the Castellan": { open: 10, held: bad, finished: 0 }, "the Garden": { open: 3, held: 0, finished: 0 } } }));
      expect($(doc, "#c-bars .qrow.office").map((r) => r.querySelector(".lane-label")!.textContent), String(bad)).toEqual(["the Garden"]);
      const widths = $(doc, "#c-bars .seg").map((s) => parseFloat(s.style.getPropertyValue("--w")));
      expect(Math.max(...widths)).toBeLessThanOrEqual(100);
      expect(widths.every((w) => w >= 0)).toBe(true);
    }
    // A bad total skips the total row only.
    const doc = await draw(withQueue({ held: -9 }));
    expect($(doc, "#c-bars .qrow.total")).toHaveLength(0);
    expect($(doc, "#c-bars .qrow.office").length).toBeGreaterThan(0);
  });

  test("a zero count draws no segment", async () => {
    const doc = await draw(withQueue({ offices: { "the Garden": { open: 1, held: 0, finished: 0 } } }));
    expect($(doc, "#c-bars .qrow.office .seg").map((x) => x.getAttribute("data-kind"))).toEqual(["open"]);
  });

  test("a bad flow count makes that day a not-reported column, and the scale ignores it", async () => {
    const doc = await draw(withQueue({ days: [{ date: "2026-12-19", filed: 4, finished: 2 }, { date: "2026-12-20", filed: -3, finished: 1 }, { date: "2026-12-21", filed: 100_001, finished: 1 }] }));
    const cols = $(doc, "#c-flow .flow-day");
    expect(cols.map((c) => c.hasAttribute("data-gap"))).toEqual([false]);
    const doc2 = await draw(withQueue({ days: [{ date: "2026-12-19", filed: 4, finished: 2 }, { date: "2026-12-20", filed: -3, finished: 1 }, { date: "2026-12-21", filed: 8, finished: 1 }] }));
    const cols2 = $(doc2, "#c-flow .flow-day");
    expect(cols2.map((c) => c.hasAttribute("data-gap"))).toEqual([false, true, false]);
    expect(parseFloat(cols2[2]!.querySelector<HTMLElement>(".up")!.style.getPropertyValue("--h"))).toBe(100);
  });

  test("a bad office count in the matrix is hatched not reported; only an absent key is a zero", async () => {
    const doc = await draw(withDays([row("2026-12-19", { "the Castellan": 4, "the Workshop": 2 }), row("2026-12-20", { "the Castellan": -9, "the Workshop": 1.5 }), row("2026-12-21", { "the Castellan": 2 })]));
    const rows = Object.fromEntries($(doc, "#c-matrix .mrow").map((r) => [r.querySelector(".lane-label")!.textContent, [...r.querySelectorAll<HTMLElement>(".cell")]]));
    expect(rows["the Castellan"]!.map((c) => c.hasAttribute("data-gap"))).toEqual([false, true, false]);
    expect(rows["the Workshop"]!.map((c) => (c.hasAttribute("data-gap") ? "gap" : c.getAttribute("data-level")))).toEqual(["2", "gap", "0"]);
    expect(cardOf(doc, rows["the Castellan"]![1]!)).toBe("the Castellan · Dec 20 · not reported");
    expect(cardOf(doc, rows["the Workshop"]![2]!)).toMatch(/^the Workshop · Dec 21 · 0 actions · /);
  });

  test("impossible and far-future days are dropped, and don't wipe the good ones or stretch the window", async () => {
    const good = [row("2026-12-20", { "the Castellan": 3 }), row("2026-12-21", { "the Castellan": 1 })];
    const doc = await draw(withDays([row("2026-99-99", { "the Castellan": 9 }), row("2026-13-45", { "the Castellan": 9 }), row("2026-02-30", { "the Castellan": 9 }), row("2999-01-01", { "the Castellan": 9 }), row("2026-12-22", { "the Castellan": 9 }), ...good]));
    expect($(doc, "#c-matrix .mrow .cell")).toHaveLength(2);
    expect(doc.querySelector("#c-matrix .dates .first")!.textContent).toBe("Dec 20");
    expect(doc.querySelector("#c-matrix .dates .last")!.textContent).toBe("Dec 21");
    const flow = await draw(withQueue({ days: [{ date: "2026-12-20", filed: 1, finished: 1 }, { date: "2026-13-45", filed: 50, finished: 1 }, { date: "2999-01-01", filed: 50, finished: 1 }, { date: "2026-12-21", filed: 2, finished: 1 }] }));
    expect($(flow, "#c-flow .flow-day")).toHaveLength(2);
    expect(flow.querySelector("#c-flow .dates .last")!.textContent).toBe("Dec 21");
    // Only bad rows: the panel part hides rather than draw nothing.
    const none = await draw(withDays([row("2026-99-99", { "the Castellan": 9 }), row("2999-01-01", { "the Castellan": 9 })]));
    expect(none.getElementById("c-matrix")!.hidden).toBe(true);
  });

  test("a snapshot's own dates are checked as calendar dates", () => {
    expect(isDate("2026-12-21")).toBe(true);
    expect(isDate("2024-02-29")).toBe(true);
    for (const bad of ["2026-02-29", "2026-99-99", "2026-13-45", "2026-00-10", "2026-12-32", "2026-1-1", 20261221, null]) expect(isDate(bad), String(bad)).toBe(false);
  });

  test("only an absent or null `closed` means open; any other unreadable value is the unreadable state", async () => {
    const mk = (closed: unknown) => ({ id: "x", opened: "2026-12-10T10:00:00Z", by: "the Workshop", ...(closed === "ABSENT" ? {} : { closed }) });
    const states = async (closed: unknown) => {
      const doc = await draw({ ...full(), incidents: { ...fx("full", "incidents"), items: [mk(closed)] } });
      return [$(doc, "#c-strips .inc")[0]!.getAttribute("data-state"), cardOf(doc, $(doc, "#c-strips .inc")[0]!)] as const;
    };
    expect((await states("ABSENT"))[0]).toBe("open");
    expect((await states(null))[0]).toBe("open");
    for (const bad of ["", "never", 5, false, {}, "2026-13-45T00:00:00Z"]) {
      const [state, card] = await states(bad);
      expect(state, JSON.stringify(bad)).toBe("unreadable");
      expect(card).toContain("times unreadable");
    }
  }, 60_000);
});

describe("stale cards carry the snapshot time", () => {
  test("matrix cells, turn marks and incident bars say when, like the bars and chips", async () => {
    const stale = await draw(full(), LATER);
    const fresh = await draw(full());
    for (const sel of ["#c-matrix .cell", "#c-lanes .turn-mark", "#c-strips .inc"]) {
      const a = cardOf(stale, $(stale, sel)[0]!);
      const b = cardOf(fresh, $(fresh, sel)[0]!);
      expect(a, sel).toBe(`${b} · Dec 21 09:05`);
      expect(b, sel).not.toMatch(/09:05$/);
    }
    // A gap cell too.
    const council = fx("full", "council");
    council.days = council.days.filter((d: Json) => d.date !== "2026-12-20");
    const gap = $(await draw({ ...full(), council }, LATER), "#c-matrix .cell[data-gap]")[0]!;
    expect(gap).toBeDefined();
  });
});
