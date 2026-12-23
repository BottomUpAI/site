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
import { hideStaleLine, https, load, renderActivity, renderCouncil, renderIncidents, renderSystems, renderToday } from "../../src/scripts/render";

const LINES = fileURLToPath(new URL("../fixtures/lines", import.meta.url));
const TIMELINE = fileURLToPath(new URL("../fixtures/timeline", import.meta.url));
const DAYS = fileURLToPath(new URL("../../../blog/tests/fixtures/days", import.meta.url));
const GOOD = new URL("../../../../packages/ui/tests/live/fixtures/good/", import.meta.url);

/** 09:10 in New York on Dec 21, five minutes after the fixtures' snapshots. */
const NOW = new Date("2026-12-21T14:10:00Z");

type Json = Record<string, any>;
const fixture = (feed: string): Json => JSON.parse(readFileSync(new URL(`${feed}.json`, GOOD), "utf8"));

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
    council.today[0].summary = evil;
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
    expect(turns).toHaveLength(5);
    // The fixture: passed, none, none, sent back then passed, held.
    expect(turns.map((t) => [...t.querySelectorAll(".check-mark")].map((b) => b.getAttribute("aria-label")))).toEqual([["passed"], [], [], ["sent back, then passed"], ["held"]]);
    const marks = $(doc, "#council-today .check-mark");
    expect(marks.map((b) => b.getAttribute("data-check"))).toEqual(VALUES);
    for (const b of marks) {
      expect(b.getAttribute("role")).toBe("img");
      // Not the row's stop: the slot's first rail is.
      expect(b.getAttribute("tabindex")).toBe("-1");
      expect(b.textContent).toBe("");
      expect(b.closest(".said")).not.toBeNull();
    }
    // The summary text is untouched.
    expect(turns[0]!.querySelector(".said p")!.textContent).toBe("Checked the backups and closed one stale alert.");
  });

  test("live path: no check, no mark; a value that isn't one of the three draws no mark but keeps the turn", async () => {
    const doc = await home();
    const snap = fixture("council");
    for (const turn of snap.today) delete turn.check;
    renderCouncil(doc, snap, NOW);
    expect($(doc, "#council-today > .turn")).toHaveLength(5);
    expect($(doc, "#council-today .check-mark")).toHaveLength(0);

    for (const bad of ["approved", null, "Passed", 1, ["held"]]) {
      const doc2 = await home();
      const snap2 = fixture("council");
      snap2.today[0].check = bad;
      renderCouncil(doc2, snap2, NOW);
      expect($(doc2, "#council-today > .turn"), String(bad)).toHaveLength(5);
      expect($(doc2, "#council-today > .turn:first-child .check-mark"), String(bad)).toHaveLength(0);
    }
  });

  test("live path: a stale snapshot keeps data-stale on the turn, with its mark", async () => {
    const doc = await home();
    renderCouncil(doc, fixture("council"), new Date("2026-12-21T14:30:00Z"));
    const turns = $(doc, "#council-today > .turn");
    expect(turns.every((t) => t.hasAttribute("data-stale"))).toBe(true);
    expect($(doc, "#council-today .check-mark")).toHaveLength(3);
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
    // Two Workshop turns in a row.
    snap.today.splice(2, 0, { at: "2026-12-21T12:50:00Z", by: "the Workshop", summary: "Opened the next PR." });
    renderCouncil(doc, snap, NOW);
    const turns = $(doc, "#council-today > .turn");
    expect(turns.map((t) => t.getAttribute("data-voice"))).toEqual(Array(6).fill("agent"));
    expect(turns.map((t) => t.getAttribute("data-by"))).toEqual(["the Castellan", "the Workshop", "the Workshop", "the Night's Watch", "the Workshop", "the Library"]);
    expect(turns.map((t) => t.hasAttribute("data-continues"))).toEqual([false, false, true, false, false, false]);
    expect(turns.map((t) => t.querySelector(".rail .label")!.textContent)).toEqual([
      "◆ THE CASTELLAN",
      "◆ THE WORKSHOP",
      "◆ THE WORKSHOP",
      "◆ THE NIGHT'S WATCH",
      "◆ THE WORKSHOP",
      "◆ THE LIBRARY",
    ]);
    const first = turns[0]!;
    expect(cardOf(doc, first.querySelector(".rail")!)).toBe("the Castellan · 04:10");
    expect(first.querySelector(".said")!.textContent).toBe("Checked the backups and closed one stale alert.");
  });

  test("only today's actions are turns", async () => {
    const doc = await home();
    const snap = fixture("council");
    snap.today[0].at = "2026-12-21T04:00:00Z"; // 23:00 on Dec 20 in New York
    renderCouncil(doc, snap, NOW);
    expect($(doc, "#council-today > .turn")).toHaveLength(4);
  });

  test("week row has 7 cells and month row 31, missing days are zero", async () => {
    const doc = await home();
    renderCouncil(doc, fixture("council"), NOW);
    const week = $(doc, "#council-week > .cell");
    const month = $(doc, "#council-month > .cell");
    expect(week).toHaveLength(7);
    expect(month).toHaveLength(31);
    // Newest first, as the grid's weeks are.
    expect(week.map((c) => c.getAttribute("aria-label"))).toEqual([
      "Dec 21: 3 council actions",
      "Dec 20: 0 council actions",
      "Dec 19: 4 council actions",
      "Dec 18: 0 council actions",
      "Dec 17: 0 council actions",
      "Dec 16: 0 council actions",
      "Dec 15: 0 council actions",
    ]);
    expect(week.map((c) => c.getAttribute("data-level"))).toEqual(["3", "0", "4", "0", "0", "0", "0"]);
    expect(cardOf(doc, week[2]!)).toBe("4 council actions (the Castellan 2, the Workshop 2) · office runner · Dec 19");
    expect(month.at(-1)!.getAttribute("aria-label")).toBe("Nov 21: 0 council actions");
    expect(month.filter((c) => c.getAttribute("data-level") !== "0")).toHaveLength(2);
  });
});

