// The council page's drawing (src/scripts/council-render.ts) on the page's
// real empty slots (CouncilSlots.astro rendered by the container), with a
// fixed clock. Times are New York times whatever the reader's zone.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { Window } from "happy-dom";
import { describe, expect, test } from "vitest";
import CouncilSlots from "../../src/components/CouncilSlots.astro";
import { along, dayFraction, dayWindow, drawCouncilPage, incidentSpan, MAX_SPAN_DAYS, shapedLoose, todaysTurns } from "../../src/scripts/council-render";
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
    // now: the big figure, the hall (a cell over each window, in two drawings), the roles on now.
    expect($(doc, "#c-big .bigfig .n")[0]!.textContent).toBe("6");
    expect($(doc, "#c-hall .hc")).toHaveLength(48);
    expect($(doc, "#c-onwatch .ow").map((c) => c.textContent)).toEqual(["the Castellan 1", "the Workshop 1", "session 1", "building 2", "reading 1", "all together 6"]);
    // today: a lane per office with a turn, a mark per turn, the same turns as a list.
    expect($(doc, "#c-lanes .brow[data-row]")).toHaveLength(6);
    expect($(doc, "#c-lanes .tm")).toHaveLength(12);
    expect($(doc, "#c-list .tl-wide li")).toHaveLength(12);
    expect(doc.getElementById("c-checks")!.hidden).toBe(true);
    // offices: only offices with a count, 31 days each.
    // offices: the almanac of the 31 days.
    expect($(doc, "#c-almanac td.day")).toHaveLength(31);
    // queue: eight offices and the total; the flow has 31 days.
    expect($(doc, "#c-bars .mrow")).toHaveLength(9);
    expect($(doc, "#c-flow .fc")).toHaveLength(31);
    // incidents: a strip each, the counts.
    expect($(doc, "#c-strips .inc")).toHaveLength(4);
    expect($(doc, "#c-counts .ow").map((c) => c.textContent)).toEqual(["open 1", "closed in 90 days 3"]);
    expect($(doc, "#c-asof .asof")).toHaveLength(1);
  });

  test("lanes: each mark's card has office, time, summary; the list is in time order", async () => {
    const doc = await draw(full());
    // Lanes run in office order, so the Night's Watch, earliest in the day, is the last lane.
    const first = $(doc, "#c-lanes .tm").find((m) => cardOf(doc, m).startsWith("the Night's Watch · 05:20"))!;
    expect(cardOf(doc, first)).toBe("the Night's Watch · 05:20 · Mirrored every repo to the forge; all fresh.");
    expect(first.getAttribute("role")).toBe("img");
    const times = $(doc, "#c-list .tl-wide time").map((t) => t.textContent);
    expect(times).toEqual([...times].sort());
    expect($(doc, "#c-list .tl-wide li")[0]!.textContent).toBe("05:20the Night's WatchMirrored every repo to the forge; all fresh.");
    // x is 05:20 of the day.
    expect(Number(first.style.getPropertyValue("--x"))).toBeCloseTo((5 * 60 + 20) / 1440, 4);
  });

  test("a long day folds on a phone: the earlier turns in a details, the last three below it; a wide screen lists all", async () => {
    const doc = await draw(full());
    expect($(doc, "#c-list .tl-phone details.earlier summary")[0]!.textContent).toBe("9 earlier turns, 05:20 to 08:15");
    expect($(doc, "#c-list .tl-phone li")).toHaveLength(12);
    expect($(doc, "#c-list .tl-phone > ol li")).toHaveLength(3);
  });

  test("offices: an almanac of the days, weeks as rows, the figure printed in each tile", async () => {
    const doc = await draw(full());
    expect($(doc, "#c-almanac table.almanac")).toHaveLength(1);
    expect($(doc, "#c-almanac td.day:not(.gap)").length).toBe(31);
    expect(doc.querySelector("#c-almanac .alm-total")!.textContent).toMatch(/ actions in 31 days$/);
    expect($(doc, "#c-almanac .day.today")).toHaveLength(1);
  });

  test("queue: the ledger has a row for each office and its total, the figures printed; the flow has a cell for each day", async () => {
    const doc = await draw(full());
    expect($(doc, "#c-bars .mrow.total .tt")[0]!.textContent).toBe("total 268");
    expect($(doc, "#c-bars .mrow:not(.total) .mn").map((n) => n.textContent)).toContain("the Castellan");
    const q = fx("full", "activity").queue.days as Json[];
    const day = $(doc, "#c-flow .fc")[1]!;
    expect(cardOf(doc, day)).toBe(`Nov 22: filed ${q[1]!.filed}, finished ${q[1]!.finished}`);
    // a day of zeros is a cell with its words, and no filed bar
    expect(q[3]).toMatchObject({ filed: 0, finished: 0 });
    expect(cardOf(doc, $(doc, "#c-flow .fc")[3]!)).toMatch(/: filed 0, finished 0$/);
  });

  test("incidents: newest first, an open one has its lamp lit and a bar that runs to the end, links only to allowed hosts", async () => {
    const doc = await draw(full());
    const incs = $(doc, "#c-strips .inc");
    expect(incs.map((i) => i.getAttribute("data-state"))).toEqual(["open", "closed", "closed", "closed"]);
    expect(incs.map((i) => i.querySelector("a") !== null)).toEqual([false, true, false, true]);
    expect(incs[3]!.querySelector("a")!.getAttribute("href")).toBe("https://shipped.bitterbridge.net/postmortems/mirror-lag");
    expect(incs[0]!.querySelector(".lamp-on")).not.toBeNull();
    expect(incs[1]!.querySelector(".lamp-on")).toBeNull();
    expect(incs[0]!.querySelector(".arrowtip")).not.toBeNull();
    expect(incs[0]!.querySelector(".iw")!.textContent).toBe("opened Dec 19 17:10 · open for 1 d 15 h");
    expect(incs[1]!.querySelector(".iw")!.textContent).toBe("Dec 12 10:30 to Dec 12 11:15 · closed after 45 min");
  });
});

