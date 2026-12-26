// Home's stage (HomeStage.astro, src/scripts/scene.ts): the clock paints the sky and the watch's plaque, the feeds paint the plaques of the
// agents at work and the incident, and the wake. A fixed clock; times are New York times; the fixtures are the live contract's.
// startScene is not run here (it needs a browser): the stage's mover is undefined, so what these tests see is what a reader reads:
// the plaques' words and classes, the wake, and the markup's fixed words. What the puppet does is in tests/e2e/stage.spec.ts.
import { readFileSync } from "node:fs";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { Window } from "happy-dom";
import { describe, expect, test } from "vitest";
import HomeStage from "../../src/components/HomeStage.astro";
import { paintFeeds, paintSky, renderHands, renderWake, renderWeather } from "../../src/scripts/scene";

const GOOD = new URL("../../../../packages/ui/tests/live/fixtures/good/", import.meta.url);
const fixture = (feed: string): Record<string, any> => JSON.parse(readFileSync(new URL(`${feed}.json`, GOOD), "utf8"));
const NOW = new Date("2026-12-21T14:10:00Z"); // 09:10 in New York

async function scene(): Promise<Document> {
  const html = await (await AstroContainer.create()).renderToString(HomeStage, { props: { name: "Bottom-Up Labs" } });
  const w = new Window();
  w.document.body.innerHTML = html;
  (globalThis as any).document = w.document; // scene.ts makes SVG nodes through the global document
  return w.document as unknown as Document;
}
const hours = (doc: Document) => [...doc.querySelectorAll("#wake-svg .wk-col")];
const bubbles = (doc: Document) => doc.querySelectorAll("#wake-svg circle").length;
const text = (doc: Document, sel: string) => doc.querySelector(sel)!.textContent!.replace(/\s+/g, " ").trim();
const plaque = (doc: Document, id: string) => {
  const p = doc.getElementById(id)!;
  return { big: p.querySelector("b")!.textContent, small: p.querySelector("span")!.textContent, on: p.classList.contains("on"), old: p.classList.contains("old"), hot: p.classList.contains("hot") };
};