describe("activity", () => {
  const ids = ["agents-now", "agents-hours", "agents-days", "queue"];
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

  test("now goes stale at its own time and takes the hours and the current day with it (the Mac is asleep)", async () => {
    const doc = await home();
    const snap = fixture("activity");
    snap.now.at = "2026-12-21T13:49:59Z"; // 20 minutes and a second before NOW
    snap.days = ["2026-12-19", "2026-12-20", "2026-12-21"].map((date) => ({ date, runs: 2, peak: 1, roles: { session: 2 } }));
    renderActivity(doc, snap, NOW);
    const lights = $(doc, "#agents-now > .light");
    expect(lights).toHaveLength(5);
    expect(lights.every((l) => l.hasAttribute("data-stale"))).toBe(true);
    expect(cardOf(doc, lights[0]!)).toBe("the Castellan: 1 working · agent counter · Dec 21 08:49");
    expect(faded(doc, "agents-hours")).toEqual([true]);
    // Newest first: only the current day; the older ones are fixed.
    expect(faded(doc, "agents-days")).toEqual([true, false, false]);
    expect(faded(doc, "queue")).toEqual([false, false, false]);
    snap.now.at = "2026-12-21T13:50:00Z";
    renderActivity(doc, snap, NOW);
    for (const id of ids) expect(faded(doc, id), id).not.toContain(true);
  });

  test("with no now, the hours and the current day are stale and the older days are not", async () => {
    const doc = await home();
    const snap = fixture("activity");
    delete snap.now;
    snap.days.unshift({ date: "2026-12-20", runs: 2, peak: 1, roles: {} });
    renderActivity(doc, snap, NOW);
    expect(faded(doc, "agents-hours")).toEqual([true]);
    expect(faded(doc, "agents-days")).toEqual([true, false]);
    // Without a report's time, no hour is known to be after it.
    expect(cardOf(doc, $(doc, "#agents-hours > .cell")[0]!)).toBe("2 at once · council agents · Dec 20 10:00");
  });

  test("days are New York's: once the Mac reports after midnight there, the day just over is fixed", async () => {
    const doc = await home();
    const snap = fixture("activity");
    snap.at = "2026-12-22T05:28:00Z";
    snap.now.at = "2026-12-22T05:05:00Z"; // 00:05 on Dec 22 in New York, then silence
    snap.days.push({ date: "2026-12-22", runs: 0, peak: 0, roles: {} });
    renderActivity(doc, snap, new Date("2026-12-22T05:30:00Z"));
    expect(faded(doc, "agents-days")).toEqual([true, false]);
  });

  test("a Mac asleep since 22:00: at 08:00 yesterday and the current day are stale, the day before is not", async () => {
    const doc = await home();
    const snap = fixture("activity");
    snap.at = "2026-12-21T12:58:00Z";
    snap.now.at = "2026-12-21T03:00:00Z"; // 22:00 on Dec 20 in New York, though Dec 21 in UTC
    snap.days = ["2026-12-19", "2026-12-20", "2026-12-21"].map((date) => ({ date, runs: 2, peak: 1, roles: {} }));
    renderActivity(doc, snap, new Date("2026-12-21T13:00:00Z"));
    expect(names($(doc, "#agents-days > .cell"))).toEqual(["Dec 21: 2 agents", "Dec 20: 2 agents", "Dec 19: 2 agents"]);
    expect(faded(doc, "agents-days")).toEqual([true, true, false]);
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

  test("today's day cell is hatched when the feed marks it partial or now.missing is there; older days are not", async () => {
    const doc = await home();
    const snap = fixture("activity");
    snap.days = ["2026-12-19", "2026-12-20", "2026-12-21"].map((date) => ({ date, runs: 2, peak: 1, roles: {} }));
    const marks = () => $(doc, "#agents-days > .cell").map((c) => c.hasAttribute("data-unreported"));
    renderActivity(doc, snap, NOW);
    expect(marks()).toEqual([false, false, false]);
    snap.now.missing = ["the laptop"];
    renderActivity(doc, snap, NOW);
    expect(marks()).toEqual([true, false, false]); // newest first
    snap.now.missing = [];
    renderActivity(doc, snap, NOW);
    expect(marks()).toEqual([true, false, false]);
    delete snap.now.missing;
    // Most of the history is partial for good: an older day says so in words, unhatched.
    snap.days[0].partial = true;
    renderActivity(doc, snap, NOW);
    expect(marks()).toEqual([false, false, false]);
    expect(cardOf(doc, $(doc, "#agents-days > .cell")[2]!)).toContain("not fully counted");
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
    expect(faded(doc, "agents-hours")).toEqual([true]);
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
    snap.days = ["2026-12-20", "2026-12-21"].map((date) => ({ date, runs: 2, peak: 1, roles: {} }));
    renderActivity(doc, snap, NOW); // 70 minutes after now.at: stale
    expect(names($(doc, "#agents-hours > .cell"))).toEqual(["08:00: not reported yet", "06:00: 4 at once"]);
    expect(faded(doc, "agents-days")).toEqual([true, false]);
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
    expect(faded(doc, "agents-hours")).toEqual([true, true, true, true]);
  });

  test("an old feed is stale throughout, and the queue at its own time", async () => {
    const doc = await home();
    const snap = fixture("activity");
    snap.queue.at = "2026-12-21T15:55:00Z";
    renderActivity(doc, snap, new Date("2026-12-21T16:05:00Z"));
    for (const id of ["agents-now", "agents-hours", "agents-days"]) expect($(doc, `#${id} > .light, #${id} > .cell`).every((el) => el.hasAttribute("data-stale")), id).toBe(true);
    expect($(doc, "#queue > [data-stale]")).toHaveLength(0);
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

  test("days: a cell each, newest first, shaded by the most at once; a missing day isn't drawn as zero", async () => {
    const doc = await home();
    const snap = fixture("activity");
    snap.days = [
      { date: "2026-12-18", runs: 1, peak: 1, roles: { session: 1 }, partial: true },
      { date: "2026-12-20", runs: 0, peak: 0, roles: {}, partial: false },
      { date: "2026-12-21", runs: 58, peak: 9, roles: { building: 30, session: 6 } },
    ];
    renderActivity(doc, snap, NOW);
    const cells = $(doc, "#agents-days > .cell");
    expect(names(cells)).toEqual(["Dec 21: 58 agents", "Dec 20: 0 agents", "Dec 18: 1 agent"]);
    expect(levels(cells)).toEqual(["4", "0", "1"]);
    expect(cells.map((c) => cardOf(doc, c))).toEqual([
      "58 agents, 9 at once (session 6, building 30) · Dec 21",
      "0 agents, 0 at once · Dec 20",
      "1 agent, 1 at once (session 1) · Dec 18 · not fully counted",
    ]);
  });

  test("queue: open, held and finished, by office", async () => {
    const doc = await home();
    const snap = fixture("activity");
    snap.queue.offices["the Workshop"] = { open: 5, held: 0, finished: 3 };
    renderActivity(doc, snap, NOW);
    const cells = $(doc, "#queue > .cell");
    expect(names(cells)).toEqual(["open: 186", "held: 71", "finished: 6"]);
    expect(levels(cells)).toEqual(["4", "2", "1"]);
    expect(cells.map((c) => cardOf(doc, c))).toEqual(["open: 186 (the Castellan 61, the Workshop 5)", "held: 71 (the Castellan 24)", "finished: 6 (the Castellan 3, the Workshop 3)"]);
  });

  test("a missing or malformed now or queue leaves its slot hidden and draws the rest", async () => {
    for (const [key, id] of [["now", "agents-now"], ["queue", "queue"]] as const) {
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
    snap.days[0].roles = { [evil]: 4, loop: 2 };
    snap.queue.offices = { [evil]: { open: 1, held: 1, finished: 1 } };
    renderActivity(doc, snap, NOW);
    expect(names($(doc, "#agents-now > .light"))).toEqual(["loop: 1 working"]);
    expect(cardOf(doc, $(doc, "#agents-days > .cell")[0]!)).toBe("58 agents, 9 at once (loop 2) · Dec 21 · not fully counted");
    expect(cardOf(doc, $(doc, "#queue > .cell")[0]!)).toBe("open: 186");
    expect(doc.body.innerHTML).not.toContain("onerror");

    snap.now.roles = { [evil]: 5 };
    renderActivity(doc, snap, NOW);
    expect(doc.getElementById("agents-now")!.hidden).toBe(true);
  });

  test("a malformed hour or day is skipped", async () => {
    const doc = await home();
    const snap = fixture("activity");
    snap.hours.push({ at: "noon", peak: 1 }, { at: snap.at, peak: "4" }, null);
    snap.days.push({ date: "yesterday", runs: 1, peak: 1, roles: {} }, { date: "2026-12-20", runs: 1.5, peak: 1, roles: {} }, 7);
    renderActivity(doc, snap, NOW);
    expect($(doc, "#agents-hours > .cell")).toHaveLength(1);
    expect($(doc, "#agents-days > .cell")).toHaveLength(1);
  });
});

describe("systems", () => {
  test("light with spark draws an svg polyline with one point per sample", async () => {
    const doc = await home();
    const snap = fixture("systems");
    renderSystems(doc, snap, NOW);
    const svgs = $(doc, "#lights > svg.spark");
    expect(svgs).toHaveLength(2);
    const points = svgs.map((s) => s.querySelector("polyline")!.getAttribute("points")!.split(" "));
    expect(points.map((p) => p.length)).toEqual([5, 4]);
    for (const p of points.flat()) expect(p).toMatch(/^\d+(\.\d)?,\d+(\.\d)?$/);
    // The spark follows its light (after the light's card).
    expect(svgs[0]!.previousElementSibling!.previousElementSibling!.getAttribute("aria-label")).toBe("Goldentooth nodes ready: 7 of 8");
    expect(svgs[0]!.getAttribute("aria-hidden")).toBe("true");
  });

  test("a spark with a non-number draws nothing, and an unknown light is skipped", async () => {
    const doc = await home();
    const snap = fixture("systems");
    snap.lights[0].spark = [1, "2", 3];
    snap.lights.push({ id: "elsewhere", value: 1, state: "ok", at: snap.at, source: "x" });
    renderSystems(doc, snap, NOW);
    expect($(doc, "#lights > svg.spark")).toHaveLength(1);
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
    expect(cells.map((c) => c.tagName)).toEqual(["A", "SPAN"]);
    expect(cells[0]!.getAttribute("href")).toBe(snap.items[0].postmortem);
    expect($(doc, "#incidents a")).toHaveLength(1);
    expect(cardOf(doc, cells[0]!)).toBe("incident 2026-12-19-flux-stuck: closed · the Goldentooth Works · opened Dec 18 22:12, closed Dec 19 10:40");
    expect(cardOf(doc, cells[1]!)).toBe("incident 2026-12-21-mirror-late: open · the Castellan · opened 03:30");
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
    expect(await load("today", hung, 20)).toBeUndefined();
    expect(await load("today", (async () => Promise.reject(new TypeError("Failed to fetch"))) as unknown as typeof fetch)).toBeUndefined();
    for (const spy of logs) expect(spy).not.toHaveBeenCalled();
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
  const SLOTS = ["dots", "cards", "notebook", "agents-now", "agents-hours", "agents-days", "queue", "council-week", "council-month", "council-today", "lights", "incidents"];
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
    expect(order.map((m) => (m.classList.contains("rail") ? "rail" : "check"))).toEqual(["rail", "check", "rail", "rail", "rail", "check", "rail", "check"]);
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
    const mark = (i: number) => $(doc, "#council-week > .cell")[i] as HTMLElement;
    mark(0)!.setAttribute("tabindex", "-1");
    mark(4)!.setAttribute("tabindex", "0");
    mark(4)!.focus();
    for (let n = 0; n < 2; n++) {
      renderCouncil(doc, fixture("council"), NOW);
      expect($(doc, "#council-week > .cell").indexOf(doc.activeElement!)).toBe(4);
      expect(stops(doc, "council-week")).toEqual([doc.activeElement]);
    }
    // The stop without focus is kept too.
    (doc.activeElement as HTMLElement).blur();
    mark(2)!.setAttribute("tabindex", "0");
    mark(4)!.setAttribute("tabindex", "-1");
    renderCouncil(doc, fixture("council"), NOW);
    expect(stops(doc, "council-week")).toEqual([mark(2)]);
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
    const week = $(doc, "#council-week > .cell");
    week[0]!.setAttribute("tabindex", "-1");
    week[3]!.setAttribute("tabindex", "0");
    renderToday(doc, fixture("today"), NOW);
    expect(stops(doc, "council-week")).toEqual([week[3]]);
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