describe("checks", () => {
  test("no check anywhere: the tally hides and no mark has a shape", async () => {
    const doc = await draw(full());
    expect(doc.getElementById("c-checks")!.hidden).toBe(true);
    expect($(doc, "[data-check]")).toHaveLength(0);
  });

  test("with checks: a tally of each value, a shape after each checked turn, names carry the value", async () => {
    const doc = await draw({ ...full(), council: fx("checks", "council") });
    const tally = $(doc, "#c-checks .ow").map((c) => c.textContent);
    expect(tally.map((t) => t!.replace(/ \d+$/, ""))).toEqual(["passed", "sent back, then passed", "held"]);
    const listed = $(doc, "#c-list .tl-wide .check-mark");
    const by = (v: string) => listed.filter((m) => m.getAttribute("data-check") === v).length;
    expect(tally.map((t) => Number(t!.split(" ").at(-1)))).toEqual(["passed", "sent back, then passed", "held"].map(by));
    expect($(doc, "#c-lanes .tm").every((m) => m.getAttribute("aria-label")!.length > 0)).toBe(true);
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
    // the one thing said: nothing has been reported (the page keeps its title)
    expect($(doc, "[data-slot]").filter((s) => !s.hidden).map((s) => s.id)).toEqual(["c-asof"]);
    expect(doc.getElementById("c-asof")!.textContent).toBe("No readings yet.");
    expect($(doc, "[data-slot]").filter((s) => s.id !== "c-asof").every((s) => s.hidden && s.children.length === 0)).toBe(true);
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
    expect($(doc, "#c-bars .mrow")).toHaveLength(9);
    expect(doc.getElementById("c-queue")!.hidden).toBe(false);
  });

  test("no queue at all: the queue panel hides; now still shows", async () => {
    const activity = fx("full", "activity");
    delete activity.queue;
    expect(shown(await draw({ ...full(), activity }))).toEqual(["c-now", "c-today", "c-offices", "c-incidents"]);
  });

  describe("a source that did not report (now.missing)", () => {
    const figure = async (mutate: (now: Json) => void, at?: Date) => {
      const activity = fx("full", "activity");
      mutate(activity.now);
      const doc = await draw({ ...full(), activity }, at);
      return { doc, big: $(doc, "#c-big .bigfig")[0], notes: $(doc, "#c-big .note").map((n) => n.textContent) };
    };

    test("agents counted: the count and roles as usual, the figure saying the laptop is not reporting", async () => {
      const { doc, big, notes } = await figure((n) => (n.missing = ["the laptop"]));
      expect(big!.querySelector(".n")!.textContent).toBe("6");
      expect(notes).toEqual(["laptop not reporting"]);
      expect($(doc, "#c-onwatch .ow")).toHaveLength(6);
    });

    test.each([[[]], [null], ["the laptop"], [["the cloud"]], [["The Laptop"]], [[7]], [{ 0: "the laptop" }]])("a missing that is not understood (%j) counts as not all reporting", async (missing) => {
      const { big, notes } = await figure((n) => (n.missing = missing));
      expect(big!.querySelector(".n")!.textContent).toBe("6");
      expect(notes).toEqual(["not all reporting"]);
    });

    test.each([[[]], [null], ["the laptop"], [["the cloud"]], [{}]])("none counted and a missing not understood (%j): none reported working, nothing else", async (missing) => {
      const { doc, big } = await figure((n) => {
        n.total = 0;
        n.roles = {};
        n.missing = missing;
      });
      expect(big!.textContent).toBe("none reported working");
      expect(big!.querySelector(".n")).toBeNull();
      expect($(doc, "#c-onwatch .ow")).toHaveLength(0);
    });

    test("none counted: none reported working, never 0 agents", async () => {
      const { big, notes } = await figure((n) => {
        n.total = 0;
        n.roles = {};
        n.missing = ["the laptop"];
      });
      expect(big!.querySelector(".words")!.textContent).toBe("none reported working");
      expect(big!.textContent).not.toMatch(/\b0\b/);
      expect(notes).toEqual(["laptop not reporting"]);
    });

    test("both missing: both named, laptop first", async () => {
      const { notes } = await figure((n) => {
        n.total = 0;
        n.roles = {};
        n.missing = ["the server", "the laptop"];
      });
      expect(notes).toEqual(["laptop not reporting", "server not reporting"]);
    });

    test("stale: the part says so, the note is kept; the hours after now.at are not reported yet", async () => {
      const { doc, notes } = await figure((n) => {
        n.at = "2026-12-21T13:00:00Z";
        n.missing = ["the server"];
      });
      expect($(doc, "#c-now .part").every((p) => p.getAttribute("data-state") === "stale")).toBe(true);
      expect($(doc, "#c-now .flag.stale").length).toBeGreaterThan(0);
      expect(notes).toEqual(["server not reporting"]);
      expect($(doc, "#c-hall .win-gap").length).toBeGreaterThan(0);
    });

    test("no now: no figure at all, never a zero", async () => {
      const activity = fx("full", "activity");
      delete activity.now;
      const doc = await draw({ ...full(), activity });
      expect($(doc, "#c-big .bigfig")).toHaveLength(0);
      expect(doc.getElementById("c-big")!.hidden).toBe(true);
      expect(doc.getElementById("c-onwatch")!.hidden).toBe(true);
    });
  });

  test("no now: no figure, and the hours still show, as stale (not covered by a report)", async () => {
    const activity = fx("full", "activity");
    delete activity.now;
    const doc = await draw({ ...full(), activity });
    expect(doc.getElementById("c-big")!.hidden).toBe(true);
    expect($(doc, "#c-hall .hc")).toHaveLength(48);
    expect(doc.querySelector("#c-hall .part")!.getAttribute("data-state")).toBe("stale");
  });

  test("never zero as data: no incidents, no turns, all-zero days, no hours all hide", async () => {
    const incidents = fx("full", "incidents");
    incidents.items = [];
    incidents.open = 1; // the feed itself counts one: "none on record" would contradict it, so only its counts show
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
    expect(shown(doc)).toEqual(["c-incidents"]);
    expect($(doc, "#c-strips .inc")).toHaveLength(0);
    expect($(doc, "#c-counts .ow").map((c) => c.textContent)).toEqual(["open 1", "closed in 90 days 3"]);
  });

  test("a fresh feed with no incident and no count above zero says so plainly, with its own counts; a stale one hides", async () => {
    const incidents = fx("full", "incidents");
    incidents.items = [];
    incidents.open = 0;
    incidents.closed = 0;
    const doc = await draw({ ...full(), incidents });
    expect($(doc, "#c-strips .empty").map((e) => e.textContent)).toEqual(["No incidents on record."]);
    expect($(doc, "#c-counts .ow").map((c) => c.textContent)).toEqual(["open 0", "closed in 90 days 0"]);
    const old = await draw({ ...full(), incidents }, LATER);
    expect(old.getElementById("c-strips")!.hidden).toBe(true);
    // the counts it gives are still shown (stale), as a stale feed with items shows them
    expect(old.getElementById("c-counts")!.hidden).toBe(false);
    expect($(old, "#c-counts .ow").map((c) => c.textContent)).toEqual(["open 0", "closed in 90 days 0"]);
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
    expect($(doc, "#c-lanes .tm")).toHaveLength(2);
    expect($(doc, "#c-almanac td.day:not(.gap)")).toHaveLength(1);
    expect($(doc, "#c-big .n")[0]!.textContent).toBe("6");
    expect($(doc, "#c-onwatch .ow").map((c) => c.textContent)).toEqual(["building 3", "all together 6"]);
    expect(doc.getElementById("c-hall")!.hidden).toBe(true);
    expect($(doc, "#c-bars .mrow:not(.total)")).toHaveLength(1);
    expect($(doc, "#c-flow .fc")).toHaveLength(0);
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
    expect(main.querySelector("img, script, .p-log b")).toBeNull();
    expect($(doc, "#c-list .tl-wide li")[0]!.querySelector(".tline")!.textContent).toBe(evil);
    expect($(doc, "#c-lanes .tm").some((m) => cardOf(doc, m).includes(evil))).toBe(true);
    expect($(doc, "#c-strips .inc")).toHaveLength(4);
    expect($(doc, "#c-strips a")).toHaveLength(0);
    expect((doc.defaultView as unknown as Record<string, unknown>)["pwned"]).toBeUndefined();
  });
});

