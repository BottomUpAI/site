// The nine other agents' pages: the readers they add, the blocks they compose, and the rules they keep
// (missing is never zero, nothing invented, no green and no red, one source-and-time line, escaped everywhere).
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { HERO_ORDER } from "@bottomuplabs/ui/agents/heroes";
import { agentPaletteCss } from "@bottomuplabs/ui/agents/palette";
import { AGENTS, agentOf } from "../../src/lib/agent-data.ts";
import { EMBLEMS } from "../../src/lib/agent-emblems.ts";
import { composeNine, emptyNine, isNine, NINE, NINE_READERS, type NineSpec, readAllNine, readOpenIncidents, readQuestionsHero, readToday } from "../../src/lib/agent-page-nine.ts";
import type { Snaps } from "../../src/lib/agent-page-readings.ts";
import { liveNine, LIVE_AGENTS, NINE_AGENTS } from "../../src/lib/agent-pages.mjs";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const json = (p: string) => JSON.parse(readFileSync(here(p), "utf8"));
const NOW = new Date("2026-12-21T14:10:00Z");
const snaps = (): Snaps => ({
  systems: json("../../../../packages/ui/tests/live/fixtures/good/systems.json"),
  council: json("../fixtures/live-council/full/council.json"),
  activity: json("../fixtures/live-council/full/activity.json"),
  incidents: json("../fixtures/live-council/full/incidents.json"),
});
const specOf = (handle: string): NineSpec => {
  const a = agentOf(handle)!;
  return { handle, name: a.name, office: a.office, instruments: a.instruments.map(({ id, metric, why }) => ({ id, metric, why })), caption: a.hero.caption ?? "", heroInstrument: a.hero.instrument };
};

describe("the list of the nine", () => {
  test("is the heroes' list, each an agent with a hero object, an emblem and a palette", () => {
    expect([...NINE].sort()).toEqual([...HERO_ORDER].sort());
    expect([...NINE_AGENTS].sort()).toEqual([...HERO_ORDER].sort());
    for (const h of NINE) {
      const a = agentOf(h)!;
      expect(a.hero.kind, h).toBe("object");
      expect(a.hero.object, h).toBe(h);
      expect(EMBLEMS[h], h).toContain("em-fill");
      expect(isNine(h)).toBe(true);
    }
    expect(isNine("rook")).toBe(false);
    expect(isNine("__proto__")).toBe(false);
  });
  test("every live one has its entry file and its palette, equal to agentPaletteCss", () => {
    for (const h of liveNine()) {
      expect(LIVE_AGENTS).toContain(h);
      const entry = readFileSync(here(`../../src/agent-pages/nine/${h}.astro`), "utf8");
      for (const sheet of [`agent-${h}.css`, "agents-hero-common.css", `agents-hero-${h}.css`]) expect(entry, `${h} ${sheet}`).toContain(sheet);
      // and no other agent's palette or hero sheet: a page loads only its own
      for (const o of NINE) if (o !== h) expect(entry, `${h} loads ${o}'s css`).not.toMatch(new RegExp(`agent(?:s-hero)?-${o}[.-]`));
      const file = readFileSync(here(`../../src/styles/agent-${h}.css`), "utf8");
      expect(file.replace(/^\/\*[\s\S]*?\*\/\n/, "").trim(), h).toBe(agentPaletteCss(h));
    }
    for (const h of NINE_AGENTS) if (!LIVE_AGENTS.includes(h)) expect(existsSync(here(`../../src/agent-pages/nine/${h}.astro`)), `${h} is not live: no entry`).toBe(false);
  });
  test("the page says nothing the data does not: no instrument of the nine reads a metric the readers lack", () => {
    // readAllNine writes every instrument's id (a missing reading when it has no reader), so ask the readers themselves
    for (const h of NINE) for (const i of agentOf(h)!.instruments) expect(Object.hasOwn(NINE_READERS, i.metric), `${h}.${i.id}: ${i.metric}`).toBe(true);
    expect(AGENTS.length).toBeGreaterThan(9);
  });
});

