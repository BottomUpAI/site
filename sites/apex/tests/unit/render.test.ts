// The live script's drawing (src/scripts/render.ts), on home's real markup:
// Home.astro rendered by the container, so the slots and templates are the
// ones the page ships. A fixed clock; times are New York times.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { Window } from "happy-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { loadDays } from "@bottomuplabs/ui/days";
import { loadEntries } from "@bottomuplabs/ui/timeline/load";
import Turn from "@bottomuplabs/ui/authorship/Turn.astro";
import Home from "../../src/components/Home.astro";
import { latestLine } from "../../src/lib/lines";
import { arrowTarget } from "../../src/scripts/roving";
import { hideStaleLine, https, load, shaped, renderActivity, renderCouncil, renderIncidents, renderSystems, renderToday, settleAgents } from "../../src/scripts/render";

const LINES = fileURLToPath(new URL("../fixtures/lines", import.meta.url));
const TIMELINE = fileURLToPath(new URL("../fixtures/timeline", import.meta.url));
const DAYS = fileURLToPath(new URL("../../../blog/tests/fixtures/days", import.meta.url));
const GOOD = new URL("../../../../packages/ui/tests/live/fixtures/good/", import.meta.url);

/** 09:10 in New York on Dec 21, five minutes after the fixtures' snapshots. */
const NOW = new Date("2026-12-21T14:10:00Z");

type Json = Record<string, any>;
const fixture = (feed: string): Json => {
  const snap = JSON.parse(readFileSync(new URL(`${feed}.json`, GOOD), "utf8"));
  // The strip of hours is drawn from two hours up (one window alone is no strip): the shared fixture lists one, so it has an earlier one here.
  if (feed === "activity") snap.hours.unshift({ at: "2026-12-20T14:00:00Z", peak: 1 });
  return snap;
};

async function home(): Promise<Document> {
  const { days, index } = loadDays(DAYS);
  const container = await AstroContainer.create();
  const html = await container.renderToString(Home, {
    props: { name: "Nathan Douglas", line: latestLine(LINES), days, index, entries: loadEntries({ dir: TIMELINE, his: `${TIMELINE}/his` }), month: "2026-12" },
  });
  const window = new Window();
  window.document.body.innerHTML = `<main>${html}</main>`;
  return window.document as unknown as Document;
}

const $ = (doc: Document, sel: string) => [...doc.querySelectorAll(sel)];
const cardOf = (doc: Document, el: Element) => doc.getElementById(el.getAttribute("aria-describedby")!)!.textContent;