describe("the markup", () => {
  test("the site's name alone on the title board; one h1, in the stage", async () => {
    const doc = await scene();
    expect(doc.querySelectorAll("h1").length).toBe(1);
    expect(doc.querySelector("h1")!.id).toBe("name");
    expect(doc.querySelector("h1")!.textContent!.replace(/\s+/g, " ").trim()).toBe("Bottom-Up Labs");
    expect(doc.querySelector("h1")!.closest("#stage")).not.toBeNull();
    expect(doc.querySelector(".title")!.textContent!.trim()).toBe("Bottom-Up Labs");
    expect(doc.querySelector("section#scene")!.getAttribute("aria-labelledby")).toBe("name");
  });
  test("the painted set is hidden from a screen reader; every picture on it is decoration", async () => {
    const doc = await scene();
    expect(doc.querySelector(".set")!.getAttribute("aria-hidden")).toBe("true");
    expect(doc.querySelector(".skies")!.getAttribute("aria-hidden")).toBe("true");
    for (const img of doc.querySelectorAll("#stage img")) expect(img.getAttribute("alt"), img.getAttribute("src") ?? "").toBe("");
  });
  test("the frame: footlights and a valance, tiled; no crank, no sound, no controls: one small unworded pause button", async () => {
    const doc = await scene();
    expect(doc.querySelectorAll(".frame .tiles.f img").length).toBeGreaterThan(1);
    expect(doc.querySelectorAll(".frame .tiles.v img").length).toBeGreaterThan(1);
    const controls = [...doc.querySelectorAll("#scene button, #scene input, #scene select, #scene a, #scene audio, #scene video, #scene [role=button], #scene [tabindex]")];
    expect(controls.map((c) => c.id)).toEqual(["pause"]);
    const b = doc.getElementById("pause")!;
    expect(b.tagName).toBe("BUTTON");
    expect(b.getAttribute("type")).toBe("button");
    expect(b.getAttribute("aria-label")).toBe("Pause the stage");
    expect(b.getAttribute("aria-pressed")).toBe("false");
    expect(b.textContent!.trim()).toBe(""); // unworded: a drawn mark, no caption
  });
  test("the beast's pictures are not in the first request: a blank data: src, and the real ones held in data-srcset", async () => {
    const doc = await scene();
    const late = [...doc.querySelectorAll("#stage img[data-srcset]")];
    expect(late.length).toBeGreaterThan(5);
    for (const img of late) {
      expect(img.getAttribute("src"), img.id).toMatch(/^data:image\/gif;base64,/);
      expect(img.getAttribute("srcset")).toBeNull();
      expect(img.getAttribute("data-srcset")).toMatch(/\.webp \d+w, .*\.webp \d+w$/);
    }
    // nothing else on the set is held back, and the eyes (they come with him) are among the late ones
    expect(doc.querySelector("#b-eyes img")!.hasAttribute("data-srcset")).toBe(true);
    expect(doc.querySelector("#b-ship img")!.hasAttribute("data-srcset")).toBe(false);
    for (const img of doc.querySelectorAll("#stage img:not([data-srcset])")) expect(img.getAttribute("src"), img.className).not.toMatch(/^data:/);
  });
  test("none of the beast's boards names a picture in its src (the first request carries nothing of him)", async () => {
    const doc = await scene();
    const srcs = [...doc.querySelectorAll("#stage img")].map((i) => i.getAttribute("src") ?? "");
    const beast = srcs.filter((s) => /\/(head-|grip-|coil-|sailor-|eyes-pair|arm-|arm3-|churn-head)[\w-]*\.webp/.test(s));
    expect(beast).toEqual([]);
  });
  test("the plaques and the wake wait for their script; the pause button is the stage's only control", async () => {
    const doc = await scene();
    expect(doc.getElementById("plaques")!.tagName).toBe("UL");
    expect([...doc.querySelectorAll("#plaques > li")].map((l) => l.id)).toEqual(["scene-plaque", "p-work", "p-inc"]);
    for (const l of doc.querySelectorAll("#plaques > li")) {
      expect(l.classList.contains("on"), l.id).toBe(false);
      expect(l.textContent!.trim(), l.id).toBe("");
    }
    expect((doc.getElementById("scene-wake") as HTMLElement).hidden).toBe(false);
    expect(doc.getElementById("wake-svg")!.hasAttribute("role")).toBe(false);
  });
  test("no feed at all: the wake keeps its room and says it is not reported", async () => {
    const doc = await scene();
    paintFeeds(doc, {}, NOW);
    expect((doc.getElementById("scene-wake") as HTMLElement).hidden).toBe(false);
    expect(doc.getElementById("wake-read")!.textContent).toBe("The wake is not reported.");
    expect(doc.getElementById("wake-svg")!.hasAttribute("role")).toBe(false);
  });
  test("no feed: the brass window folds (class empty) and the not-reported plaques are drawn as empty frames (class none); a reading undoes both", async () => {
    const doc = await scene();
    paintFeeds(doc, {}, NOW);
    expect(doc.getElementById("scene-wake")!.classList.contains("empty")).toBe(true);
    expect(doc.getElementById("p-work")!.classList.contains("none")).toBe(true);
    expect(doc.getElementById("p-inc")!.classList.contains("none")).toBe(true);
    const act = fixture("activity");
    act.hours = [{ at: "2026-12-21T12:00:00Z", peak: 2 }, { at: "2026-12-21T13:00:00Z", peak: 3 }];
    paintFeeds(doc, { activity: act, incidents: fixture("incidents") }, NOW);
    expect(doc.getElementById("scene-wake")!.classList.contains("empty")).toBe(false);
    expect(doc.getElementById("p-work")!.classList.contains("none")).toBe(false);
    expect(doc.getElementById("p-inc")!.classList.contains("none")).toBe(false);
  });
});

