// Home's ship (HomeScene.astro, src/scripts/scene.ts): the clock paints the sky and the plaque, the feeds paint the hands,
// the lanterns, the wake and the squall. A fixed clock; times are New York times; the fixtures are the live contract's.
import { readFileSync } from "node:fs";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { Window } from "happy-dom";
import { describe, expect, test } from "vitest";
import HomeScene from "../../src/components/HomeScene.astro";
import { paintFeeds, paintSky, renderWake } from "../../src/scripts/scene";

const GOOD = new URL("../../../../packages/ui/tests/live/fixtures/good/", import.meta.url);
const fixture = (feed: string): Record<string, any> => JSON.parse(readFileSync(new URL(`${feed}.json`, GOOD), "utf8"));
const NOW = new Date("2026-12-21T14:10:00Z"); // 09:10 in New York

async function scene(): Promise<Document> {
  const html = await (await AstroContainer.create()).renderToString(HomeScene, { props: { name: "Nathan Douglas", focus: "A focus, as he wrote it" } });
  const w = new Window();
  w.document.body.innerHTML = html;
  (globalThis as any).document = w.document; // scene.ts makes SVG nodes through the global document
  return w.document as unknown as Document;
}
const hours = (doc: Document) => [...doc.querySelectorAll("#wake-svg .wk-col")];
const bubbles = (doc: Document) => doc.querySelectorAll("#wake-svg circle").length;

describe("the markup", () => {
  test("his name and his focus, as he wrote them; one h1", async () => {
    const doc = await scene();
    expect(doc.querySelectorAll("h1").length).toBe(1);
    expect(doc.querySelector("h1")!.textContent!.replace(/\s+/g, " ").trim()).toBe("Nathan Douglas");
    expect(doc.querySelector(".scene-focus")!.textContent).toBe("A focus, as he wrote it");
  });
  test("the drawing is hidden from a screen reader; the plaque waits for its script; the wake keeps its room", async () => {
    const doc = await scene();
    expect(doc.querySelector("svg.scene-art")!.getAttribute("aria-hidden")).toBe("true");
    expect((doc.getElementById("scene-plaque") as HTMLElement).hidden).toBe(true);
    expect((doc.getElementById("scene-wake") as HTMLElement).hidden).toBe(false);
  });
  test("no activity feed: the wake keeps its room and says it is not reported", async () => {
    const doc = await scene();
    paintFeeds(doc, {}, NOW);
    expect((doc.getElementById("scene-wake") as HTMLElement).hidden).toBe(false);
    expect(doc.getElementById("wake-read")!.textContent).toBe("The wake is not reported.");
    expect(doc.getElementById("wake-svg")!.hasAttribute("role")).toBe(false);
  });
});

describe("the scene's words", () => {
  test("before any script: the eyebrow, his name and his focus, and one line in <noscript> that says the wake needs script (it states no reading), and nothing else", async () => {
    const doc = await scene();
    const text = [...doc.querySelectorAll("#scene .scene-title, #scene .scene-plaque, #scene .wake-read, #scene .scene-note")].map((n) => n.textContent!.replace(/\s+/g, " ").trim()).join("|");
    expect(text).toBe("Under way Nathan Douglas A focus, as he wrote it||The wake is drawn by script: it needs JavaScript to show.|");
  });
  test("after the clock and the feeds: the watch, the date, the bells, the moon, a count, an hour: words from the clock or a feed", async () => {
    const doc = await scene();
    paintSky(doc, NOW);
    const act = fixture("activity");
    act.hours = [{ at: "2026-12-21T12:00:00Z", peak: 2 }, { at: "2026-12-21T13:00:00Z", peak: 5 }];
    paintFeeds(doc, { activity: act, incidents: fixture("incidents") }, NOW);
    const text = (id: string) => doc.getElementById(id)!.textContent!;
    expect(text("scene-plaque")).toMatch(/^Forenoon watchMon Dec 21 · 09:10 ETtwo bells$/);
    expect(text("scene-note")).toMatch(/^Moon \d+% lit · (No incident open|\d+ incidents? open: a squall to windward)$/);
    expect(text("wake-read")).toMatch(/^The last 2 hours, Eastern\./);
  });
});