describe("today", () => {
  test("dots: one per item, filled when done, accessible name is the title", async () => {
    const doc = await home();
    const snap = fixture("today");
    renderToday(doc, snap, NOW);
    const dots = $(doc, "#dots > .dot");
    expect(doc.getElementById("dots")!.hidden).toBe(false);
    expect(dots).toHaveLength(snap.items.length);
    dots.forEach((dot, i) => {
      const item = snap.items[i];
      expect(dot.getAttribute("role")).toBe("img");
      expect(dot.getAttribute("aria-label")).toBe(item.title);
      expect(dot.hasAttribute("data-done")).toBe(item.done);
      expect(cardOf(doc, dot)).toBe(`${item.title} · ${item.done ? "done" : "open"}`);
      expect(dot.hasAttribute("data-stale")).toBe(false);
    });
    // Card ids are unique.
    const ids = $(doc, "[aria-describedby]").map((el) => el.getAttribute("aria-describedby"));
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("card counts and the notebook are readings with their cards", async () => {
    const doc = await home();
    renderToday(doc, fixture("today"), NOW);
    const counts = $(doc, "#cards > .cell");
    expect(counts.map((c) => cardOf(doc, c))).toEqual([
      "cards due: 42 · day file · Dec 21 06:30",
      "new cards: 10 · day file · Dec 21 06:30",
      "cards settled: 7 · drill log · 08:58",
    ]);
    // 06:30 is over 20 minutes old at 09:10: stale, so it shows its date.
    expect(counts.map((c) => c.hasAttribute("data-stale"))).toEqual([true, true, false]);
    const nb = doc.querySelector("#notebook > .nb")!;
    expect(nb.textContent).toBe("nn.Linear by hand");
    expect(cardOf(doc, nb)).toBe("notebook in progress · notebooks index · Dec 20 11:00");
  });

  test("yesterday's today snapshot is not drawn", async () => {
    // 00:30 on Dec 22 in New York: the Dec 21 snapshot is yesterday's.
    const after = await home();
    renderToday(after, fixture("today"), new Date("2026-12-22T05:30:00Z"));
    for (const id of ["dots", "cards", "notebook"]) {
      expect(after.getElementById(id)!.hidden).toBe(true);
      expect(after.getElementById(id)!.childNodes).toHaveLength(0);
    }
    // 23:30 on Dec 21 in New York, though Dec 22 in UTC: still today.
    const before = await home();
    renderToday(before, fixture("today"), new Date("2026-12-22T04:30:00Z"));
    expect($(before, "#dots > .dot")).toHaveLength(9);
  });

  test("yesterday's line is hidden", async () => {
    const after = await home();
    hideStaleLine(after, new Date("2026-12-22T05:30:00Z"));
    expect(after.getElementById("line")!.hidden).toBe(true);
    const before = await home();
    hideStaleLine(before, new Date("2026-12-22T04:30:00Z"));
    expect(before.getElementById("line")!.hidden).toBe(false);
  });

  test("the line's day ends at New York midnight on both sides of a DST change", async () => {
    for (const [date, last, first] of [
      ["2026-03-08", "2026-03-09T03:59:00Z", "2026-03-09T04:00:00Z"], // clocks went forward that night
      ["2026-11-01", "2026-11-02T04:59:00Z", "2026-11-02T05:00:00Z"], // clocks went back that night
    ] as const) {
      const shown = await home();
      shown.getElementById("line")!.setAttribute("data-date", date);
      hideStaleLine(shown, new Date(last));
      expect(shown.getElementById("line")!.hidden, `${date} at ${last}`).toBe(false);
      const gone = await home();
      gone.getElementById("line")!.setAttribute("data-date", date);
      hideStaleLine(gone, new Date(first));
      expect(gone.getElementById("line")!.hidden, `${date} at ${first}`).toBe(true);
    }
  });
});

describe("markup in snapshot text", () => {
  test("summary with markup renders as text", async () => {
    const doc = await home();
    const evil = "<img src=x onerror=alert(1)>";
    const council = fixture("council");
    council.today[4].summary = evil;
    const today = fixture("today");
    today.items[0].title = `${evil}</script>[[link]] &amp;`;
    today.notebook.title = evil;
    renderCouncil(doc, council, NOW);
    renderToday(doc, today, NOW);
    // (The page's own cards script is in the document; none may be in a slot.)
    expect(doc.querySelector("img, #council-today script, #dots script, #notebook script")).toBeNull();
    expect(doc.querySelector("#council-today .said")!.textContent).toBe(evil);
    expect(doc.querySelector("#dots > .dot")!.getAttribute("aria-label")).toBe(`${evil}</script>[[link]] &amp;`);
    expect(doc.querySelector("#notebook > .nb")!.textContent).toBe(evil);
  });

  test("render.ts never writes markup", () => {
    const source = readFileSync(new URL("../../src/scripts/render.ts", import.meta.url), "utf8");
    expect(source).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/);
  });
});

describe("old readings", () => {
  test("old snapshot is stale", async () => {
    const doc = await home();
    // Three hours after the snapshot.
    renderSystems(doc, fixture("systems"), new Date("2026-12-21T17:05:00Z"));
    const lights = $(doc, "#lights > .light");
    expect(lights.every((l) => l.hasAttribute("data-stale"))).toBe(true);
    expect(cardOf(doc, lights[0]!)).toBe("Goldentooth nodes ready: 7 of 8 · Prometheus · Dec 21 09:05");
    expect($(doc, "#lights > svg").every((s) => s.hasAttribute("data-stale"))).toBe(true);
  });

  test("a fresh reading shows only its time", async () => {
    const doc = await home();
    renderSystems(doc, fixture("systems"), NOW);
    const lights = $(doc, "#lights > .light");
    expect(lights[0]!.hasAttribute("data-stale")).toBe(false);
    expect(lights.map((l) => cardOf(doc, l))).toEqual([
      "Goldentooth nodes ready: 7 of 8 · Prometheus · 09:05",
      "Goldentooth alerts firing: 0 · Prometheus · 09:05",
      "Goldentooth Flux: synced · Flux · 09:05",
      "bottomuplabs.ai: up · site check · 09:05",
      "last deploy: 07:44 · build stamp · 09:05",
      "forge mirror, last night: ok · forge-mirror · Dec 21 03:00",
    ]);
    expect(lights.map((l) => l.getAttribute("data-state"))).toEqual(["warn", "ok", "ok", "ok", "ok", "ok"]);
    expect(lights.map((l) => l.hasAttribute("data-stale"))).toEqual([false, false, false, false, false, true]);
  });
});

describe("a turn's check mark", () => {
  const VALUES = ["passed", "sent back, then passed", "held"];

  test("live path: one mark per turn that has a check, named by exactly its value", async () => {
    const doc = await home();
    const snap = fixture("council");
    renderCouncil(doc, snap, NOW);
    const turns = $(doc, "#council-today > .turn");
    // Newest first, four of the fixture's five: held, sent back then passed, none, none.
    expect(turns).toHaveLength(4);
    expect(turns.map((t) => [...t.querySelectorAll(".check-mark")].map((b) => b.getAttribute("aria-label")))).toEqual([["held"], ["sent back, then passed"], [], []]);
    const marks = $(doc, "#council-today .check-mark");
    expect(marks.map((b) => b.getAttribute("data-check"))).toEqual(["held", "sent back, then passed"]);
    for (const b of marks) {
      expect(b.getAttribute("role")).toBe("img");
      // Not the row's stop: the slot's first rail is.
      expect(b.getAttribute("tabindex")).toBe("-1");
      expect(b.textContent).toBe("");
      expect(b.closest(".said")).not.toBeNull();
    }
    // The summary text is untouched.
    expect(turns[0]!.querySelector(".said p")!.textContent).toBe("Fixed the HTTP client");
  });

  test("live path: no check, no mark; a value that isn't one of the three draws no mark but keeps the turn", async () => {
    const doc = await home();
    const snap = fixture("council");
    for (const turn of snap.today) delete turn.check;
    renderCouncil(doc, snap, NOW);
    expect($(doc, "#council-today > .turn")).toHaveLength(4);
    expect($(doc, "#council-today .check-mark")).toHaveLength(0);

    for (const bad of ["approved", null, "Passed", 1, ["held"]]) {
      const doc2 = await home();
      const snap2 = fixture("council");
      snap2.today[4].check = bad;
      renderCouncil(doc2, snap2, NOW);
      expect($(doc2, "#council-today > .turn"), String(bad)).toHaveLength(4);
      expect($(doc2, "#council-today > .turn:first-child .check-mark"), String(bad)).toHaveLength(0);
    }
  });

  test("live path: a stale snapshot keeps data-stale on the turn, with its mark", async () => {
    const doc = await home();
    renderCouncil(doc, fixture("council"), new Date("2026-12-21T14:30:00Z"));
    const turns = $(doc, "#council-today > .turn");
    expect(turns.every((t) => t.hasAttribute("data-stale"))).toBe(true);
    expect($(doc, "#council-today .check-mark")).toHaveLength(2);
    renderCouncil(doc, fixture("council"), NOW);
    expect($(doc, "#council-today > .turn").some((t) => t.hasAttribute("data-stale"))).toBe(false);
  });

  test("server path (Turn.astro): the same mark for each value, none without check", async () => {
    const container = await AstroContainer.create();
    for (const check of VALUES) {
      const html = await container.renderToString(Turn, { props: { voice: "agent", by: "the Workshop", card: "the Workshop", idPrefix: "t", check } as any });
      const window = new Window();
      window.document.body.innerHTML = html;
      const marks = [...window.document.querySelectorAll(".said > .check-mark")];
      expect(marks, check).toHaveLength(1);
      expect(marks[0]!.getAttribute("aria-label")).toBe(check);
      expect(marks[0]!.getAttribute("data-check")).toBe(check);
      expect(marks[0]!.getAttribute("role")).toBe("img");
      expect(marks[0]!.getAttribute("tabindex")).toBe("0");
    }
    const plain = await container.renderToString(Turn, { props: { voice: "agent", by: "the Workshop", card: "the Workshop", idPrefix: "t" } });
    expect(plain).not.toContain("check");
    for (const bad of ["approved", "Passed", "", null, 1]) {
      const html = await container.renderToString(Turn, { props: { voice: "agent", by: "the Workshop", card: "the Workshop", idPrefix: "t", check: bad } as any });
      expect(html, String(bad)).not.toContain("check-mark");
    }
  });

  test("the page's template carries no mark: Home ships none until a feed has one", async () => {
    const doc = await home();
    expect($(doc, ".check-mark")).toHaveLength(0);
    expect((doc.getElementById("tpl-turn") as HTMLTemplateElement).innerHTML).not.toContain("check");
  });
});

describe("council", () => {
  test("council turns are agent voice with the office's label; consecutive turns by one office set data-continues", async () => {
    const doc = await home();
    const snap = fixture("council");
    // Two Workshop turns in a row, the newest of them last in the feed.
    snap.today.push({ at: "2026-12-21T14:02:00Z", by: "the Library", summary: "Opened the next PR." });
    renderCouncil(doc, snap, NOW);
    const turns = $(doc, "#council-today > .turn");
    // Newest first, the latest four of six.
    expect(turns.map((t) => t.getAttribute("data-voice"))).toEqual(Array(4).fill("agent"));
    expect(turns.map((t) => t.getAttribute("data-by"))).toEqual(["the Library", "the Library", "the Workshop", "the Night's Watch"]);
    expect(turns.map((t) => t.hasAttribute("data-continues"))).toEqual([false, true, false, false]);
    expect(turns.map((t) => t.querySelector(".rail .label")!.textContent)).toEqual(["◆ THE LIBRARY", "◆ THE LIBRARY", "◆ THE WORKSHOP", "◆ THE NIGHT'S WATCH"]);
    const first = turns[0]!;
    expect(cardOf(doc, first.querySelector(".rail")!)).toBe("the Library · 09:02");
    expect(first.querySelector(".said")!.textContent).toBe("Opened the next PR.");
  });

  test("one sentence says how many offices took turns today, the last turn's time and how many were held: only from the feed", async () => {
    const doc = await home();
    renderCouncil(doc, fixture("council"), NOW);
    const line = doc.getElementById("council-line")!;
    expect(line.hidden).toBe(false);
    expect(line.textContent).toBe("Four offices took turns today, last turn 09:01, one held for review.");
    // No turns today, no sentence.
    const empty = await home();
    const snap = fixture("council");
    snap.today = [];
    renderCouncil(empty, snap, NOW);
    expect(empty.getElementById("council-line")!.hidden).toBe(true);
    expect(empty.getElementById("council-line")!.textContent).toBe("");
  });

  test("only today's actions are turns", async () => {
    const doc = await home();
    const snap = fixture("council");
    snap.today[0].at = "2026-12-21T04:00:00Z"; // 23:00 on Dec 20 in New York
    snap.today[1].at = "2026-12-21T04:00:00Z";
    renderCouncil(doc, snap, NOW);
    expect($(doc, "#council-today > .turn")).toHaveLength(3);
  });
});

describe("activity", () => {
  const ids = ["agents-now", "agents-hours"];
  const names = (els: Element[]) => els.map((el) => el.getAttribute("aria-label"));
  const levels = (els: Element[]) => els.map((el) => el.getAttribute("data-level"));
  const faded = (doc: Document, id: string) => $(doc, `#${id} > .light, #${id} > .cell`).map((el) => el.hasAttribute("data-stale"));
  const hidden = (doc: Document) => ids.filter((id) => doc.getElementById(id)!.hidden);

  test("now: one light per working agent, grouped by role in the list's order", async () => {
    const doc = await home();
    const snap = fixture("activity");
    // The feed's own order doesn't matter.
    snap.now.roles = { reading: 1, building: 2, session: 1, "the Castellan": 1 };
    renderActivity(doc, snap, NOW);
    const lights = $(doc, "#agents-now > .light");
    expect(names(lights)).toEqual(["the Castellan: 1 working", "session: 1 working", "building: 2 working", "building: 2 working", "reading: 1 working"]);
    expect(lights.map((l) => l.getAttribute("data-state"))).toEqual(Array(5).fill("ok"));
    expect(cardOf(doc, lights[0]!)).toBe("the Castellan: 1 working · agent counter · 09:04");
    expect(lights.some((l) => l.hasAttribute("data-stale"))).toBe(false);
    expect(hidden(doc)).toEqual([]);
    const described = $(doc, "[aria-describedby]").map((el) => el.getAttribute("aria-describedby"));
    expect(new Set(described).size).toBe(described.length);
  });

  test("now: at most 40 lights, each card with its role's full count", async () => {
    const doc = await home();
    const snap = fixture("activity");
    snap.now.total = 100_000;
    snap.now.roles = { session: 30, building: 99_970 };
    renderActivity(doc, snap, NOW);
    const lights = $(doc, "#agents-now > .light");
    expect(lights).toHaveLength(40);
    expect(cardOf(doc, lights[39]!)).toBe("building: 99970 working · agent counter · 09:04");
  });

  test("now: none working is one unlit cell", async () => {
    const doc = await home();
    const snap = fixture("activity");
    snap.now.total = 0;
    snap.now.roles = {};
    renderActivity(doc, snap, NOW);
    expect($(doc, "#agents-now > .light")).toHaveLength(0);
    const cells = $(doc, "#agents-now > .cell");
    expect(names(cells)).toEqual(["no agents working"]);
    expect(levels(cells)).toEqual(["0"]);
    expect(cardOf(doc, cells[0]!)).toBe("no agents working · agent counter · 09:04");
  });

  test("now goes stale at its own time and takes the hours with it (the Mac is asleep)", async () => {
    const doc = await home();
    const snap = fixture("activity");
    snap.now.at = "2026-12-21T13:49:59Z"; // 20 minutes and a second before NOW
    renderActivity(doc, snap, NOW);
    const lights = $(doc, "#agents-now > .light");
    expect(lights).toHaveLength(5);
    expect(lights.every((l) => l.hasAttribute("data-stale"))).toBe(true);
    expect(cardOf(doc, lights[0]!)).toBe("the Castellan: 1 working · agent counter · Dec 21 08:49");
    expect(faded(doc, "agents-hours")).toEqual([true, true]);
    snap.now.at = "2026-12-21T13:50:00Z";
    renderActivity(doc, snap, NOW);
    for (const id of ids) expect(faded(doc, id), id).not.toContain(true);
  });

  test("with no now, the hours are stale", async () => {
    const doc = await home();
    const snap = fixture("activity");
    delete snap.now;
    renderActivity(doc, snap, NOW);
    expect(faded(doc, "agents-hours")).toEqual([true, true]);
    // Without a report's time, no hour is known to be after it.
    expect(cardOf(doc, $(doc, "#agents-hours > .cell")[0]!)).toBe("2 at once · council agents · Dec 20 10:00");
  });

  test("missing the laptop, with agents counted: the lights as usual, each saying the laptop is not reporting", async () => {
    const doc = await home();
    const snap = fixture("activity");
    snap.now.missing = ["the laptop"];
    renderActivity(doc, snap, NOW);
    const lights = $(doc, "#agents-now > .light");
    expect(lights).toHaveLength(5);
    expect(names(lights)[0]).toBe("the Castellan: 1 working, laptop not reporting");
    expect(cardOf(doc, lights[0]!)).toBe("the Castellan: 1 working · laptop not reporting · agent counter · 09:04");
    expect(lights.some((l) => l.hasAttribute("data-stale"))).toBe(false);
  });

  test("missing the laptop, with none counted: none reported working, never no agents working", async () => {
    const doc = await home();
    const snap = fixture("activity");
    snap.now.total = 0;
    snap.now.roles = {};
    snap.now.missing = ["the laptop"];
    renderActivity(doc, snap, NOW);
    const cells = $(doc, "#agents-now > .cell");
    expect(names(cells)).toEqual(["none reported working, laptop not reporting"]);
    expect(levels(cells)).toEqual(["0"]);
    expect(cardOf(doc, cells[0]!)).toBe("none reported working · laptop not reporting · agent counter · 09:04");
    expect(doc.getElementById("agents-now")!.textContent).not.toMatch(/no agents working|0 agents/);
  });

  test("both missing: both are named, in the contract's order whatever the feed's", async () => {
    const doc = await home();
    const snap = fixture("activity");
    snap.now.total = 0;
    snap.now.roles = {};
    snap.now.missing = ["the server", "the laptop"];
    renderActivity(doc, snap, NOW);
    const cells = $(doc, "#agents-now > .cell");
    expect(names(cells)).toEqual(["none reported working, laptop not reporting, server not reporting"]);
    expect(cardOf(doc, cells[0]!)).toBe("none reported working · laptop not reporting · server not reporting · agent counter · 09:04");
  });

  test("a missing that is not understood is not a whole count: not all reporting; none counted never reads no agents working", async () => {
    const doc = await home();
    for (const missing of [[], null, "the laptop", [7], ["<b>x</b>"], ["The Laptop"], { 0: "the laptop" }]) {
      const snap = fixture("activity");
      snap.now.missing = missing;
      renderActivity(doc, snap, NOW);
      const lights = $(doc, "#agents-now > .light");
      expect(names(lights)[0], JSON.stringify(missing)).toBe("the Castellan: 1 working, not all reporting");
      expect(cardOf(doc, lights[0]!)).toBe("the Castellan: 1 working · not all reporting · agent counter · 09:04");
      expect(doc.getElementById("agents-now")!.innerHTML).not.toContain("<b>");
      snap.now.total = 0;
      snap.now.roles = {};
      renderActivity(doc, snap, NOW);
      const cells = $(doc, "#agents-now > .cell");
      expect(names(cells), JSON.stringify(missing)).toEqual(["none reported working"]);
      expect(cells[0]!.hasAttribute("data-unreported")).toBe(true);
    }
  });

  test("missing is visible without hover: the cell and the lights carry data-unreported, a whole count does not", async () => {
    const doc = await home();
    const snap = fixture("activity");
    renderActivity(doc, snap, NOW);
    expect($(doc, "#agents-now > .light").some((l) => l.hasAttribute("data-unreported"))).toBe(false);
    snap.now.missing = ["the laptop"];
    renderActivity(doc, snap, NOW);
    expect($(doc, "#agents-now > .light").every((l) => l.hasAttribute("data-unreported"))).toBe(true);
    snap.now.total = 0;
    snap.now.roles = {};
    renderActivity(doc, snap, NOW);
    expect($(doc, "#agents-now > .cell")[0]!.hasAttribute("data-unreported")).toBe(true);
    delete snap.now.missing;
    renderActivity(doc, snap, NOW);
    expect(names($(doc, "#agents-now > .cell"))).toEqual(["no agents working"]);
    expect($(doc, "#agents-now > .cell")[0]!.hasAttribute("data-unreported")).toBe(false);
  });

  test("no now: no lights and no cell, hidden, never a zero (even with a stray missing)", async () => {
    const doc = await home();
    const snap = fixture("activity");
    delete snap.now;
    renderActivity(doc, snap, NOW);
    expect($(doc, "#agents-now > *")).toHaveLength(0);
    expect(doc.getElementById("agents-now")!.hidden).toBe(true);
    snap.missing = ["the laptop"];
    renderActivity(doc, snap, NOW);
    expect($(doc, "#agents-now > *")).toHaveLength(0);
  });

  test("a stale now with missing is faded as ever, and keeps its note", async () => {
    const doc = await home();
    const snap = fixture("activity");
    snap.now.at = "2026-12-21T13:49:59Z";
    snap.now.missing = ["the server"];
    renderActivity(doc, snap, NOW);
    const lights = $(doc, "#agents-now > .light");
    expect(lights.every((l) => l.hasAttribute("data-stale"))).toBe(true);
    expect(cardOf(doc, lights[0]!)).toBe("the Castellan: 1 working · server not reporting · agent counter · Dec 21 08:49");
    expect(faded(doc, "agents-hours")).toEqual([true, true]);
  });

  test("with missing, the hours after now.at are still not reported yet, and today's day is unsettled by now.at", async () => {
    const doc = await home();
    const snap = fixture("activity");
    snap.now.at = "2026-12-21T12:00:00Z";
    snap.now.total = 0;
    snap.now.roles = {};
    snap.now.missing = ["the laptop"];
    snap.hours = [
      { at: "2026-12-21T11:00:00Z", peak: 4 },
      { at: "2026-12-21T13:00:00Z", peak: 8 },
    ];
    renderActivity(doc, snap, NOW); // 70 minutes after now.at: stale
    expect(names($(doc, "#agents-hours > .cell"))).toEqual(["08:00: not reported yet", "06:00: 4 at once"]);
    // Not reported is hatched, never an empty window.
    expect($(doc, "#agents-hours > .cell").map((c) => c.hasAttribute("data-unreported"))).toEqual([true, false]);
  });

  test("an hour that began after the last report says so, unlit, and claims no number", async () => {
    const doc = await home();
    const snap = fixture("activity");
    snap.now.at = "2026-12-21T12:00:00Z";
    snap.hours = [
      { at: "2026-12-21T11:00:00Z", peak: 4 },
      { at: "2026-12-21T12:00:00Z", peak: 1 }, // began as the report was made: reported
      { at: "2026-12-21T13:00:00Z", peak: 0 },
      { at: "2026-12-21T14:00:00Z", peak: 8 }, // whatever the feed says
    ];
    renderActivity(doc, snap, NOW);
    const cells = $(doc, "#agents-hours > .cell");
    expect(names(cells)).toEqual(["09:00: not reported yet", "08:00: not reported yet", "07:00: 1 at once", "06:00: 4 at once"]);
    expect(cells.map((c) => cardOf(doc, c))).toEqual([
      "not reported yet · council agents · 09:00",
      "not reported yet · council agents · 08:00",
      "1 at once · council agents · 07:00",
      "4 at once · council agents · 06:00",
    ]);
    // The unreported 8 doesn't dim the others.
    expect(levels(cells)).toEqual(["0", "0", "1", "4"]);
    expect(cells.map((c) => c.hasAttribute("data-unreported"))).toEqual([true, true, false, false]);
    expect(faded(doc, "agents-hours")).toEqual([true, true, true, true]);
  });

  test("hours: a cell each, newest first, shaded by the most at once, in New York time", async () => {
    const doc = await home();
    const snap = fixture("activity");
    snap.hours = Array.from({ length: 24 }, (_, i) => ({ at: new Date(Date.parse("2026-12-20T15:00:00Z") + i * 3_600_000).toISOString(), peak: i === 23 ? 8 : i === 22 ? 0 : 2 }));
    renderActivity(doc, snap, NOW);
    const cells = $(doc, "#agents-hours > .cell");
    expect(cells).toHaveLength(24);
    expect(levels(cells).slice(0, 3)).toEqual(["4", "0", "1"]);
    expect(names(cells).slice(0, 2)).toEqual(["09:00: 8 at once", "08:00: 0 at once"]);
    expect(cardOf(doc, cells[0]!)).toBe("8 at once · council agents · 09:00");
    expect(cardOf(doc, cells[23]!)).toBe("2 at once · council agents · Dec 20 10:00");
  });

  test("a missing or malformed now leaves its slot hidden and draws the rest", async () => {
    for (const [key, id] of [["now", "agents-now"]] as const) {
      for (const bad of [undefined, null, 3, {}, { at: "soon", total: 1, open: 1, held: 1, finished: 1, roles: { loop: 1 }, offices: {} }]) {
        const doc = await home();
        const snap = fixture("activity");
        if (bad === undefined) delete snap[key];
        else snap[key] = bad;
        renderActivity(doc, snap, NOW);
        expect(hidden(doc), `${key} ${JSON.stringify(bad)}`).toEqual([id]);
        expect(doc.getElementById(id)!.childNodes).toHaveLength(0);
      }
    }
  });

  test("an unknown role or office is skipped, and never counts as none working", async () => {
    const doc = await home();
    const snap = fixture("activity");
    const evil = "<img src=x onerror=alert(1)>";
    snap.now.roles = { [evil]: 2, constructor: 1, loop: 1, session: "2", reading: -1 };
    renderActivity(doc, snap, NOW);
    expect(names($(doc, "#agents-now > .light"))).toEqual(["loop: 1 working"]);
    expect(doc.body.innerHTML).not.toContain("onerror");

    snap.now.roles = { [evil]: 5 };
    renderActivity(doc, snap, NOW);
    expect(doc.getElementById("agents-now")!.hidden).toBe(true);
  });

  test("a malformed hour is skipped", async () => {
    const doc = await home();
    const snap = fixture("activity");
    snap.hours.push({ at: "noon", peak: 1 }, { at: snap.at, peak: "4" }, null);
    renderActivity(doc, snap, NOW);
    expect($(doc, "#agents-hours > .cell")).toHaveLength(2); // the fixture's two good hours
  });

  test("a single hour is no strip: it stays hidden, and two are drawn", async () => {
    const doc = await home();
    const snap = fixture("activity");
    snap.hours = [snap.hours[1]];
    renderActivity(doc, snap, NOW);
    expect(doc.getElementById("agents-hours")!.hidden).toBe(true);
  });
});

describe("the agents' side", () => {
  test("the figure is the count and its words, before the lights; the one line names the feeds drawn, once", async () => {
    const doc = await home();
    renderActivity(doc, fixture("activity"), NOW);
    const fig = doc.querySelector("#agents-now > .figure")!;
    expect(fig.textContent).toBe("5 agents working now");
    expect(fig.nextElementSibling!.classList.contains("light")).toBe(true);
    expect(doc.getElementById("agents-asof")!.textContent).toBe("As of 09:04 ET · source: activity"); // the count's own time (now.at)
    renderSystems(doc, fixture("systems"), NOW);
    renderIncidents(doc, fixture("incidents"), NOW);
    renderCouncil(doc, fixture("council"), NOW);
    const line = doc.getElementById("agents-asof")!;
    expect(line.hidden).toBe(false);
    expect(line.textContent).toBe("As of 03:00 ET · source: council, activity, systems, incidents · older than 20 minutes"); // the oldest light drawn is the 03:00 forge mirror
    // One line; no band carries a stamp of its own.
    expect($(doc, "#council-line, #lights, #incidents, #agents-now, #agents-hours").some((el) => /As of|source:/.test(el.textContent ?? ""))).toBe(false);
  });

  test("a count the Mac stopped reporting is said with its time, not as now", async () => {
    const doc = await home();
    const snap = fixture("activity");
    snap.now.at = "2026-12-21T13:49:59Z";
    renderActivity(doc, snap, NOW);
    expect(doc.querySelector("#agents-now > .figure")!.textContent).toBe("5 agents reported working at Dec 21 08:49");
    snap.at = "2026-12-21T13:30:00Z";
    renderActivity(doc, snap, NOW);
    expect(doc.getElementById("agents-asof")!.textContent).toBe("As of 08:49 ET · source: activity · older than 20 minutes");
  });

  test("the line uses the reading's own time: the count's now.at, and each light's own at, oldest drawn", async () => {
    const doc = await home();
    const act = fixture("activity");
    act.now.at = "2026-12-21T13:50:00Z"; // 08:50, while the snapshot itself says 09:05
    renderActivity(doc, act, NOW);
    expect(doc.getElementById("agents-asof")!.textContent).toBe("As of 08:50 ET · source: activity");
    const sys = fixture("systems");
    for (const l of sys.lights) l.at = "2026-12-21T14:00:00Z";
    sys.lights[0].at = "2026-12-21T13:20:00Z"; // the oldest light: 08:20, older than 20 minutes
    renderSystems(doc, sys, NOW);
    expect(doc.getElementById("agents-asof")!.textContent).toBe("As of 08:20 ET · source: activity, systems · older than 20 minutes");
  });

  test("with no agents' feed drawn the council band says not reported, once; with one drawn it says nothing of the kind", async () => {
    const down = await home();
    settleAgents(down);
    expect(down.getElementById("council-line")!.hidden).toBe(false);
    expect(down.getElementById("council-line")!.textContent).toBe("not reported");
    expect(down.getElementById("agents-asof")!.hidden).toBe(true);
    expect(down.body.textContent!.match(/not reported/g)).toHaveLength(1);
    expect((down.querySelector('[data-band="council"] .skip') as HTMLElement).hidden).toBe(true);
    const up = await home();
    renderActivity(up, fixture("activity"), NOW);
    settleAgents(up);
    expect(up.getElementById("council-line")!.hidden).toBe(true);
    expect((up.querySelector('[data-band="council"] .skip') as HTMLElement).hidden).toBe(false);
  });

  test("the hours strip names its source in the line even when the figure's now is invalid", async () => {
    const doc = await home();
    const act = fixture("activity");
    act.now = { at: "not a time", total: "x", roles: {} };
    renderActivity(doc, act, NOW);
    expect($(doc, "#agents-hours .cell").length).toBeGreaterThanOrEqual(2);
    expect(doc.querySelector("#agents-now > .figure")).toBeNull();
    expect(doc.getElementById("agents-asof")!.textContent).toBe("As of 09:05 ET · source: activity");
  });

  test("the one line gives the OLDEST feed's time and says older than 20 minutes when any drawn feed is", async () => {
    const doc = await home();
    renderActivity(doc, fixture("activity"), NOW); // 09:05
    const inc = fixture("incidents");
    inc.at = "2026-12-21T13:30:00Z"; // 08:30
    renderIncidents(doc, inc, NOW);
    expect(doc.getElementById("agents-asof")!.textContent).toBe("As of 08:30 ET · source: activity, incidents · older than 20 minutes");
    renderIncidents(doc, fixture("incidents"), NOW); // fresh again: the oldest is 09:05 and nothing is old
    expect(doc.getElementById("agents-asof")!.textContent).not.toContain("older");
  });

  test("a light is a flag: its name, its word and its time are text, and its name for a reader is unchanged", async () => {
    const doc = await home();
    renderSystems(doc, fixture("systems"), NOW);
    const first = doc.querySelector("#lights > .light")!;
    expect([...first.querySelectorAll(":scope > span")].map((e) => e.textContent)).toEqual(["Goldentooth nodes ready", "7 of 8", "09:05"]);
    expect(first.getAttribute("aria-label")).toBe("Goldentooth nodes ready: 7 of 8");
    expect(first.getAttribute("data-state")).toBe("warn");
  });

  test("an incident is a log line: state, id, office, then when and how long", async () => {
    const doc = await home();
    renderIncidents(doc, fixture("incidents"), NOW);
    const lines = $(doc, "#incidents > .cell").map((c) => [...c.querySelectorAll(":scope > span")].map((e) => e.textContent));
    // Open first, then the newest.
    expect(lines).toEqual([
      ["open", "2026-12-21-mirror-late", "the Castellan", "opened 03:30, open for 5 h 40 min"],
      ["closed", "2026-12-19-flux-stuck", "the Goldentooth Works", "opened Dec 18 22:12, lasted 12 h 28 min"],
    ]);
    expect(doc.querySelector("#incidents > .light")!.textContent).toBe("1 open · 1 closed in 90 days");
  });

  test("hostile text in an incident id or a summary is text, never markup", async () => {
    const doc = await home();
    const evil = "<img src=x onerror=alert(1)>";
    const inc = fixture("incidents");
    inc.items[0].id = evil;
    renderIncidents(doc, inc, NOW);
    expect(doc.querySelector("#incidents img")).toBeNull();
    expect([...doc.querySelectorAll("#incidents .ln-id")].map((e) => e.textContent)).toContain(evil);
  });
});

describe("systems", () => {
  test("light with spark draws an svg polyline with one point per sample", async () => {
    const doc = await home();
    const snap = fixture("systems");
    renderSystems(doc, snap, NOW);
    const svgs = $(doc, "#lights > .light > svg.spark");
    expect(svgs).toHaveLength(2);
    const points = svgs.map((s) => s.querySelector("polyline")!.getAttribute("points")!.split(" "));
    expect(points.map((p) => p.length)).toEqual([5, 4]);
    for (const p of points.flat()) expect(p).toMatch(/^\d+(\.\d)?,\d+(\.\d)?$/);
    // The spark is part of its light's flag.
    expect(svgs[0]!.parentElement!.getAttribute("aria-label")).toBe("Goldentooth nodes ready: 7 of 8");
    expect(svgs[0]!.getAttribute("aria-hidden")).toBe("true");
  });

  test("a spark with a non-number draws nothing, and an unknown light is skipped", async () => {
    const doc = await home();
    const snap = fixture("systems");
    snap.lights[0].spark = [1, "2", 3];
    snap.lights.push({ id: "elsewhere", value: 1, state: "ok", at: snap.at, source: "x" });
    renderSystems(doc, snap, NOW);
    expect($(doc, "#lights > .light > svg.spark")).toHaveLength(1);
    expect($(doc, "#lights > .light")).toHaveLength(6);
  });
});

describe("incidents", () => {
  test("incidents: open count and each item links its postmortem only when present", async () => {
    const doc = await home();
    const snap = fixture("incidents");
    renderIncidents(doc, snap, NOW);
    const slot = doc.getElementById("incidents")!;
    expect(slot.hidden).toBe(false);
    const light = slot.querySelector(":scope > .light")!;
    expect(light.getAttribute("data-state")).toBe("bad");
    expect(cardOf(doc, light)).toBe("incidents open: 1, closed in 90 days: 1 · incident log · 09:05");
    const cells = $(doc, "#incidents > .cell");
    expect(cells.map((c) => c.tagName)).toEqual(["SPAN", "A"]); // open first
    expect(cells[1]!.getAttribute("href")).toBe(snap.items[0].postmortem);
    expect($(doc, "#incidents a")).toHaveLength(1);
    expect(cardOf(doc, cells[1]!)).toBe("incident 2026-12-19-flux-stuck: closed · the Goldentooth Works · opened Dec 18 22:12, closed Dec 19 10:40");
    expect(cardOf(doc, cells[0]!)).toBe("incident 2026-12-21-mirror-late: open · the Castellan · opened 03:30");
  });

  test("a postmortem that isn't https is not a link", async () => {
    const doc = await home();
    const snap = fixture("incidents");
    snap.items[0].postmortem = "javascript:alert(1)";
    renderIncidents(doc, snap, NOW);
    expect($(doc, "#incidents a")).toHaveLength(0);
  });

  test("a postmortem links only to the contract's allowed hosts", () => {
    expect(https("https://bottomuplabs.ai/x")).toBe("https://bottomuplabs.ai/x");
    expect(https("https://blog.bottomuplabs.ai/p")).toBe("https://blog.bottomuplabs.ai/p");
    expect(https("https://shipped.bitterbridge.net/y")).toBe("https://shipped.bitterbridge.net/y");
    for (const url of ["https://example.com/x", "https://notbottomuplabs.ai/x", "https://bottomuplabs.ai.example.com/x", "https://user@bottomuplabs.ai/x", "http://bottomuplabs.ai/x"]) {
      expect(https(url), url).toBeUndefined();
    }
  });

  test("a foreign postmortem host is not a link", async () => {
    const doc = await home();
    const snap = fixture("incidents");
    snap.items[0].postmortem = "https://example.com/pm";
    renderIncidents(doc, snap, NOW);
    expect($(doc, "#incidents a")).toHaveLength(0);
    expect($(doc, "#incidents > .cell")).toHaveLength(2);
  });

  test("a count past the safe integers is not drawn", async () => {
    const doc = await home();
    const snap = fixture("incidents");
    snap.open = 2 ** 60;
    renderIncidents(doc, snap, NOW);
    expect(doc.getElementById("incidents")!.hidden).toBe(true);
  });
});

describe("load", () => {
  afterEach(() => vi.restoreAllMocks());

  const respond = (body: string, status = 200) => (async () => new Response(body, { status })) as unknown as typeof fetch;

  test("load returns undefined for 404, html body, truncated json, invalid snapshot and abort", async () => {
    const logs = (["log", "warn", "error", "info", "debug"] as const).map((m) => vi.spyOn(console, m));
    const good = JSON.stringify(fixture("today"));
    expect(await load("today", respond(good, 404))).toBeUndefined();
    expect(await load("today", respond("<!DOCTYPE html><html><body>Not found</body></html>"))).toBeUndefined();
    expect(await load("today", respond(good.slice(0, 80)))).toBeUndefined();
    expect(await load("today", respond(JSON.stringify({ ...fixture("today"), feed: "council" })))).toBeUndefined();
    expect(await load("today", respond(JSON.stringify({ ...fixture("today"), version: 2 })))).toBeUndefined();
    expect(await load("today", respond(JSON.stringify({ ...fixture("today"), items: "none" })))).toBeUndefined();
    expect(await load("council", respond(good))).toBeUndefined();
    const hung = ((_: string, init: RequestInit) =>
      new Promise((_resolve, reject) => init.signal!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))))) as unknown as typeof fetch;
    expect(await load("today", hung, 20, shaped, [])).toBeUndefined();
    expect(await load("today", (async () => Promise.reject(new TypeError("Failed to fetch"))) as unknown as typeof fetch, 5000, shaped, [])).toBeUndefined();
    for (const spy of logs) expect(spy).not.toHaveBeenCalled();
  });

  // The bad order that left a slot empty for the whole visit: the first request fails (a dropped connection, a 5xx, a hang past the limit) and nothing asks again.
  test("load asks again after a failed, hung or 5xx fetch, and gives up after the last wait", async () => {
    const good = JSON.stringify(fixture("today"));
    const hang = (init: RequestInit) => new Promise<Response>((_ok, reject) => init.signal!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
    const steps: ((init: RequestInit) => Promise<Response>)[] = [() => Promise.reject(new TypeError("Load failed")), async () => new Response("", { status: 503 }), hang, async () => new Response(good)];
    let n = 0;
    const flaky = ((_: string, init: RequestInit) => steps[n++]!(init)) as unknown as typeof fetch;
    expect(await load("today", flaky, 20, shaped, [1, 1, 1])).toEqual(fixture("today"));
    expect(n).toBe(4);
    n = 0;
    expect(await load("today", flaky, 20, shaped, [1, 1])).toBeUndefined();
    expect(n).toBe(3);
  });

  test("load does not ask twice about an answer: a 404, a bad body or a wrong shape", async () => {
    let n = 0;
    const count = (res: () => Response) => (async () => (n++, res())) as unknown as typeof fetch;
    for (const res of [() => new Response("", { status: 404 }), () => new Response("<html>"), () => new Response(JSON.stringify({ ...fixture("today"), version: 2 }))]) {
      n = 0;
      expect(await load("today", count(res), 20, shaped, [1, 1])).toBeUndefined();
      expect(n).toBe(1);
    }
  });

  test("load fetches the feed's file, uncached, and returns a good snapshot", async () => {
    const calls: [string, RequestInit][] = [];
    const fetcher = (async (url: string, init: RequestInit) => {
      calls.push([url, init]);
      return new Response(JSON.stringify(fixture("systems")));
    }) as unknown as typeof fetch;
    expect(await load("systems", fetcher)).toEqual(fixture("systems"));
    expect(calls[0]![0]).toBe("/live/v1/systems.json");
    expect(calls[0]![1].cache).toBe("no-cache");
    expect(calls[0]![1].signal).toBeInstanceOf(AbortSignal);
  });
});