describe("today's turns", () => {
  test("the office's own turns of the New York day, in order, as written", () => {
    const r = readToday(snaps(), "the Castellan", NOW);
    expect(r.state).toBe("ok");
    const rows = r["rows"] as { at: string; text: string }[];
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.map((x) => x.at)).toEqual([...rows.map((x) => x.at)].sort());
    expect(rows[0]!.text).toMatch(/^Checked last night/);
  });
  test("a fresh feed with none for the office is a true empty list; a late or absent feed is not reported", () => {
    const r = readToday(snaps(), "the Garden", NOW);
    expect(r.state).toBe("ok");
    expect(r["rows"]).toEqual([]);
    expect(readToday({}, "the Castellan", NOW).state).toBe("missing");
    expect(readToday(snaps(), null, NOW).state).toBe("missing");
    expect(readToday(snaps(), "nobody", NOW).state).toBe("missing");
  });
  test("one unreadable item, too much, or a wrong type makes the whole log not reported", () => {
    for (const bad of [{ at: "nope", by: "the Castellan", summary: "x" }, { at: "2026-12-21T11:00:00Z", by: "the Castellan", summary: 7 }, { at: "2026-12-21T11:00:00Z", by: "the Castellan", summary: "x".repeat(141) }, { at: "2026-12-21T11:00:00Z", by: "someone", summary: "x" }, null, "x"]) {
      const s = snaps();
      (s.council as { today: unknown[] }).today.push(bad);
      expect(readToday(s, "the Castellan", NOW).state, JSON.stringify(bad)).toBe("missing");
    }
    const s = snaps();
    (s.council as { today: unknown }).today = Array.from({ length: 51 }, () => ({ at: "2026-12-21T11:00:00Z", by: "the Castellan", summary: "x" }));
    expect(readToday(s, "the Castellan", NOW).state).toBe("missing");
    (s.council as { today: unknown }).today = "x";
    expect(readToday(s, "the Castellan", NOW).state).toBe("missing");
  });
  test("a turn of another day is left out; a stale feed is stale", () => {
    const s = snaps();
    (s.council as { today: unknown[] }).today = [{ at: "2026-12-20T11:00:00Z", by: "the Castellan", summary: "yesterday" }];
    expect(readToday(s, "the Castellan", NOW)["rows"]).toEqual([]);
    expect(readToday(snaps(), "the Castellan", new Date("2026-12-21T16:00:00Z")).state).toBe("stale");
  });
});

describe("incidents open", () => {
  test("an office with one open, and one with a true zero", () => {
    expect((readOpenIncidents(snaps(), "the Goldentooth Works", NOW)["rows"] as unknown[]).length).toBe(1);
    const z = readOpenIncidents(snaps(), "the Castellan", NOW);
    expect(z.state).toBe("ok");
    expect(z["rows"]).toEqual([]);
  });
  test("a list the feed cannot vouch for (its total says more are open than are listed, for every office) is not reported, zero or not", () => {
    const s = snaps();
    (s.incidents as { open: number }).open = 5;
    expect(readOpenIncidents(s, "the Castellan", NOW).state).toBe("missing");
    // a partial list must not pass for the whole: not even for the office that has one listed
    expect(readOpenIncidents(s, "the Goldentooth Works", NOW).state).toBe("missing");
    (s.incidents as { open: number }).open = 0; // the feed says none, the list holds one: inconsistent
    expect(readOpenIncidents(s, "the Castellan", NOW).state).toBe("missing");
  });
  test("hostile items and totals are not reported", () => {
    for (const patch of [{ open: -1 }, { open: 1.5 }, { open: "1" }, { items: "x" }, { items: [null] }, { items: [{ id: 3, opened: "2026-12-19T22:10:00Z", by: "the Castellan" }] }, { items: [{ id: "a", opened: "no", by: "the Castellan" }] }]) {
      const s = snaps();
      Object.assign(s.incidents as object, patch);
      expect(readOpenIncidents(s, "the Castellan", NOW).state, JSON.stringify(patch)).toBe("missing");
    }
  });
});

