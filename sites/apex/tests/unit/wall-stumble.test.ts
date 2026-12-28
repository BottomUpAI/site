import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadPublicThings } from "@bottomuplabs/site-tools/public-things.mjs";
import { readStudies, wallFrom } from "../../src/lib/wall-things";
import { doorsOf, pick } from "../../src/wall/stumble.js";

const here = (p: string) => new URL(p, import.meta.url).pathname;

const t = (url: unknown, facts: Record<string, unknown> = {}) => ({ url, facts });

describe("doorsOf: only doors that open on something", () => {
  it("keeps https links, once each", () => {
    expect(doorsOf([t("https://a.example/x/"), t("https://a.example/x/"), t("https://b.example/")])).toEqual(["https://a.example/x/", "https://b.example/"]);
  });
  it("leaves out a thing that links nowhere, an invitation-only app, other schemes and junk", () => {
    const things = [t(null), t("http://a.example/"), t("javascript:alert(1)"), t("not a url"), t("https://app.example/", { app: true }), null, 7, t("https://ok.example/", { app: false })];
    expect(doorsOf(things)).toEqual(["https://ok.example/"]);
  });
  it("leaves out the wall itself", () => {
    expect(doorsOf([t("https://x.example/builds/"), t("https://x.example/wiki/")], "https://x.example/builds/")).toEqual(["https://x.example/wiki/"]);
  });
  it("survives data that is not a list", () => {
    expect(doorsOf(undefined as never)).toEqual([]);
  });
});

describe("pick", () => {
  const doors = ["a", "b", "c"];
  it("takes the door the random number points at", () => {
    expect(pick(doors, () => 0)).toBe("a");
    expect(pick(doors, () => 0.999999)).toBe("c");
  });
  it("never sends you through the last door while another is left", () => {
    for (const r of [0, 0.34, 0.5, 0.99]) expect(pick(doors, () => r, "b")).not.toBe("b");
  });
  it("with one door, that door; with none, nothing", () => {
    expect(pick(["a"], () => 0.5, "a")).toBe("a");
    expect(pick([], () => 0.5)).toBeNull();
  });
  it("stays inside the list for an odd random number", () => {
    expect(pick(doors, () => 1)).toBe("c");
  });
});

describe("the doors of the real wall", () => {
  const feed = JSON.parse(readFileSync(here("../../src/data/learning/feed.json"), "utf8"));
  const wall = wallFrom({ things: loadPublicThings(here("../../../../content/public-things.json")), studies: readStudies(here("../../src/content/research/")), feed });
  const doors = doorsOf(wall.things);
  it("are the wall's own links: no tide gauge, no invitation-only app, nothing else left out", () => {
    expect(doors.length).toBeGreaterThan(10);
    const linked = wall.things.filter((x) => x.url && !x.facts["app"]);
    expect(new Set(doors)).toEqual(new Set(linked.map((x) => new URL(x.url!).href)));
    for (const x of wall.things.filter((y) => y.facts["app"] === true)) expect(doors).not.toContain(new URL(x.url!).href);
  });
});

// The page's script: a fake page, matchMedia, location and storage; fake timers for the swing.
describe("the lantern's script", () => {
  const ALL = ["https://a.example/", "https://b.example/", "https://c.example/"];
  const store = new Map<string, string>();
  let assign: ReturnType<typeof vi.fn>;
  let lamp: { asleep: boolean; removeAttribute: (n: string) => void; classList: { add: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn> }; getAttribute: () => string | null; querySelector: () => unknown };
  let click: () => void, pageshow: () => void, still: boolean, dataDoors: string | null, present: boolean;
  const boot = async () => { vi.resetModules(); await import("../../src/wall/stumble-run.js"); };
  beforeEach(() => {
    vi.useFakeTimers(); store.clear(); still = false; present = true; dataDoors = JSON.stringify(ALL);
    assign = vi.fn();
    lamp = { asleep: true, removeAttribute: (n) => { if (n === "data-asleep") lamp.asleep = false; }, classList: { add: vi.fn(), remove: vi.fn() }, getAttribute: () => dataDoors, querySelector: () => ({ addEventListener: (e: string, f: () => void) => { if (e === "click") click = f; } }) };
    vi.stubGlobal("document", { querySelector: () => (present ? lamp : null) });
    vi.stubGlobal("location", { href: "https://x.example/builds/", assign });
    vi.stubGlobal("matchMedia", () => ({ get matches() { return still; } }));
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
    vi.stubGlobal("addEventListener", (e: string, f: () => void) => { if (e === "pageshow") pageshow = f; });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("shows the lantern, swings it, then goes through one door", async () => {
    await boot();
    expect(lamp.asleep).toBe(false);
    click();
    expect(lamp.classList.add).toHaveBeenCalledWith("going");
    expect(assign).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1200);
    expect(assign).toHaveBeenCalledTimes(1);
    expect(ALL).toContain(assign.mock.calls[0]![0]);
  });
  it("with reduced motion goes at once, with no swing", async () => {
    still = true; await boot();
    click();
    expect(assign).toHaveBeenCalledTimes(1);
    expect(lamp.classList.add).not.toHaveBeenCalled();
  });
  it("a second press while it swings does nothing", async () => {
    await boot(); click(); click(); vi.advanceTimersByTime(1200);
    expect(assign).toHaveBeenCalledTimes(1);
  });
  it("never sends you through the door you came from", async () => {
    store.set("wall-stumble-last", ALL[0]!); still = true; await boot();
    for (let i = 0; i < 20; i++) { click(); pageshow(); }
    expect(assign).toHaveBeenCalledTimes(20);
    expect(assign.mock.calls[0]![0]).not.toBe(ALL[0]);
    for (let i = 1; i < 20; i++) expect(assign.mock.calls[i]![0]).not.toBe(assign.mock.calls[i - 1]![0]);
  });
  it("coming back by the back button, it hangs still and can be pressed again", async () => {
    await boot(); click(); vi.advanceTimersByTime(1200); pageshow();
    expect(lamp.classList.remove).toHaveBeenCalledWith("going");
    click(); vi.advanceTimersByTime(1200);
    expect(assign).toHaveBeenCalledTimes(2);
  });
  it("stays asleep with no doors, with the page's own address as the only door, or with data that is broken", async () => {
    for (const d of ["[]", "not json", JSON.stringify(["https://x.example/builds/"]), JSON.stringify([5, null])]) {
      dataDoors = d; lamp.asleep = true; await boot();
      expect(lamp.asleep, d).toBe(true);
    }
  });
  it("does nothing on a page with no lantern", async () => {
    present = false; await boot();
    expect(lamp.asleep).toBe(true);
  });
});