describe("tab stops: each filled slot is one row", () => {
  const SLOTS = ["dots", "cards", "notebook", "agents-now", "agents-hours", "council-today", "lights", "incidents"];
  const MARKS = ".cell, .dot, .light, .nb, .rail, .check-mark";
  const drawAll = (doc: Document) => {
    renderToday(doc, fixture("today"), NOW);
    renderCouncil(doc, fixture("council"), NOW);
    renderActivity(doc, fixture("activity"), NOW);
    renderSystems(doc, fixture("systems"), NOW);
    renderIncidents(doc, fixture("incidents"), NOW);
  };
  const stops = (doc: Document, id: string) => $(doc, `#${id} [tabindex="0"], #${id}[tabindex="0"]`);

  test("every slot is a row (not flat: Up and Down scroll the page), in the markup the page ships", async () => {
    const doc = await home();
    for (const id of SLOTS) {
      const slot = doc.getElementById(id)!;
      expect(slot.hasAttribute("data-row"), id).toBe(true);
      expect(slot.hasAttribute("data-flat"), id).toBe(false);
    }
  });

  test("after drawing, each filled slot has exactly one tabindex 0, on its first mark; the rest are -1", async () => {
    const doc = await home();
    drawAll(doc);
    for (const id of SLOTS) {
      const marks = $(doc, `#${id} :is(${MARKS})`);
      expect(marks.length, id).toBeGreaterThan(0);
      expect(stops(doc, id), id).toEqual([marks[0]]);
      expect(marks.slice(1).map((m) => m.getAttribute("tabindex")), id).toEqual(Array(marks.length - 1).fill("-1"));
    }
    // Home as a whole: the slots hold at most one stop each.
    expect($(doc, '[data-row] [tabindex="0"]')).toHaveLength(SLOTS.length);
  });

  test("the turns slot is one row: rails and check marks in order, one stop", async () => {
    const doc = await home();
    renderCouncil(doc, fixture("council"), NOW);
    const order = $(doc, "#council-today .rail, #council-today .check-mark");
    expect(order.map((m) => (m.classList.contains("rail") ? "rail" : "check"))).toEqual(["rail", "check", "rail", "check", "rail", "rail"]);
    expect(stops(doc, "council-today")).toEqual([order[0]]);
    const walk: Element[] = [];
    for (let m: HTMLElement | undefined = order[0] as HTMLElement; m; m = arrowTarget(m, "ArrowRight")) walk.push(m);
    expect(walk).toEqual(order);
  });

  test("a mark that is a link (an incident's postmortem) is a member of its row like the others", async () => {
    const doc = await home();
    renderIncidents(doc, fixture("incidents"), NOW);
    const links = $(doc, "#incidents > a.cell");
    expect(links.length).toBeGreaterThan(0);
    expect(links.every((a) => a.getAttribute("tabindex") === "-1" && a.hasAttribute("href"))).toBe(true);
    expect(stops(doc, "incidents")).toEqual([$(doc, "#incidents > .light")[0]]);
  });

  test("a redraw keeps the reader's place: the stop and focus stay at the same index, clamped", async () => {
    const doc = await home();
    drawAll(doc);
    const mark = (i: number) => $(doc, "#agents-now > .light")[i] as HTMLElement;
    mark(0)!.setAttribute("tabindex", "-1");
    mark(4)!.setAttribute("tabindex", "0");
    mark(4)!.focus();
    for (let n = 0; n < 2; n++) {
      renderActivity(doc, fixture("activity"), NOW);
      expect($(doc, "#agents-now > .light").indexOf(doc.activeElement!)).toBe(4);
      expect(stops(doc, "agents-now")).toEqual([doc.activeElement]);
    }
    // The stop without focus is kept too.
    (doc.activeElement as HTMLElement).blur();
    mark(2)!.setAttribute("tabindex", "0");
    mark(4)!.setAttribute("tabindex", "-1");
    renderActivity(doc, fixture("activity"), NOW);
    expect(stops(doc, "agents-now")).toEqual([mark(2)]);
    expect(doc.activeElement).not.toBe(mark(2));
    // Fewer marks: the last.
    $(doc, "#dots > .dot")[7]!.setAttribute("tabindex", "0");
    ($(doc, "#dots > .dot")[7] as HTMLElement).focus();
    const snap = fixture("today");
    snap.items = snap.items.slice(0, 3);
    renderToday(doc, snap, NOW);
    expect(doc.activeElement).toBe($(doc, "#dots > .dot")[2]);
    expect(stops(doc, "dots")).toEqual([doc.activeElement]);
  });

  test("a second drawing replaces the nodes and still leaves one stop", async () => {
    const doc = await home();
    drawAll(doc);
    drawAll(doc);
    for (const id of SLOTS) expect(stops(doc, id), id).toHaveLength(1);
    // Fewer marks the second time (a shorter feed): still one.
    const snap = fixture("today");
    snap.items = snap.items.slice(0, 2);
    renderToday(doc, snap, NOW);
    expect(stops(doc, "dots")).toEqual([$(doc, "#dots > .dot")[0]]);
  });

  test("a redraw of another feed does not disturb a slot's stop", async () => {
    const doc = await home();
    drawAll(doc);
    const week = $(doc, "#agents-now > .light");
    week[0]!.setAttribute("tabindex", "-1");
    week[3]!.setAttribute("tabindex", "0");
    renderToday(doc, fixture("today"), NOW);
    expect(stops(doc, "agents-now")).toEqual([week[3]]);
  });

  test("a slot that has nothing stays hidden and has no stop; a late feed fills and settles its slots", async () => {
    const doc = await home();
    renderToday(doc, fixture("today"), NOW);
    expect(stops(doc, "lights")).toEqual([]);
    expect(stops(doc, "dots")).toHaveLength(1);
    renderSystems(doc, fixture("systems"), NOW);
    expect(stops(doc, "lights")).toHaveLength(1);
  });

  test("every mark has a name or its text", async () => {
    const doc = await home();
    drawAll(doc);
    for (const m of $(doc, `[data-row] :is(${MARKS})`)) {
      // A mark with an aria-label is named by it; a rail or the notebook, by its text.
      if (m.hasAttribute("aria-label")) expect(m.getAttribute("aria-label")!.trim(), m.className).not.toBe("");
      else expect(m.textContent!.trim(), m.className).not.toBe("");
    }
  });
});