describe("questions this week (evenhand): only from a fresh counts block", () => {
  const counts = (v: unknown, at = "2026-12-21T14:05:00Z") => ({ ...snaps(), activity: { ...(snaps().activity as object), counts: { at, ...(v === undefined ? {} : { questions: v }), missing: v === undefined ? ["waiting", "builds", "questions"] : ["waiting", "builds"] } } });
  test("the field is not in the feed yet: not reported, never 0", () => {
    const r = readQuestionsHero(snaps(), NOW);
    expect(r.state).toBe("missing");
    expect(r["value"]).toBeUndefined();
    expect(readQuestionsHero(counts(undefined), NOW).state).toBe("missing");
  });
  test("a fresh count draws; 0 is a true 0 only when present; the scale is 21 (three a day for a week) or the count", () => {
    expect(readQuestionsHero(counts(3), NOW)).toMatchObject({ state: "ok", value: 3, of: 21 });
    expect(readQuestionsHero(counts(0), NOW)).toMatchObject({ state: "ok", value: 0, of: 21 });
    expect(readQuestionsHero(counts(21), NOW)).toMatchObject({ value: 21, of: 21 });
    expect(readQuestionsHero(counts(40), NOW)).toMatchObject({ value: 40, of: 40 });
  });
  test("absent, named in missing, old, future, malformed and out-of-range are all not reported", () => {
    for (const v of [null, "3", -1, 1.5, 1e9, true, [3], {}]) expect(readQuestionsHero(counts(v), NOW).state, String(v)).toBe("missing");
    expect(readQuestionsHero(counts(3, "2026-12-21T12:30:00Z"), NOW).state, "100 minutes old").toBe("missing");
    expect(readQuestionsHero(counts(3, "2026-12-21T12:45:00Z"), NOW).state, "85 minutes old is read").toBe("ok");
    expect(readQuestionsHero(counts(3, "2027-01-01T00:00:00Z"), NOW).state).toBe("missing");
    expect(readQuestionsHero(counts(3, "nonsense"), NOW).state).toBe("missing");
    expect(readQuestionsHero({ activity: { ...(snaps().activity as object), counts: "x" } }, NOW).state).toBe("missing");
    const named = counts(3);
    ((named.activity as { counts: { missing: string[] } }).counts).missing = ["questions"];
    expect(readQuestionsHero(named, NOW).state, "given and named in missing").toBe("missing");
  });
});

describe("the lamps", () => {
  test("forge mirror, site and last deploy read from their lights; a hostile value is not reported", () => {
    const s = snaps();
    const mirror = (s.systems as { lights: { id: string; at: string }[] }).lights.find((l) => l.id === "forge-mirror")!;
    expect(readAllNine(specOf("lintel"), s, NOW)["mirror"]!.state, "the fixture's mirror reading is hours old").toBe("stale");
    mirror.at = "2026-12-21T14:05:00Z";
    const lintel = readAllNine(specOf("lintel"), s, NOW);
    expect(lintel["mirror"]).toMatchObject({ state: "ok", word: "ok", s: "ok" });
    const isobath = readAllNine(specOf("isobath"), s, NOW);
    expect(isobath["site"]).toMatchObject({ word: "up", s: "ok" });
    expect(isobath["deploy"]).toMatchObject({ s: "none", word: "deployed Dec 21" });
    // the tone follows the word: "ok" with state warn is slate under "ok", never an amber lamp saying ok
    const w = snaps();
    Object.assign((w.systems as { lights: { id: string; value: unknown; state: unknown; at: string }[] }).lights.find((l) => l.id === "forge-mirror")!, { value: "ok", state: "warn", at: "2026-12-21T14:05:00Z" });
    expect(readAllNine(specOf("lintel"), w, NOW)["mirror"]).toMatchObject({ state: "ok", word: "ok", s: "ok" });
    // the tone is the value's: a state word that contradicts the value (or is unknown) is not reported
    for (const [value, state] of [["ok", "bad"], ["failed", "ok"], ["failed", "warn"], ["ok", "unknown"], ["ok", "<b>"], ["ok", 3]] as const) {
      const c = snaps();
      const light = (c.systems as { lights: { id: string; value: unknown; state: unknown; at: string }[] }).lights.find((l) => l.id === "forge-mirror")!;
      Object.assign(light, { value, state, at: "2026-12-21T14:05:00Z" });
      expect(readAllNine(specOf("lintel"), c, NOW)["mirror"]!.state, `${value} with ${String(state)}`).toBe("missing");
    }
    for (const v of ["<img src=x>", 3, null, "unknown", "failing"]) {
      const h = snaps();
      (h.systems as { lights: { id: string; value: unknown }[] }).lights.find((l) => l.id === "forge-mirror")!.value = v;
      expect(readAllNine(specOf("lintel"), h, NOW)["mirror"]!.state, String(v)).toBe("missing");
    }
    const d = snaps();
    (d.systems as { lights: { id: string; value: unknown }[] }).lights.find((l) => l.id === "site-deploy")!.value = "2099-01-01T00:00:00Z";
    expect(readAllNine(specOf("isobath"), d, NOW)["deploy"]!.state).toBe("missing");
  });
});