describe("the page's words: no explaining captions", () => {
  test("before any script: the site's name and the wake's tag, and nothing else", async () => {
    const doc = await scene();
    const words = [...doc.querySelectorAll("#scene h1, #scene .title p, #scene .plaques, #scene .wake-tag, #scene .wake-read, #scene .moon-name, #scene button")].map((n) => n.textContent!.replace(/\s+/g, " ").trim()).join("|");
    expect(words).toBe("Bottom-Up Labs||||The wake|");
    // what was cut on purpose
    const all = doc.getElementById("scene")!.textContent!.replace(/\s+/g, " ");
    for (const gone of ["Under way", "squall", "windward", "last 24 hours", "One bubble is one agent", "Press the water", "agents at work, by hour", "needs JavaScript", "drawn by script"]) expect(all, gone).not.toContain(gone);
    expect(doc.querySelector(".scene-note, .scene-eyebrow, #scene-note, noscript")).toBeNull();
  });
  test("the wake's tag is the fixed words 'The wake'; the art's own words are none", async () => {
    const doc = await scene();
    expect(text(doc, ".wake-tag")).toBe("The wake");
    expect(doc.querySelector(".wake-tag")!.getAttribute("aria-hidden")).toBe("true");
    expect(doc.querySelectorAll("#stage text, #stage svg text").length).toBe(0);
  });
  test("after the clock and the feeds: the plaques say words from the clock or a feed; the moon's words are only in the hidden name", async () => {
    const doc = await scene();
    paintSky(doc, NOW);
    const act = fixture("activity");
    act.hours = [{ at: "2026-12-21T12:00:00Z", peak: 2 }, { at: "2026-12-21T13:00:00Z", peak: 5 }];
    paintFeeds(doc, { activity: act, incidents: fixture("incidents") }, NOW);
    expect(text(doc, "#scene-plaque")).toBe("09:10 ETForenoon watchMon Dec 21 · two bells");
    expect(plaque(doc, "p-work")).toMatchObject({ big: "5 at work", small: "Small Council" });
    expect(plaque(doc, "p-inc")).toMatchObject({ big: "1 incident open", small: "Small Council" });
    expect(doc.getElementById("wake-read")!.textContent).toBe("Now 5 at work.");
    expect(doc.getElementById("moon-name")!.classList.contains("vh")).toBe(true);
  });
});

describe("the clock", () => {
  test("the watch's plaque: the time, the watch, the date and the bells", async () => {
    const doc = await scene();
    paintSky(doc, NOW);
    expect(doc.getElementById("scene-clock")!.textContent).toBe("09:10 ET");
    expect(doc.getElementById("scene-watch")!.textContent).toBe("Forenoon watch");
    expect(doc.getElementById("scene-bells")!.textContent).toBe("Mon Dec 21 · two bells");
    expect(doc.getElementById("scene-plaque")!.classList.contains("on")).toBe(true);
  });
  test("the moon's words are in the hidden name only, and only while she is up", async () => {
    const doc = await scene();
    paintSky(doc, new Date("2026-12-22T06:00:00Z")); // 01:00 in New York
    const night = doc.getElementById("moon-name")!.textContent!;
    paintSky(doc, NOW);
    const day = doc.getElementById("moon-name")!.textContent!;
    expect(night + day).toMatch(/^(Moon \d+% lit)?(Moon \d+% lit)?$/);
    for (const t of [night, day]) expect(t).not.toMatch(/squall|incident/i);
    // the visible plaque never carries the moon
    expect(doc.getElementById("scene-plaque")!.textContent).not.toMatch(/Moon/);
  });
  test("the clock is read at New York's hour, whatever the reader's zone", async () => {
    const doc = await scene();
    paintSky(doc, new Date("2026-07-04T02:30:00Z")); // 22:30 EDT on the 3rd
    expect(doc.getElementById("scene-clock")!.textContent).toBe("22:30 ET");
    expect(doc.getElementById("scene-watch")!.textContent).toBe("First watch");
    expect(doc.getElementById("scene-bells")!.textContent).toBe("Fri Jul 3 · five bells");
  });
});