describe("stale and the Mac asleep", () => {
  test("old feeds fade their marks, never their text, and say so", async () => {
    const doc = await draw(full(), LATER);
    const marks = $(doc, ".m");
    expect(marks.every((m) => m.hasAttribute("data-stale"))).toBe(true);
    expect($(doc, "#c-now .part").every((p) => p.getAttribute("data-state") === "stale")).toBe(true);
    expect($(doc, "#c-asof .asof")[0]!.textContent).toMatch(/^As of 09:04 ET · 2 h 31 min ago · source: /); // the count (now.at, 09:04:10) is the oldest reading drawn
    expect(cardOf(doc, $(doc, "#c-hall .hc")[0]!)).toMatch(/at once/);
    expect($(doc, "#c-list .tl-wide li").every((l) => l.hasAttribute("data-stale"))).toBe(true);
    // The text is the same as when fresh.
    expect($(doc, "#c-list .tl-wide li").map((l) => l.textContent)).toEqual($(await draw(full()), "#c-list .tl-wide li").map((l) => l.textContent));
  });

  test("fresh feeds are not marked stale", async () => {
    const doc = await draw(full());
    expect($(doc, "[data-stale]")).toHaveLength(0);
  });

  test("the page's one source-and-time line follows the oldest feed, and is said once", async () => {
    const snaps = full();
    snaps.incidents!.at = "2026-12-21T12:00:00Z";
    const doc = await draw(snaps);
    expect($(doc, ".asof")).toHaveLength(1);
    expect($(doc, ".asof")[0]!.textContent).toBe("As of 07:00 ET · 2 h 10 min ago · source: agent counter, office runner, incident log");
    expect($(doc, "#c-lanes .tm").some((m) => m.hasAttribute("data-stale"))).toBe(false);
    expect($(doc, "#c-incidents .part")[0]!.getAttribute("data-state")).toBe("stale");
    expect($(doc, "#c-today .part").every((p) => p.getAttribute("data-state") === "ok")).toBe(true);
  });

  // The scenario: every snapshot written at 15:20 ET, but the count inside it (now.at) is from 15:02. The line speaks for the count too,
  // so it must say 15:02, and once 15:02 is past the 20-minute window, that it is old.
  const lateSnaps = () => {
    const snaps = full();
    for (const f of Object.values(snaps)) f.at = "2026-12-21T20:20:00Z";
    snaps.activity!.queue.at = "2026-12-21T20:20:00Z";
    snaps.activity!.now.at = "2026-12-21T20:02:00Z";
    return snaps;
  };
  test("the line takes the oldest time among the readings drawn, the count's own (now.at), not its snapshot's", async () => {
    const doc = await draw(lateSnaps(), new Date("2026-12-21T20:21:00Z"));
    expect(doc.getElementById("c-big")!.hidden).toBe(false);
    expect($(doc, ".asof")[0]!.textContent).toBe("As of 15:02 ET · source: agent counter, office runner, incident log");
  });

  test("and says the count is old once it is, though every snapshot is fresh", async () => {
    const doc = await draw(lateSnaps(), new Date("2026-12-21T20:25:00Z"));
    expect($(doc, ".asof")[0]!.textContent).toBe("As of 15:02 ET · 23 min ago · source: agent counter, office runner, incident log");
  });

  test("a feed whose panels drew nothing is neither named nor timed on the line", async () => {
    const snaps = full();
    // An incidents snapshot with nothing readable in it: its panel stays hidden.
    snaps.incidents = { version: 1, feed: "incidents", at: "2026-12-21T12:00:00Z", items: [{}] };
    const doc = await draw(snaps);
    expect(shown(doc)).not.toContain("c-incidents");
    expect($(doc, ".asof")[0]!.textContent).toBe("As of 09:04 ET · source: agent counter, office runner");
  });

  test("Mac asleep: now is stale, its hours stop at it, hours after are not reported, days are present", async () => {
    const doc = await draw({ ...full(), activity: fx("partial", "activity") });
    expect($(doc, "#c-now .part").every((p) => p.getAttribute("data-state") === "stale")).toBe(true);
    const hours = $(doc, "#c-hall .hv.wide .hc");
    expect(hours).toHaveLength(19);
    expect(hours.every((h) => h.hasAttribute("data-stale"))).toBe(true);
    // The queue has its own time and is not stale.
    expect($(doc, "#c-queue .part").every((p) => p.getAttribute("data-state") === "ok")).toBe(true);
    expect($(doc, "#c-flow .fc")).toHaveLength(31);
  });

  test("an hour that began after now.at is unreported whatever its number", async () => {
    const activity = fx("full", "activity");
    activity.now.at = "2026-12-21T12:30:00Z";
    const doc = await draw({ ...full(), activity });
    expect($(doc, "#c-hall .win-gap").length).toBeGreaterThan(0);
    const unreported = $(doc, "#c-hall .hv.wide .hc").filter((c) => cardOf(doc, c).startsWith("not reported yet"));
    expect(unreported.length).toBeGreaterThan(0);
    for (const u of unreported) expect(cardOf(doc, u)).toMatch(/^not reported yet · council agents · /);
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
    const lane = $(doc, "#c-lanes .brow[data-row]")[0]!;
    const [a, b] = marks(lane);
    expect(arrowTarget(a!, "ArrowRight")).toBe(b);
    expect(arrowTarget(b!, "ArrowLeft")).toBe(a);
    expect(arrowTarget(a!, "ArrowLeft")).toBeUndefined();
    expect(arrowTarget(a!, "End")).toBe(marks(lane).at(-1));
    expect(arrowTarget(marks(lane).at(-1)!, "Home")).toBe(a);
    const down = arrowTarget(a!, "ArrowDown")!;
    expect(down.closest("[data-row]")).toBe($(doc, "#c-lanes .brow[data-row]")[1]);
    expect(arrowTarget(down, "ArrowUp")!.closest("[data-row]")).toBe(lane);
    expect(arrowTarget(marks($(doc, "#c-lanes .brow[data-row]").at(-1)!)[0]!, "ArrowDown")).toBeUndefined();
  });

  test("the keys move focus and the tab stop with it", async () => {
    const doc = await draw(full());
    enableRoving(doc);
    const [a, b] = [...$(doc, "#c-hall .hv.wide .hc")];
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
      "Council actions, a day at a time",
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
    expect(marks.length).toBeGreaterThan(50);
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
      if (t === "" || p.closest(".card, .vh, template, .tlog .tline, .earlier summary, .part .small, .ph, .almanac, .alm-side, .asof, .legend, .p-bigfig .u, .p-bigfig .note, .inc, .qkey, .ow-l, .ow, .hallsvg")) continue;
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

  test("a day the feed lacks is a short hatched cell with its words, not a closed gap and not a bar", async () => {
    const doc = await draw(withDays([day("2026-12-18", 5, 4), day("2026-12-21", 2, 1)]));
    const cols = $(doc, "#c-flow .fc");
    expect(cols).toHaveLength(4);
    expect(cols.map((c) => cardOf(doc, c))).toEqual(["Dec 18: filed 5, finished 4", "Dec 19: not reported", "Dec 20: not reported", "Dec 21: filed 2, finished 1"]);
    expect(doc.querySelectorAll("#c-flow .flowsvg rect[fill^='url(#hatch']")).toHaveLength(2);
    expect(doc.querySelector("#c-flow .qkey")!.textContent).toContain("2 not reported");
    // x follows the date, not the position in the list.
    expect(cols.map((c) => Number(c.style.getPropertyValue("--x")))).toEqual([0, 0.3333, 0.6667, 1]);
  });

  test("out-of-order and repeated days are sorted by date, the last of a date wins, labels come from the sorted dates", async () => {
    const doc = await draw(withDays([day("2026-12-21", 2, 1), day("2026-12-19", 7, 6), day("2026-12-20", 3, 3), day("2026-12-19", 9, 8)]));
    const cols = $(doc, "#c-flow .fc");
    expect(cols.map((c) => c.getAttribute("aria-label"))).toEqual(["Dec 19: filed 9, finished 8", "Dec 20: filed 3, finished 3", "Dec 21: filed 2, finished 1"]);
    expect($(doc, "#c-flow .dates span").map((d) => d.textContent)).toEqual(["Dec 19", "Dec 21"]);
  });

  test("only the last 31 days ending at the newest are drawn", async () => {
    const doc = await draw(withDays([day("2026-01-01", 1, 1), day("2026-12-21", 1, 1)]));
    expect($(doc, "#c-flow .fc")).toHaveLength(31);
    expect($(doc, "#c-flow .dates span")[0]!.textContent).toBe("Nov 21");
  });
});

describe("incidents, by the feed's own numbers and times", () => {
  const inc = (id: string, opened: string, closed?: string) => ({ id, opened, ...(closed ? { closed } : {}), by: "the Workshop" });
  const withIncidents = (over: Json) => ({ ...full(), incidents: { ...fx("full", "incidents"), ...over } });

  test("the counts are the feed's open and closed numbers, not counts of the items listed", async () => {
    const items = Array.from({ length: 20 }, (_, i) => inc(`a-${i}`, "2026-12-01T10:00:00Z", "2026-12-01T11:00:00Z"));
    const doc = await draw(withIncidents({ open: 2, closed: 35, items }));
    expect($(doc, "#c-counts .ow").map((c) => c.textContent)).toEqual(["open 2", "closed in 90 days 35"]);
    expect($(doc, "#c-strips .inc")).toHaveLength(20);
  });

  test("a stale feed's counts and log both say so", async () => {
    const doc = await draw(full(), LATER);
    expect($(doc, "#c-incidents .part").every((p) => p.getAttribute("data-state") === "stale")).toBe(true);
    expect($(doc, "#c-incidents .flag.stale")).toHaveLength(2);
    expect($(await draw(full()), "#c-incidents .flag.stale")).toHaveLength(0);
  });

  test("a bad count is not shown", async () => {
    const doc = await draw(withIncidents({ open: "2", closed: -1 }));
    expect($(doc, "#c-counts .ow")).toHaveLength(0);
    expect(doc.getElementById("c-counts")!.hidden).toBe(true);
    expect($(doc, "#c-strips .inc")).toHaveLength(4);
  });

  test("an incident closed before it opened has no bar: it says its times are unreadable and still says what the feed gave", async () => {
    const doc = await draw(withIncidents({ items: [inc("backwards", "2026-12-10T10:00:00Z", "2026-12-09T10:00:00Z"), inc("fine", "2026-12-12T10:00:00Z", "2026-12-12T12:00:00Z")] }));
    const bad = $(doc, "#c-strips .inc").find((i) => i.getAttribute("data-state") === "unreadable")!;
    expect(bad.querySelector(".iw")!.textContent).toBe("opened Dec 10 05:00 · times unreadable (closed before opened)");
    expect(bad.querySelectorAll(".ibar rect")).toHaveLength(0);
    expect($(doc, "#c-strips .inc").filter((i) => i.getAttribute("data-state") === "closed")).toHaveLength(1);
    // Its time doesn't stretch the axis: the axis still starts 30 days before the snapshot.
    expect($(doc, "#c-strips .dates span")[0]!.textContent).toBe("Nov 21");
  });

  test(`the axis covers at most ${MAX_SPAN_DAYS} days; an older incident is pinned to the edge and says so, and the rest are not squeezed`, async () => {
    const D = 86_400_000;
    const end = Date.parse("2026-12-21T14:05:00Z");
    expect(incidentSpan([end - 2000 * D], [], end)).toEqual([end - MAX_SPAN_DAYS * D, end]);
    const doc = await draw(withIncidents({ items: [inc("ancient", "2024-01-05T10:00:00Z", "2024-01-06T10:00:00Z"), inc("recent", "2026-12-11T14:05:00Z", "2026-12-12T14:05:00Z")] }));
    const [recent, old] = $(doc, "#c-strips .inc");
    expect(old!.querySelector(".early")!.textContent).toContain("off this axis");
    expect(recent!.querySelector(".early")).toBeNull();
    const bar = (i: Element) => i.querySelector(".ibar .inc-span")!.getAttribute("x1");
    expect(bar(old!)).toBe("0%");
    expect(parseFloat(bar(recent!)!)).toBeCloseTo((390 / 400) * 100, 0);
  });
});

describe("roving re-settles", () => {
  test("a tab stop that a narrow screen hides moves to a mark that shows", async () => {
    const doc = await draw(full());
    const row = $(doc, "#c-flow .flowbox")[0]!;
    const marks = [...row.querySelectorAll<HTMLElement>(".m")];
    expect(marks[0]!.getAttribute("tabindex")).toBe("0");
    // The first day is hidden, as a narrow screen's css would.
    marks[0]!.setAttribute("hidden", "");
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

  test("a negative, fractional or oversized queue count is no row: that office is skipped, never drawn", async () => {
    for (const bad of [-9, 1.5, 100_001, "3", null]) {
      const doc = await draw(withQueue({ offices: { "the Castellan": { open: 10, held: bad, finished: 0 }, "the Garden": { open: 3, held: 0, finished: 0 } } }));
      expect($(doc, "#c-bars .mrow:not(.total) .mn").map((n) => n.textContent), String(bad)).toEqual(["the Garden"]);
    }
    // A bad total skips the total row only.
    const doc = await draw(withQueue({ held: -9 }));
    expect($(doc, "#c-bars .mrow.total")).toHaveLength(0);
    expect($(doc, "#c-bars .mrow").length).toBeGreaterThan(0);
  });

  test("a zero count is printed as 0, and no row has a bar under it", async () => {
    const doc = await draw(withQueue({ offices: { "the Garden": { open: 1, held: 0, finished: 0 } } }));
    expect($(doc, "#c-bars .mrow:not(.total) .f .n").map((n) => n.textContent)).toEqual(["1", "0", "0"]);
    expect($(doc, "#c-bars .mbar")).toHaveLength(0);
  });

  test("a bad flow count makes that day a not-reported cell, and the scale ignores it", async () => {
    const one = await draw(withQueue({ days: [{ date: "2026-12-19", filed: 4, finished: 2 }, { date: "2026-12-20", filed: -3, finished: 1 }, { date: "2026-12-21", filed: 100_001, finished: 1 }] }));
    expect($(one, "#c-flow .fc")).toHaveLength(0); // one good day is no flow
    const doc2 = await draw(withQueue({ days: [{ date: "2026-12-19", filed: 4, finished: 2 }, { date: "2026-12-20", filed: -3, finished: 1 }, { date: "2026-12-21", filed: 8, finished: 1 }] }));
    expect($(doc2, "#c-flow .fc").map((c) => cardOf(doc2, c))).toEqual(["Dec 19: filed 4, finished 2", "Dec 20: not reported", "Dec 21: filed 8, finished 1"]);
  });

  test("a day with a bad count is a hatched tile, never a 0; a day the feed lacks too", async () => {
    const doc = await draw(withDays([row("2026-12-18", { "the Castellan": 4, "the Workshop": 2 }), row("2026-12-19", { "the Castellan": -9 }), { date: "2026-12-20", count: 1.5, offices: {} }, { date: "2026-12-21", count: "3", offices: {} }]));
    const days = $(doc, "#c-almanac td.day");
    expect(days.map((d) => (d.classList.contains("gap") ? "gap" : d.querySelector(".n")!.textContent))).toEqual(["6", "gap", "gap", "gap"].slice(0, days.length));
    expect($(doc, "#c-almanac td.gap").every((d) => !/\d/.test(d.textContent!))).toBe(true);
  });

  test("impossible and far-future days are dropped, and don't wipe the good ones or stretch the window", async () => {
    const good = [row("2026-12-20", { "the Castellan": 3 }), row("2026-12-21", { "the Castellan": 1 })];
    const doc = await draw(withDays([row("2026-99-99", { "the Castellan": 9 }), row("2026-13-45", { "the Castellan": 9 }), row("2026-02-30", { "the Castellan": 9 }), row("2999-01-01", { "the Castellan": 9 }), row("2026-12-22", { "the Castellan": 9 }), ...good]));
    expect($(doc, "#c-almanac td.day:not(.gap)")).toHaveLength(2);
    expect($(doc, "#c-almanac td.day.today")).toHaveLength(1);
    const flow = await draw(withQueue({ days: [{ date: "2026-12-20", filed: 1, finished: 1 }, { date: "2026-13-45", filed: 50, finished: 1 }, { date: "2999-01-01", filed: 50, finished: 1 }, { date: "2026-12-21", filed: 2, finished: 1 }] }));
    expect($(flow, "#c-flow .fc")).toHaveLength(2);
    expect($(flow, "#c-flow .dates span")[1]!.textContent).toBe("Dec 21");
    // Only bad rows: the panel part hides rather than draw nothing.
    const none = await draw(withDays([row("2026-99-99", { "the Castellan": 9 }), row("2999-01-01", { "the Castellan": 9 })]));
    expect(none.getElementById("c-almanac")!.hidden).toBe(true);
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
      return [$(doc, "#c-strips .inc")[0]!.getAttribute("data-state"), $(doc, "#c-strips .iw")[0]!.textContent] as const;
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
  test("turn marks say when, like the other cards", async () => {
    const stale = await draw(full(), LATER);
    const fresh = await draw(full());
    const sel = "#c-lanes .tm";
    const a = cardOf(stale, $(stale, sel)[0]!);
    const b = cardOf(fresh, $(fresh, sel)[0]!);
    expect(a, sel).toBe(`${b} · Dec 21 09:05`);
    expect(b, sel).not.toMatch(/09:05$/);
  });
});