describe("the shell and the filled pages", () => {
  for (const h of NINE) {
    const spec = specOf(h);
    test(`${h}: the shell has no figure, and the page says one line once`, () => {
      const c = composeNine(spec, emptyNine(spec), NOW);
      const html = c.a + c.b + c.foot;
      expect(html).not.toMatch(/class="reading"|class="stamp"|As of/);
      if (spec.instruments.some((i) => i.id !== spec.heroInstrument)) expect(html).toContain('data-state="missing"');
      else expect(html).toBe("");
      expect(c.asof).toBe('<p class="asof">No reading yet.</p>');
    });
    test(`${h}: filled from good feeds it draws only its own instruments and one line`, () => {
      const c = composeNine(spec, readAllNine(spec, snaps(), NOW), NOW);
      expect(c.asof.match(/class="asof"/g)).toHaveLength(1);
      expect(c.a + c.b + c.foot).not.toMatch(/var\(--color-state-(ok|bad)\)/);
      const want = { queue: "p-manifest", days: "p-almanac", today: "p-log", incidents: "p-log", mirror: "p-hoist", site: "p-hoist", deploy: "p-hoist" } as Record<string, string>;
      for (const i of spec.instruments.filter((x) => x.id !== spec.heroInstrument)) expect(c.a + c.b + c.foot, `${h}.${i.id}`).toContain(want[i.id]!);
      if (!spec.instruments.some((i) => i.id !== spec.heroInstrument)) expect(c.a + c.b + c.foot).toBe("");
    });
  }
  test("lintel's queue is its office's row and its turns are its own", () => {
    const spec = specOf("lintel");
    const c = composeNine(spec, readAllNine(spec, snaps(), NOW), NOW);
    expect(c.b).toContain(">61<");
    expect(c.a).toContain("Checked last night");
    expect(c.a).not.toContain("Mirrored every repo");
  });
  test("hostile feed text is escaped everywhere", () => {
    const s = snaps();
    (s.council as { today: { summary: string }[] }).today.forEach((t) => (t.summary = `<img src=x onerror=alert(1)>"'&`));
    const spec = specOf("lintel");
    const c = composeNine(spec, readAllNine(spec, s, NOW), NOW);
    expect(c.a + c.b + c.foot + c.asof).not.toMatch(/<img/);
    expect(c.a).toContain("&lt;img");
  });
  test("a late feed fades and says its age", () => {
    const later = new Date("2026-12-21T16:35:00Z");
    const spec = specOf("detent");
    const c = composeNine(spec, readAllNine(spec, snaps(), later), later);
    expect(c.asof).toMatch(/ago/);
    expect(c.a + c.b + c.foot).toContain('data-state="stale"');
  });
});

describe("what is not live yet, in the data's plain words", () => {
  test("no build jargon and no made-up number on any of the nine", () => {
    for (const h of NINE) {
      const a = agentOf(h)!;
      for (const n of a.notLive) expect(n.reason + n.name, h).not.toMatch(/needs-yes|needs-collector|collector|catalogue/i);
      expect(a.voice === null || a.voice.length <= 140).toBe(true);
    }
  });
});

describe("evenhand's hero reading", () => {
  test("an old count (past 90 minutes) is not drawn, so the one line does not name it", () => {
    const spec = specOf("evenhand");
    const s = { ...snaps(), activity: { ...(snaps().activity as object), counts: { at: "2026-12-21T12:30:00Z", questions: 3, missing: ["waiting", "builds"] } } };
    const c = composeNine(spec, readAllNine(spec, s, NOW), NOW);
    expect(c.asof).toBe('<p class="asof">No reading yet.</p>');
  });
});

describe("hindcast, the dark end of the family", () => {
  const css = readFileSync(here("../../src/styles/agent-hindcast-page.css"), "utf8");
  test("its dusk sheet has no green, no red and no ok or bad token, and nothing animated", () => {
    expect(css).not.toMatch(/--color-state-(ok|bad)|--color-ok|--color-bad/);
    const colours = [...css.matchAll(/#([0-9a-f]{6})\b/gi)].map((m) => m[1]!);
    for (const hex of colours) {
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
      expect(g > r + 24 && g > b + 24, `#${hex} is green`).toBe(false);
      expect(r > 120 && g < r * 0.55 && b < r * 0.55, `#${hex} is red`).toBe(false);
    }
    for (const m of css.matchAll(/rgba\((\d+), (\d+), (\d+)/g)) {
      const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
      expect(g > r + 24 && g > b + 24, m[0]).toBe(false);
      expect(r > 120 && g < r * 0.55 && b < r * 0.55, m[0]).toBe(false);
    }
    expect(css).not.toMatch(/animation|transition|@keyframes/);
  });
  test("every ask is a fold line: the page is picture, words and the fold, with no blocks and no feed", () => {
    const a = agentOf("hindcast")!;
    expect(a.instruments).toEqual([]);
    expect(a.notLive.length).toBe(5);
    const spec = specOf("hindcast");
    const c = composeNine(spec, emptyNine(spec), NOW);
    expect(c.a + c.b + c.foot).toBe("");
  });
});
