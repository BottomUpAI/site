// Home in the chart room (LOOK=chart): the scene first, his name once as the page's heading, his words as he wrote them,
// the same bands in the same order, and nothing visible of ours but the scene's words, the lamp's two and the bands' words.
// (home.test.ts holds the page as it is without the switch; this holds it with.)
import { fileURLToPath } from "node:url";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { Window } from "happy-dom";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { loadDays } from "@bottomuplabs/ui/days";
import { loadEntries } from "@bottomuplabs/ui/timeline/load";
import Home from "../../src/components/Home.astro";
import { latestLine } from "../../src/lib/lines";

const LINES = fileURLToPath(new URL("../fixtures/lines", import.meta.url));
const TIMELINE = fileURLToPath(new URL("../fixtures/timeline", import.meta.url));
const DAYS = fileURLToPath(new URL("../../../blog/tests/fixtures/days", import.meta.url));
const PUBLIC_THINGS = fileURLToPath(new URL("../fixtures/public-things.json", import.meta.url));

let before: { look?: string | undefined; things?: string | undefined };
beforeAll(() => {
  before = { look: process.env["LOOK"], things: process.env["PUBLIC_THINGS"] };
  process.env["LOOK"] = "chart";
  process.env["PUBLIC_THINGS"] = PUBLIC_THINGS;
  // The stage is compiled in only when the build says LOOK=chart; the unit run is not that build, so say it here.
  vi.stubGlobal("__CHART__", true);
});
afterAll(() => {
  vi.unstubAllGlobals();
  for (const [k, v] of [["LOOK", before.look], ["PUBLIC_THINGS", before.things]] as const) v === undefined ? delete process.env[k] : (process.env[k] = v);
});

async function render(withIntro = true): Promise<Document> {
  const { days, index } = loadDays(DAYS);
  const html = await (await AstroContainer.create()).renderToString(Home, {
    props: { name: "Nathan Douglas", focus: "A focus, as he wrote it", line: latestLine(LINES), days, index, entries: loadEntries({ dir: TIMELINE, his: `${TIMELINE}/his` }), month: "2026-12" },
    slots: withIntro ? { intro: "<p>Hi! I'm Nate.</p>" } : {},
  });
  const w = new Window();
  w.document.body.innerHTML = `<main>${html}</main>`;
  return w.document as unknown as Document;
}

describe("home with the chart room", () => {
  test("one heading, his name; the scene comes first; his intro and his line follow", async () => {
    const doc = await render();
    expect([...doc.querySelectorAll("h1")].map((h) => h.textContent!.replace(/\s+/g, " ").trim())).toEqual(["Nathan Douglas"]);
    expect(doc.querySelector("h1")!.closest("#scene")).not.toBeNull();
    const order = [...doc.querySelectorAll("main > section#scene, main > #intro, main > #line")].map((n) => n.id);
    expect(order).toEqual(["scene", "intro", "line"]);
    expect(doc.querySelector("#intro")!.textContent).toContain("Hi! I'm Nate.");
  });
  test("the bands keep their words and their order; the builds band is Akmon's, in a ◆ turn", async () => {
    const doc = await render();
    expect([...doc.querySelectorAll(".band > .band-word")].map((w) => w.textContent)).toEqual(["today", "days", "timeline", "builds", "council", "systems", "incidents"]);
    const builds = doc.querySelector('.band[data-band="builds"]')!;
    expect(builds.querySelector('.turn[data-voice="agent"][data-by="Akmon"]')).not.toBeNull();
    expect(builds.querySelector(".vh")!.textContent).toMatch(/Akmon, an agent/);
    expect(builds.querySelector("a.band-word")!.getAttribute("href")).toBe("/builds/");
  });
  test("without an intro the page is the scene and the bands", async () => {
    const doc = await render(false);
    expect(doc.querySelector("#intro")).toBeNull();
    expect(doc.querySelector("#scene")).not.toBeNull();
  });
});