describe("a count the contract does not allow is never drawn", () => {
  // The oracle is the contract (schema.json: every count is an integer from 0): a negative or huge number is not a reading.
  const text = (doc: Document, id: string) => doc.getElementById(id)!.textContent ?? "";

  test.each([-1, 100_001, 1.5])("incidents open %s: nothing is drawn, no lamp, no sum", async (open) => {
    const doc = await home();
    const snap = fixture("incidents");
    snap.open = open;
    renderIncidents(doc, snap, NOW);
    expect(doc.getElementById("incidents")!.hidden).toBe(true);
    expect(text(doc, "incidents")).not.toContain(`${open} open`);
  });

  test("incidents closed -1: nothing is drawn", async () => {
    const doc = await home();
    const snap = fixture("incidents");
    snap.closed = -1;
    renderIncidents(doc, snap, NOW);
    expect(doc.getElementById("incidents")!.hidden).toBe(true);
  });

  test("now.total -2 with roles: no figure, no lights, no '-2'", async () => {
    const doc = await home();
    const snap = fixture("activity");
    snap.now.total = -2;
    renderActivity(doc, snap, NOW);
    expect($(doc, "#agents-now > .light")).toHaveLength(0);
    expect($(doc, "#agents-now .figure")).toHaveLength(0);
    expect(text(doc, "agents-now")).not.toContain("-2");
    expect(doc.getElementById("agents-asof")!.textContent).not.toContain("agents working");
  });

  test("an hour with peak -3 is not a window", async () => {
    const doc = await home();
    const snap = fixture("activity");
    snap.hours.push({ at: "2026-12-20T16:00:00Z", peak: -3 });
    renderActivity(doc, snap, NOW);
    const cells = $(doc, "#agents-hours > .cell");
    expect(cells).toHaveLength(2);
    expect(cells.map((c) => c.getAttribute("aria-label")).join()).not.toContain("-3");
  });

  test.each([
    [{ value: -1, of: 5 }, "a negative value"],
    [{ value: 7, of: -5 }, "a negative whole"],
    [{ value: 7, of: "8" }, "a whole that isn't a number"],
    [{ value: 100_001 }, "a value past the contract's cap"],
  ] as [Json, string][])("a light with %o (%s) is skipped", async (bad) => {
    const doc = await home();
    const snap = fixture("systems");
    Object.assign(snap.lights[0], bad);
    if (!("of" in bad)) delete snap.lights[0].of;
    renderSystems(doc, snap, NOW);
    const lights = $(doc, "#lights > .light");
    expect(lights).toHaveLength(snap.lights.length - 1);
    expect(lights.map((l) => l.getAttribute("aria-label"))).not.toContain(expect.stringContaining("Goldentooth nodes ready"));
  });
});