describe("the clock", () => {
  test("the sky, the plaque, the bells", async () => {
    const doc = await scene();
    paintSky(doc, NOW);
    expect(doc.getElementById("scene-watch")!.textContent).toBe("Forenoon watch");
    expect(doc.getElementById("scene-clock")!.textContent).toBe("Mon Dec 21 · 09:10 ET");
    expect(doc.getElementById("scene-bells")!.textContent).toBe("two bells");
    expect(doc.getElementById("scene")!.style.getPropertyValue("--sky-top")).toMatch(/^#[0-9a-f]{6}$/);
    expect(doc.getElementById("scene-note")!.textContent).toMatch(/^Moon \d+% lit$/);
  });
  test("stars by night, none by day", async () => {
    const doc = await scene();
    paintSky(doc, new Date("2026-12-22T06:00:00Z"));
    expect(Number(doc.getElementById("scene")!.style.getPropertyValue("--stars"))).toBeGreaterThan(0.9);
    paintSky(doc, NOW);
    expect(Number(doc.getElementById("scene")!.style.getPropertyValue("--stars"))).toBe(0);
  });
});

describe("the feeds", () => {
  test("the wake: a column for each hour, a bubble for each agent (up to twenty), the lamps for the day's entries", async () => {
    const doc = await scene();
    const act = fixture("activity");
    act.hours = [{ at: "2026-12-21T12:00:00Z", peak: 2 }, { at: "2026-12-21T13:00:00Z", peak: 30 }, { at: "2026-12-21T14:00:00Z", peak: 0 }];
    renderWake(doc, act, NOW, fixture("council"));
    expect(hours(doc).length).toBe(3);
    expect(bubbles(doc)).toBe(2 + 20);
    expect((doc.getElementById("scene-wake") as HTMLElement).hidden).toBe(false);
    expect(doc.getElementById("wake-read")!.textContent).toMatch(/Press the water to read an hour/);
  });
  test("an hour that began after the last count is hatched and says so, never a zero", async () => {
    const doc = await scene();
    const act = fixture("activity");
    act.now.at = "2026-12-21T13:30:00Z";
    act.hours = [{ at: "2026-12-21T12:00:00Z", peak: 3 }, { at: "2026-12-21T13:00:00Z", peak: 4 }, { at: "2026-12-21T14:00:00Z", peak: 9 }];
    renderWake(doc, act, NOW, undefined);
    expect(bubbles(doc)).toBe(3 + 4);
    const last = hours(doc)[2]!;
    expect(last.querySelector("rect[fill='url(#wk-hatch)']")).not.toBeNull();
    const svg = doc.getElementById("wake-svg") as unknown as SVGElement & { onkeydown: (e: any) => void };
    svg.onkeydown({ key: "End", preventDefault() {} });
    expect(doc.getElementById("wake-read")!.textContent).toMatch(/not reported yet/);
  });
  test("one hour alone is no wake", async () => {
    const doc = await scene();
    const act = fixture("activity");
    act.hours = [{ at: "2026-12-21T14:00:00Z", peak: 1 }];
    renderWake(doc, act, NOW, undefined);
    expect(doc.getElementById("wake-read")!.textContent).toBe("The wake is not reported.");
    expect(doc.querySelectorAll("#wake-svg .wk-col").length).toBe(0);
  });
  test("arrow keys read an hour; the text is the reading's, set as text", async () => {
    const doc = await scene();
    const act = fixture("activity");
    act.hours = [{ at: "2026-12-21T12:00:00Z", peak: 2 }, { at: "2026-12-21T13:00:00Z", peak: 5 }];
    renderWake(doc, act, NOW, undefined);
    const svg = doc.getElementById("wake-svg") as any;
    expect(svg.getAttribute("role")).toBe("slider");
    expect(svg.getAttribute("aria-valuenow")).toBe("1"); // starts at the latest hour
    svg.onkeydown({ key: "ArrowLeft", preventDefault() {} });
    expect(doc.getElementById("wake-read")!.textContent).toMatch(/2 at once/);
    expect(svg.getAttribute("aria-valuetext")).toMatch(/2 at once/);
    expect(svg.getAttribute("aria-valuenow")).toBe("0");
    svg.onkeydown({ key: "ArrowRight", preventDefault() {} });
    expect(doc.getElementById("wake-read")!.textContent).toMatch(/5 at once/);
    svg.onkeydown({ key: "Home", preventDefault() {} });
    // a redraw keeps the hour that was chosen
    renderWake(doc, act, NOW, undefined);
    expect(svg.getAttribute("aria-valuenow")).toBe("0");
    expect(doc.getElementById("wake-read")!.textContent).toMatch(/2 at once/);
  });
  test("hands: one for each agent at work, six at most, faded when the count is old", async () => {
    const doc = await scene();
    const act = fixture("activity");
    act.now = { at: "2026-12-21T14:05:00Z", total: 9, roles: {} };
    paintFeeds(doc, { activity: act }, NOW);
    expect(doc.querySelectorAll("#sc-hands use").length).toBe(6);
    expect(doc.getElementById("sc-hands")!.getAttribute("opacity")).toBe("1");
    paintFeeds(doc, { activity: act }, new Date("2026-12-21T16:00:00Z"));
    expect(doc.getElementById("sc-hands")!.getAttribute("opacity")).toBe("0.45");
    act.now = { at: "2026-12-21T14:05:00Z", total: 0, roles: {} };
    paintFeeds(doc, { activity: act }, NOW);
    expect(doc.querySelectorAll("#sc-hands use").length).toBe(0);
  });
  test("an old incident reading claims nothing", async () => {
    const doc = await scene();
    paintSky(doc, NOW);
    const inc = fixture("incidents");
    inc.open = 3;
    paintFeeds(doc, { incidents: inc }, new Date("2026-12-23T14:10:00Z"));
    expect(doc.getElementById("sc-squall")!.hasAttribute("hidden")).toBe(true);
    expect(doc.getElementById("scene-note")!.textContent).toMatch(/Incident reading is old/);
  });
  test("lanterns: only the day's own entries", async () => {
    const doc = await scene();
    const council = fixture("council");
    council.today = [
      { at: "2026-12-20T15:00:00Z", by: "the Castellan", summary: "Yesterday." },
      { at: "2026-12-21T12:00:00Z", by: "the Castellan", summary: "Today." },
    ];
    paintFeeds(doc, { council }, NOW);
    expect(doc.querySelectorAll("#sc-lanterns use").length).toBe(1);
  });
  test("an old activity reading says so in the caption", async () => {
    const doc = await scene();
    const act = fixture("activity");
    act.now.at = "2026-12-21T01:00:00Z";
    act.hours = [{ at: "2026-12-20T23:00:00Z", peak: 3 }, { at: "2026-12-21T00:00:00Z", peak: 4 }];
    renderWake(doc, act, NOW, undefined);
    expect(doc.getElementById("wake-read")!.textContent).toMatch(/^Old reading: the 2 hours up to /);
    expect(doc.getElementById("wake-read")!.textContent).toMatch(/Last count \d+ at work/);
  });
  test("a squall only while an incident is open; nothing from a feed that did not arrive", async () => {
    const doc = await scene();
    paintSky(doc, NOW);
    const inc = fixture("incidents");
    inc.open = 2;
    paintFeeds(doc, { incidents: inc }, NOW);
    expect(doc.getElementById("sc-squall")!.hasAttribute("hidden")).toBe(false);
    expect(doc.getElementById("scene-note")!.textContent).toMatch(/2 incidents open/);
    inc.open = 0;
    paintFeeds(doc, { incidents: inc }, NOW);
    expect(doc.getElementById("sc-squall")!.hasAttribute("hidden")).toBe(true);
    const before = doc.getElementById("scene-note")!.textContent;
    paintFeeds(doc, {}, NOW);
    expect(doc.getElementById("scene-note")!.textContent).toBe(before);
  });
});

describe("the drawing", () => {
  test("every gradient or pattern the art points at is defined", async () => {
    const doc = await scene();
    const html = doc.querySelector(".scene")!.innerHTML;
    for (const [, id] of html.matchAll(/url\(#([\w-]+)\)/g)) expect(html, `#${id}`).toContain(`id="${id}"`);
  });
  test("the tag on the window and the art's own words are fixed words, nothing from a feed", async () => {
    const doc = await scene();
    expect(doc.querySelector(".wake-tag")!.textContent!.replace(/\s+/g, " ").trim()).toBe("The wake agents at work, by hour");
    expect([...doc.querySelectorAll("svg.scene-art text")].map((t) => t.textContent)).toEqual(["SMALL COUNCIL"]);
  });
});