describe("the agents at work, on their plaque", () => {
  test("a fresh count: the number, and the house's name", async () => {
    const doc = await scene();
    const act = fixture("activity");
    act.now = { at: "2026-12-21T14:05:00Z", total: 9, roles: {} };
    renderHands(doc, act, NOW);
    expect(plaque(doc, "p-work")).toEqual({ big: "9 at work", small: "Small Council", on: true, old: false, hot: false });
  });
  test("an old count says so and is drawn faded; a count of none says none", async () => {
    const doc = await scene();
    const act = fixture("activity");
    act.now = { at: "2026-12-21T14:05:00Z", total: 9, roles: {} };
    renderHands(doc, act, new Date("2026-12-21T16:00:00Z"));
    expect(plaque(doc, "p-work")).toEqual({ big: "9 at work", small: "Old reading", on: true, old: true, hot: false });
    act.now = { at: "2026-12-21T14:05:00Z", total: 0, roles: {} };
    renderHands(doc, act, NOW);
    expect(plaque(doc, "p-work")).toEqual({ big: "None at work", small: "Small Council", on: true, old: false, hot: false });
  });
  test("a feed that did not arrive says 'Agents at work / not reported', never a number", async () => {
    const doc = await scene();
    renderHands(doc, undefined, NOW);
    expect(plaque(doc, "p-work")).toEqual({ big: "Agents at work", small: "not reported", on: true, old: true, hot: false });
    renderHands(doc, { not: "a snapshot" }, NOW);
    expect(plaque(doc, "p-work").big).toBe("Agents at work");
  });
});

describe("the incident plaque: the truth, whatever the puppet does", () => {
  test("an open incident from a fresh reading: its count, hot", async () => {
    const doc = await scene();
    const inc = fixture("incidents");
    inc.open = 1;
    renderWeather(doc, inc, NOW);
    expect(plaque(doc, "p-inc")).toEqual({ big: "1 incident open", small: "Small Council", on: true, old: false, hot: true });
    inc.open = 2;
    renderWeather(doc, inc, NOW);
    expect(plaque(doc, "p-inc").big).toBe("2 incidents open");
  });
  test("none open: 'No incident / open', not hot", async () => {
    const doc = await scene();
    const inc = fixture("incidents");
    inc.open = 0;
    renderWeather(doc, inc, NOW);
    expect(plaque(doc, "p-inc")).toEqual({ big: "No incident", small: "open", on: true, old: false, hot: false });
  });
  test("an old reading claims nothing, even if it says one is open: 'Incident reading / is old', and it is not hot", async () => {
    const doc = await scene();
    const inc = fixture("incidents");
    inc.open = 3;
    renderWeather(doc, inc, new Date("2026-12-23T14:10:00Z"));
    expect(plaque(doc, "p-inc")).toEqual({ big: "Incident reading", small: "is old", on: true, old: true, hot: false });
    expect(doc.getElementById("p-inc")!.textContent).not.toMatch(/\d incident|open/);
  });
  test("a feed that did not arrive, or one that is not a reading: 'Incident reading / not reported', and never hot", async () => {
    const doc = await scene();
    for (const snap of [undefined, {}, { open: 4 }, "open", null]) {
      renderWeather(doc, snap, NOW);
      expect(plaque(doc, "p-inc"), JSON.stringify(snap)).toEqual({ big: "Incident reading", small: "not reported", on: true, old: true, hot: false });
    }
  });
  test("a reading that is stale or missing replaces a hot plaque; a fresh one after it takes the plaque back", async () => {
    const doc = await scene();
    const inc = fixture("incidents");
    inc.open = 2;
    renderWeather(doc, inc, NOW);
    expect(plaque(doc, "p-inc").hot).toBe(true);
    renderWeather(doc, inc, new Date("2026-12-22T14:10:00Z"));
    expect(plaque(doc, "p-inc")).toMatchObject({ big: "Incident reading", small: "is old", hot: false, old: true });
    renderWeather(doc, undefined, NOW);
    expect(plaque(doc, "p-inc")).toMatchObject({ small: "not reported", hot: false });
    renderWeather(doc, inc, NOW);
    expect(plaque(doc, "p-inc")).toMatchObject({ big: "2 incidents open", hot: true, old: false });
  });
  test("paintFeeds paints all three: the count, the incident, the wake", async () => {
    const doc = await scene();
    paintFeeds(doc, {}, NOW);
    expect(plaque(doc, "p-work").small).toBe("not reported");
    expect(plaque(doc, "p-inc").small).toBe("not reported");
    expect(doc.getElementById("wake-read")!.textContent).toBe("The wake is not reported.");
  });
  test("the words of a feed are set as text, not as markup", async () => {
    const doc = await scene();
    const act = fixture("activity");
    act.now = { at: "2026-12-21T14:05:00Z", total: "<img src=x onerror=alert(1)>", roles: {} };
    paintFeeds(doc, { activity: act }, NOW);
    expect(doc.querySelectorAll("#plaques img, #wake-read img").length).toBe(0);
  });
});

