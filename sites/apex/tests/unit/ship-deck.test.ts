// The ship's general arrangement: every live agent has one station, aft to fore; the neighbours and the lights follow the data.
// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { LIVE_AGENTS } from "../../src/lib/agent-pages.mjs";
import { neighbours, stations } from "../../src/lib/ship-deck.ts";
import { lightDeck } from "../../src/scripts/council-deck.ts";

describe("stations", () => {
  test("every live agent has exactly one, frames run 1..n", () => {
    const s = stations();
    expect(s.map((x) => x.handle).sort()).toEqual([...LIVE_AGENTS].sort());
    expect(s.map((x) => x.frame)).toEqual(s.map((_, i) => i + 1));
    expect(s.every((x) => x.href === `/agents/${x.handle}/`)).toBe(true);
  });
  test("agents of one office are side by side and name each other", () => {
    const s = stations();
    for (const o of new Set(s.map((x) => x.office).filter(Boolean))) {
      const f = s.filter((x) => x.office === o).map((x) => x.frame);
      expect(Math.max(...f) - Math.min(...f)).toBe(f.length - 1);
    }
    expect(s.find((x) => x.handle === "akmon")!.room).toEqual(["isobath"]);
  });
  test("the ends have one neighbour, the middle two", () => {
    const s = stations();
    expect(neighbours(s[0]!.handle).aft).toBeUndefined();
    expect(neighbours(s.at(-1)!.handle).fore).toBeUndefined();
    expect(neighbours(s[3]!.handle).aft?.frame).toBe(3);
    expect(neighbours(s[3]!.handle).fore?.frame).toBe(5);
  });
});

describe("lightDeck", () => {
  const html = `<nav class="council-agents"><ul>
    <li data-office="the Workshop"><a href="/agents/akmon/">Akmon</a></li>
    <li data-office="the Library"><a href="/agents/collator/">Collator</a></li></ul></nav>`;
  const now = new Date("2026-12-21T15:00:00Z");
  const at = "2026-12-21T14:50:00Z";
  const snaps = {
    council: { at, today: [{ at: "2026-12-21T13:00:00Z", by: "the Workshop" }, { at: "2026-12-20T13:00:00Z", by: "the Library" }] },
    activity: { at, now: { roles: { "the Library": 2 } }, queue: { offices: { "the Workshop": { open: 10 }, "the Library": { open: 5 } } } },
    incidents: { at, items: [{ by: "the Library", closed: null }, { by: "the Workshop", closed: "2026-12-19T00:00:00Z" }] },
  };
  const run = (s: object, n = now) => {
    document.body.innerHTML = html;
    lightDeck(document, s, n);
    return [...document.querySelectorAll<HTMLElement>("li")];
  };
  test("lamp for today's turns only, ring for hands at work, flag for an open incident, bar for the queue", () => {
    const [w, l] = run(snaps);
    expect([w!.hasAttribute("data-lit"), w!.hasAttribute("data-now"), w!.hasAttribute("data-incident"), w!.style.getPropertyValue("--open")]).toEqual([true, false, false, "1"]);
    expect([l!.hasAttribute("data-lit"), l!.hasAttribute("data-now"), l!.hasAttribute("data-incident"), l!.style.getPropertyValue("--open")]).toEqual([false, true, true, "0.5"]);
  });
  test("an old or missing feed lights nothing", () => {
    for (const li of run(snaps, new Date("2026-12-23T15:00:00Z"))) expect(li.getAttributeNames().filter((n) => n.startsWith("data-") && n !== "data-office")).toEqual([]);
    for (const li of run({})) expect(li.style.getPropertyValue("--open")).toBe("");
  });
});

describe("the look is only with the switch", () => {
  const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
  test("every rule in the three sheets is under html[data-look=chart]; no animation", () => {
    const css = ["ship-deck", "council-deck", "about-course", "ship-roll"].map((f) => read(`../../src/styles/${f}.css`)).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
    const sel = css.split("{").slice(0, -1).map((s) => s.split("}").pop()!.trim()).filter((s) => s && !s.startsWith("@"));
    for (const s of sel) expect(s.split(",").every((x) => x.trim().startsWith('html[data-look="chart"]'))).toBe(true);
    expect(css).not.toMatch(/animation|transition/);
  });
  test("the pages reach the plate, the course and the roll only through chartLook()", () => {
    expect(read("../../src/agent-pages/NinePage.astro")).toMatch(/chartLook\(\) && <DeckPlate/);
    expect(read("../../src/pages/about/index.astro")).toMatch(/chartLook\(\) && <AboutCourse/);
    expect(read("../../src/components/Home.astro")).toMatch(/agentPagesOn\(\) && <ShipRoll/);
  });
});
