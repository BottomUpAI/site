// The page's drawn blocks: the static shell (every reading missing), the filled page, hostile feeds, and the
// rules every agent drawing keeps (no green, no red, one source-and-time line, no stamp per block).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { agentOf } from "../../src/lib/agent-data.ts";
import { compose, emptyReadings, notLiveFold, type PageSpec, readAll } from "../../src/lib/agent-page-compose.ts";
import type { Snaps } from "../../src/lib/agent-page-readings.ts";

const NOW = new Date("2026-12-21T14:10:00Z");
const rook = agentOf("rook")!;
const spec: PageSpec = { handle: "rook", name: rook.name, office: rook.office, hasVoice: rook.voice !== null, instruments: rook.instruments.map(({ id, metric, why }) => ({ id, metric, why })) };
const json = (p: string) => JSON.parse(readFileSync(fileURLToPath(new URL(p, import.meta.url)), "utf8"));
const snaps = (): Snaps => ({
  systems: json("../../../../packages/ui/tests/live/fixtures/good/systems.json"),
  council: json("../fixtures/live-council/full/council.json"),
  activity: json("../fixtures/live-council/full/activity.json"),
  incidents: json("../fixtures/live-council/full/incidents.json"),
});
const all = (c: ReturnType<typeof compose>) => c.hero + c.a + c.b + c.foot + c.asof;

describe("the shell: every reading not reported", () => {
  const c = compose(spec, emptyReadings(spec), NOW);
  test("each block says so and none holds a figure", () => {
    expect(c.hero).toContain('data-state="missing"');
    for (const html of [c.a, c.b, c.foot]) expect(html).toContain('data-state="missing"');
    expect(c.hero + c.a + c.b + c.foot).toMatch(/not reported/);
    expect(c.hero).not.toMatch(/class="figure"[^>]*>\s*0\b/);
    expect(c.asof).toBe('<p class="asof">No reading yet.</p>');
  });
  test("no block carries a source and time stamp of its own", () => {
    expect(all(c)).not.toMatch(/class="reading"|class="stamp"|As of/);
  });
  test("the agent's own words on the hero (when it has no voice under its name) are its own, verbatim, marked ◆", () => {
    const hero = compose({ ...spec, hasVoice: false }, emptyReadings(spec), NOW).hero;
    expect(hero).toContain("◆ ROOK");
    expect(hero).toContain("The first thing I look at: how many of the cluster&#39;s nodes are ready, and whether the line dipped overnight while nobody watched.");
  });
});

describe("the filled page", () => {
  const c = compose(spec, readAll(spec, snaps(), NOW), NOW);
  test("the hero says 7 of 8 and the lamp says synced", () => {
    expect(c.hero).toMatch(/data-state="ok"/);
    expect(c.hero).toContain("synced");
    expect(c.hero).toMatch(/>7</);
    expect(c.hero).toContain("of 8");
  });
  test("the agent's own words once: its voice under the name, so the hero carries none; with no voice the hero says its why", () => {
    expect(c.hero).not.toContain("heroline");
    const without = compose({ ...spec, hasVoice: false }, readAll(spec, snaps(), NOW), NOW);
    expect(without.hero).toContain("heroline");
  });
  test("the alerts scale sits in the hero's column, not on a leaf", () => {
    expect(c.hero).toContain("Alerts firing");
    expect(c.a + c.b + c.foot).not.toContain("Alerts firing");
  });
  test("an incident's id is shown as written, hyphens and all", () => {
    expect(c.a).toContain("2026-12-19-flux-stuck");
    expect(c.a).not.toContain("2026 12 19 flux stuck");
  });
  test("one source-and-time line, from the oldest reading, naming every source drawn", () => {
    expect(c.asof.match(/class="asof"/g)).toHaveLength(1);
    expect(c.asof).toMatch(/As of \d\d:\d\d ET · source: /);
    for (const s of ["Prometheus", "Flux", "agent counter", "office runner", "incident log"]) expect(c.asof).toContain(s);
  });
  test("stale adds its age to that line", () => {
    const later = new Date("2026-12-21T16:35:00Z");
    const stale = compose(spec, readAll(spec, snaps(), later), later);
    expect(stale.asof).toMatch(/ago/);
    expect(stale.hero).toContain('data-state="stale"');
  });
  test("one part missing leaves the others drawn", () => {
    const s = snaps();
    delete s.incidents;
    const p = compose(spec, readAll(spec, s, NOW), NOW);
    expect(p.a).toContain('data-state="missing"');
    expect(p.b).toContain('data-state="ok"');
    expect(p.asof).not.toContain("incident log");
  });
});

describe("hostile feeds", () => {
  const HOSTILE = "<img src=x onerror=alert(1)>";
  test("a hostile value is never in the markup, whichever field carries it", () => {
    const s = snaps();
    const lights = (s.systems as any).lights;
    for (const l of lights) { l.value = HOSTILE; l.source = HOSTILE; l.of = HOSTILE; l.spark = [HOSTILE]; }
    (s.activity as any).queue.offices["the Goldentooth Works"] = { open: HOSTILE, held: 1, finished: 1 };
    (s.council as any).days.forEach((d: any) => (d.offices["the Goldentooth Works"] = HOSTILE));
    (s.incidents as any).items.forEach((i: any) => { i.id = HOSTILE; });
    const c = compose(spec, readAll(spec, s, NOW), NOW);
    expect(all(c)).not.toContain("<img");
    expect(all(c)).not.toMatch(/<[a-z]+[^>]*onerror/i);
  });
  test("a hostile id in an incident is escaped where it is drawn", () => {
    const s = snaps();
    (s.incidents as any).items[1].id = '"><script>alert(1)</script>';
    const c = compose(spec, readAll(spec, s, NOW), NOW);
    expect(c.a).not.toContain("<script");
    expect(c.a).toContain("&lt;script&gt;");
  });
  test("nothing throws for any feed being junk", () => {
    for (const junk of [null, 0, "x", [], {}, { version: 1 }, { version: 1, feed: "systems", at: "now", lights: {} }]) {
      const s: Snaps = { systems: junk, council: junk, activity: junk, incidents: junk };
      expect(() => compose(spec, readAll(spec, s, NOW), NOW)).not.toThrow();
    }
  });
});

describe("colour", () => {
  test("no style attribute, no script, no green or red token on anything drawn", () => {
    const c = compose(spec, readAll(spec, snaps(), NOW), NOW);
    for (const html of [all(c), compose(spec, emptyReadings(spec), NOW).hero]) {
      expect(html).not.toMatch(/\sstyle=|<script|\son[a-z]+=/i);
      expect(html).not.toMatch(/state-ok|state-bad|#(0f0|f00)\b|\bgreen\b|\bred\b/i);
    }
  });
});

describe("the fold", () => {
  test("says each ask once in the data's own plain reason, with no build words", () => {
    const html = notLiveFold(rook.notLive, []);
    expect(html.match(/What is not live yet/g)).toHaveLength(1);
    expect(html).toContain("Reboots that needed a hand");
    expect(html).toContain("Change records still open");
    expect(html).not.toMatch(/needs-|collector|yes\b.*\bmerge/i);
  });
  test("nothing to say, no fold; a reading that arrives later is said as not reported", () => {
    expect(notLiveFold([], [])).toBe("");
    expect(notLiveFold([], ["things waiting on him"])).toContain("Things waiting on him.");
  });
  test("escapes", () => expect(notLiveFold([{ name: "<b>x</b>", reason: "<i>y</i>" }], [])).not.toMatch(/<b>x|<i>y/));
});