describe("an incident whose closing time is garbled", () => {
  test.each(["soon", 0, true, { at: "x" }, "2026-13-45T00:00:00Z"])("closed %o: unreadable, after the open one, no lamp, no duration", async (closed) => {
    const doc = await home();
    const snap = fixture("incidents");
    snap.items[0].closed = closed; // the Dec 19 incident; the Dec 21 one is open
    renderIncidents(doc, snap, NOW);
    const cells = $(doc, "#incidents > .cell");
    expect(cells.map((c) => c.querySelector(".ln-st")!.textContent)).toEqual(["open", "unreadable"]);
    const bad = cells[1]!;
    expect(bad.hasAttribute("data-unreadable")).toBe(true);
    expect(bad.getAttribute("data-level")).not.toBe("4"); // the amber lamp is level 4 (home-agents.css)
    expect(bad.querySelector(".ln-when")!.textContent).toBe("opened Dec 18 22:12, closing time unreadable");
    expect(cardOf(doc, bad)).toBe("incident 2026-12-19-flux-stuck: unreadable · the Goldentooth Works · opened Dec 18 22:12, closing time unreadable");
  });

  test("closed null is open, as absent is", async () => {
    const doc = await home();
    const snap = fixture("incidents");
    snap.items[1].closed = null;
    renderIncidents(doc, snap, NOW);
    expect($(doc, "#incidents > .cell .ln-st").map((c) => c.textContent)).toEqual(["open", "closed"]);
  });

  test("the stylesheet draws no lamp for an unreadable one", () => {
    const css = readFileSync(new URL("../../../../packages/ui/src/styles/home-agents.css", import.meta.url), "utf8");
    expect(css).toMatch(/#incidents > \.cell\[data-unreadable\] \.ln-st::before \{\s*content: none;/);
  });
});
