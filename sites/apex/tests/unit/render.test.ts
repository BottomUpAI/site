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
import { hideStaleLine, https, load, renderCouncil, renderIncidents, renderSystems, renderToday } from "../../src/scripts/render";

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
    expect(doc.querySelector("img, script")).toBeNull();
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
      expect(b.getAttribute("tabindex")).toBe("0");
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
