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
    expect(html).not.toMatch(/<details|<summary/); // plain text, open: not a disclosure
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

// ---- Postern and Akmon ----
const specOf = (h: string): PageSpec => {
  const a = agentOf(h)!;
  return { handle: h, name: a.name, office: a.office, shared: a.shared, instruments: a.instruments.map(({ id, metric, why }) => ({ id, metric, why })) };
};
const postern = specOf("postern");
const akmon = specOf("akmon");
const countsSnaps = (counts?: unknown): Snaps => {
  const s = snaps();
  if (counts !== undefined) (s.activity as any).counts = counts;
  (s.activity as any).now.roles["the Small Council"] = 2;
  return s;
};
const COUNTS = { at: "2026-12-21T14:05:00Z", waiting: 2, builds: { used: 3, limit: 5 }, questions: 1 };

describe("postern", () => {
  test("the shell: every block not reported, Postern's own words, no stamp", () => {
    const c = compose(postern, emptyReadings(postern), NOW);
    expect(c.hero).toContain('data-state="missing"');
    expect(c.hero).toContain("◆ POSTERN");
    expect(c.hero).toContain("If this climbs, I am handing him too much paperwork.");
    for (const html of [c.a, c.b, c.foot]) expect(html).toContain('data-state="missing"');
    expect(all(c)).not.toMatch(/class="reading"|As of/);
    expect(c.asof).toBe('<p class="asof">No reading yet.</p>');
  });
  test("with no counts in the feed the dial is not reported, and the rest of the page is drawn", () => {
    const c = compose(postern, readAll(postern, countsSnaps(), NOW), NOW);
    expect(c.hero).toContain('data-state="missing"');
    expect(c.hero).toContain("not reported");
    expect(c.hero).not.toMatch(/class="figure"[^>]*>\s*0\b/);
    expect(c.a).toContain("p-bill");
    expect(c.a).toContain('data-state="ok"');
    expect(c.b).toContain("p-manifest");
    expect(c.foot).toContain("p-almanac");
  });
  test("with counts the dial says 2 and does not say 'of' (the scale is the page's own)", () => {
    const c = compose(postern, readAll(postern, countsSnaps(COUNTS), NOW), NOW);
    expect(c.hero).toContain('data-state="ok"');
    expect(c.hero).toMatch(/class="figure"[^>]*>2</);
    expect(c.hero).not.toMatch(/class="of"/);
    expect(c.hero).toContain("Waiting on him: 2 items.");
    expect(c.asof.match(/class="asof"/g)).toHaveLength(1);
  });
  test("working now says whose office it is, and the shared offices say so", () => {
    const c = compose(postern, readAll(postern, countsSnaps(COUNTS), NOW), NOW);
    expect(c.a).toContain("Working now");
    expect(c.a).toContain("the Small Council, shared");
    expect(c.b).toContain("manifest · the Small Council, shared");
    expect(c.a).toContain("The whole house");
  });
  test("a stale count block is not shown as stale: it is not reported", () => {
    const later = new Date("2026-12-21T15:40:00Z");
    expect(compose(postern, readAll(postern, countsSnaps(COUNTS), later), later).hero).toContain('data-state="missing"');
  });
  test("hostile counts and hours never draw", () => {
    const H = "<img src=x onerror=alert(1)>";
    const s = countsSnaps({ ...COUNTS, waiting: H });
    (s.activity as any).hours.forEach((h: any) => (h.peak = H));
    (s.activity as any).now.roles["the Small Council"] = H;
    const c = compose(postern, readAll(postern, s, NOW), NOW);
    expect(all(c)).not.toContain("<img");
    expect(c.hero).toContain('data-state="missing"');
    expect(c.a).not.toContain('data-state="ok"');
  });
  test("no green or red, no style, no script", () => {
    const c = compose(postern, readAll(postern, countsSnaps(COUNTS), NOW), NOW);
    expect(all(c)).not.toMatch(/\sstyle=|<script|\son[a-z]+=|state-ok|state-bad|\bgreen\b|\bred\b/i);
  });
});

describe("akmon", () => {
  test("no words of its own are shown, none are invented", () => {
    const c = compose(akmon, emptyReadings(akmon), NOW);
    expect(c.hero).not.toContain("◆");
    expect(c.hero).not.toContain("said-by");
    expect(agentOf("akmon")!.voice).toBeNull();
  });
  test("with no counts the gauge is not reported and the leaves are empty", () => {
    const c = compose(akmon, readAll(akmon, countsSnaps(), NOW), NOW);
    expect(c.hero).toContain('data-state="missing"');
    expect(c.hero).toContain("not reported");
    expect([c.a, c.b, c.foot]).toEqual(["", "", ""]);
    expect(c.asof).toBe('<p class="asof">No reading yet.</p>');
  });
  test("builds used of the limit", () => {
    const c = compose(akmon, readAll(akmon, countsSnaps(COUNTS), NOW), NOW);
    expect(c.hero).toContain('data-state="ok"');
    expect(c.hero).toMatch(/class="figure"[^>]*>3<span class="of">of 5</);
    expect(c.asof).toContain("As of ");
  });
  test("used above the limit is drawn as given, a limit of 0 is not reported", () => {
    const over = compose(akmon, readAll(akmon, countsSnaps({ at: COUNTS.at, builds: { used: 7, limit: 5 }, missing: ["waiting", "questions"] }), NOW), NOW);
    expect(over.hero).toMatch(/>7<span class="of">of 5</);
    const zero = compose(akmon, readAll(akmon, countsSnaps({ at: COUNTS.at, builds: { used: 0, limit: 0 }, missing: ["waiting", "questions"] }), NOW), NOW);
    expect(zero.hero).toContain('data-state="missing"');
    expect(zero.hero).not.toMatch(/class="figure"[^>]*>0/);
  });
  test("a true 0 used is drawn as 0", () => {
    const c = compose(akmon, readAll(akmon, countsSnaps({ at: COUNTS.at, builds: { used: 0, limit: 5 }, missing: ["waiting", "questions"] }), NOW), NOW);
    expect(c.hero).toMatch(/class="figure"[^>]*>0<span class="of">of 5</);
  });
});

describe("the fold names the counts that have no feed yet", () => {
  test("one plain line each, with its id so the page can take it away when the reading arrives", () => {
    const html = notLiveFold(postern ? agentOf("postern")!.notLive : [], [{ id: "waiting", label: "waiting on him" }]);
    expect(html).toContain('<li data-reading="waiting"><b>Waiting on him.</b> Not reported yet: this number is waiting for the live feed.</li>');
    expect(html).toContain("Runs handed over a day");
    expect(html.match(/What is not live yet/g)).toHaveLength(1);
    expect(html).not.toMatch(/needs-|collector/i);
  });
});