describe("the wake", () => {
  test("a column for each hour, a bubble for each agent (up to twenty), the lamps for the day's entries", async () => {
    const doc = await scene();
    const act = fixture("activity");
    act.hours = [{ at: "2026-12-21T12:00:00Z", peak: 2 }, { at: "2026-12-21T13:00:00Z", peak: 30 }, { at: "2026-12-21T14:00:00Z", peak: 0 }];
    renderWake(doc, act, NOW, fixture("council"));
    expect(hours(doc).length).toBe(3);
    expect(bubbles(doc)).toBe(2 + 20);
    expect((doc.getElementById("scene-wake") as HTMLElement).hidden).toBe(false);
    expect(doc.getElementById("wake-read")!.textContent).toBe("Now 5 at work.");
  });
  test("the reading line carries only the count: no legend, no instruction", async () => {
    const doc = await scene();
    const act = fixture("activity");
    act.hours = [{ at: "2026-12-21T12:00:00Z", peak: 2 }, { at: "2026-12-21T13:00:00Z", peak: 5 }];
    renderWake(doc, act, NOW, undefined);
    const read = doc.getElementById("wake-read")!.textContent!;
    expect(read).toBe("Now 5 at work.");
    expect(read).not.toMatch(/Press|bubble|last 24|Eastern\./);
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
    expect(hours(doc)[1]!.querySelector("rect[fill='url(#wk-hatch)']")).toBeNull();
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
    expect(svg.getAttribute("aria-label")).toBe("Agents at work, by hour");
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
  test("an old activity reading says so in its one line, with the time it is old to and the last count", async () => {
    const doc = await scene();
    const act = fixture("activity");
    act.now.at = "2026-12-21T13:00:00Z"; // 08:00 in New York, an hour and ten minutes old
    act.hours = [{ at: "2026-12-21T11:00:00Z", peak: 3 }, { at: "2026-12-21T12:00:00Z", peak: 4 }];
    renderWake(doc, act, NOW, undefined);
    expect(doc.getElementById("wake-read")!.textContent).toBe("Old reading, up to 08:00 Eastern. Last count 5 at work.");
  });
  test("lanterns: only the day's own entries", async () => {
    const doc = await scene();
    const act = fixture("activity");
    act.hours = [{ at: "2026-12-21T12:00:00Z", peak: 2 }, { at: "2026-12-21T13:00:00Z", peak: 5 }];
    const council = fixture("council");
    council.today = [
      { at: "2026-12-20T15:00:00Z", by: "the Castellan", summary: "Yesterday." },
      { at: "2026-12-21T12:30:00Z", by: "the Castellan", summary: "Today." },
    ];
    renderWake(doc, act, NOW, council);
    expect(doc.querySelectorAll("#wake-svg use").length).toBe(1);
    // the lamp it points at must exist in the page
    const stageSrc = readFileSync(new URL("../../src/components/HomeStage.astro", import.meta.url), "utf8");
    expect(stageSrc).toContain(`id="${doc.querySelector("#wake-svg use")!.getAttribute("href")!.slice(1)}"`);
  });
});
