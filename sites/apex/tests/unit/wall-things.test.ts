// The /builds/ wall's data (src/lib/wall-things.ts): every fact the Builds page shows survives onto the wall, a new
// build, study, notebook or agent hangs itself, Nathan's notebook titles are copied verbatim, and hostile or partial data
// never throws.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, test } from "vitest";
import { builds, loadPublicThings } from "@bottomuplabs/site-tools/public-things.mjs";
import { APP_NOTE, GAME_ART, loadWallThings, readStudies, wallFrom, type Wall } from "../../src/lib/wall-things";

const realThings = loadPublicThings(new URL("../../../../content/public-things.json", import.meta.url).pathname);
const realFeed = JSON.parse(readFileSync(new URL("../../src/data/learning/feed.json", import.meta.url), "utf8"));
const realStudies = readStudies(new URL("../../src/content/research/", import.meta.url).pathname);
const real = wallFrom({ things: realThings, studies: realStudies, feed: realFeed });
const of = (w: Wall, kind: string) => w.things.filter((t) => t.kind === kind);

const sound = (w: Wall) => {
  expect(new Set(w.things.map((t) => t.id)).size).toBe(w.things.length);
  for (const t of w.things) {
    if (t.id === "tide") expect(t.url).toBeNull();
    else expect(new URL(String(t.url)).protocol).toBe("https:");
    expect(typeof t.title).toBe("string");
    expect(t.title.length).toBeGreaterThan(0);
  }
  expect(new URL(w.site.url).protocol).toBe("https:");
};

describe("the wall from the site's own data", () => {
  test("ids are unique and every link is https", () => sound(real));

  test("every fact on the Builds page survives: name, line, link, picture, the app note", () => {
    const listed = builds(realThings);
    const games = of(real, "game");
    expect(games.map((g) => g.id)).toEqual(listed.map((b) => b.id));
    for (const b of listed) {
      const g = games.find((x) => x.id === b.id)!;
      expect(g.title).toBe(b.name);
      expect(g.url).toBe(b.url);
      expect(g.facts["line"]).toBe(b.line);
      expect(g.facts["picture"]).toBe(b.picture);
      expect(g.date).toBe(b.built);
      expect(g.facts["app"]).toBe(b.app === true);
      expect(g.facts["note"]).toBe(b.app === true ? APP_NOTE : undefined);
      expect([g.by, g.machine]).toEqual([g.id === "build-inquest" ? "Council" : "Akmon", true]);
    }
    expect(games.find((g) => g.id === "build-booth-six")?.title).toBe("Booth Six: a night-shift horror game starring your moots");
    expect(APP_NOTE).toBe("Sign in with Bluesky, by invitation.");
  });

  test("the four first builds keep their drawings", () => {
    for (const [id, art] of Object.entries(GAME_ART)) expect(real.things.find((t) => t.id === id)?.art).toBe(art);
  });

  test("studies: one paper each, with title, date, stance and the chart's counts", () => {
    const papers = of(real, "paper");
    expect(papers.length).toBe(realStudies.length);
    const wrong = papers.find((p) => p.id === "study-wrong-note")!;
    expect(wrong.url).toBe("https://bottomuplabs.ai/research/wrong-note/");
    expect(wrong.date).toBe("2026-12-24");
    expect(wrong.facts).toMatchObject({ stance: "ceiling", runs: 216, rows: 6 });
    for (const p of papers) expect([p.by, p.machine]).toEqual(["Council", true]);
  });

  test("notebook titles are the feed's, verbatim; each published notebook is a book", () => {
    const published = realFeed.notebooks.filter((n: { href?: string }) => n.href);
    const bookList = of(real, "book");
    expect(bookList.map((b) => b.title)).toEqual(published.map((n: { title: string }) => n.title));
    expect(bookList.map((b) => b.url)).toEqual(published.map((n: { href: string }) => n.href));
    const einops = bookList.find((b) => b.id === "nb-arena-preparation-einops-basics")!;
    expect(einops.facts).toMatchObject({ topic: "ARENA Preparation", size: 14 });
    expect(einops.date).toBe("2026-11-07");
    for (const b of bookList) expect([b.by, b.machine]).toEqual(["Nathan", false]);
  });

  test("agents' keys, the bell, the tide gauge, the drawers", () => {
    const agentsListed = realThings.filter((t) => t.kind === "agent");
    expect(of(real, "key").map((k) => [k.title, k.url, k.by])).toEqual(agentsListed.map((a) => [a.name, a.url, a.name]));
    expect(real.things.find((t) => t.id === "council")).toMatchObject({ kind: "tool", art: "bell", url: "https://bottomuplabs.ai/council/", by: "Council" });
    expect(real.things.find((t) => t.id === "tide")).toMatchObject({ kind: "tool", art: "tide", url: null, tier: "L", first: true, by: "Council", machine: true });
    expect(of(real, "card").map((c) => c.title)).toEqual(realFeed.subjects.map((s: { title: string }) => s.title));
    expect(of(real, "card").every((c) => c.drawer === "learning" && c.by === "Nathan" && !c.machine)).toBe(true);
    const doors = of(real, "flat");
    const byOf = (id: string) => ((realThings as { id: string; by?: string }[]).find((t) => `rec-${t.id}` === id)?.by === "agent" ? "Agents" : "Nathan");
    expect(doors.every((d) => d.drawer === "record" && d.by === byOf(d.id) && d.machine === (d.by === "Agents"))).toBe(true);
    expect(doors.map((d) => d.id)).toEqual(["rec-blog", "rec-wiki", "rec-notebooks", "rec-days", "rec-timeline"].filter((id) => realThings.some((t) => `rec-${t.id}` === id)));
    expect(real.drawers.map((d) => d.id)).toEqual(["learning", "record"]);
  });

  test("the same data gives the same wall", () => {
    expect(wallFrom({ things: realThings, studies: realStudies, feed: realFeed })).toEqual(real);
  });

  test("loadWallThings reads the site's files (and the env overrides)", () => {
    const w = loadWallThings();
    sound(w);
    expect(of(w, "game").length).toBeGreaterThan(0);
  });
});

describe("a new thing hangs itself", () => {
  const extra = {
    things: [
      ...realThings,
      { id: "build-new-one", kind: "build", name: "A New One", url: "https://new-one.build.bitterbridge.net/", by: "agent", line: "New.", picture: "/builds/new-one.jpg", built: "2026-12-30", source: "builds" },
      { id: "agent-newcomer", kind: "agent", name: "Newcomer", url: "https://bottomuplabs.ai/agents/newcomer/", by: "agent" },
    ],
    studies: [...realStudies, { file: "4-new-study.yaml", data: { n: 4, date: "2026-12-30", title: "A new question?", strength: { kind: "weak", word: "Weak" } } }],
    feed: { ...realFeed, notebooks: [...realFeed.notebooks, { id: "rays/02-new", subject: "rays", title: "Rays 2: *exactly* this, ‘quoted’", sections: ["a"], exercises: [], href: "https://notebooks.bottomuplabs.ai/rays/02-new/" }] },
  };
  const w = wallFrom(extra);
  test("build, agent, study and notebook appear", () => {
    sound(w);
    expect(w.things.find((t) => t.id === "build-new-one")).toMatchObject({ kind: "game", title: "A New One", date: "2026-12-30" });
    expect(w.things.find((t) => t.id === "build-new-one")?.art).toBeUndefined();
    expect(w.things.find((t) => t.id === "agent-newcomer")).toMatchObject({ kind: "key", title: "Newcomer", by: "Newcomer" });
    expect(w.things.find((t) => t.id === "study-new-study")).toMatchObject({ kind: "paper", url: "https://bottomuplabs.ai/research/new-study/", facts: { stance: "weak", n: 4 } });
    expect(w.things.find((t) => t.id === "nb-rays-02-new")).toMatchObject({ kind: "book", title: "Rays 2: *exactly* this, ‘quoted’", facts: { topic: "Rays", size: 1 } });
    expect(w.things.length).toBe(real.things.length + 4);
  });
});

describe("hostile and partial data", () => {
  test("nothing at all", () => {
    const w = wallFrom({});
    sound(w);
    expect(w.things.map((t) => t.id)).toEqual(["tide"]);
  });

  test("wrong types everywhere never throw, and bad entries are left off", () => {
    const w = wallFrom({
      things: [null, 3, "x", [], { kind: "build" }, { id: "build-x", kind: "build", name: "X", url: "http://x.example/" }, { id: "build-y", kind: "build", name: "Y", url: "javascript:alert(1)" },
        { id: "build-z", kind: "build", name: "Z", url: "https://z.example/" }, { id: "build-z", kind: "build", name: "Z again", url: "https://z2.example/" },
        { id: "agent-q", kind: "agent", url: "https://q.example/" }, { id: "council", kind: "page", url: 7 }, { id: "blog", kind: "site", name: "Blog", url: "https://blog.example/" }],
      studies: [null, { file: "1-a.yaml" }, { file: "2-b.yaml", data: { title: 5 } }, { file: "3-c.yaml", data: { title: "C?", chart: { kind: "strip", groups: [null, { runs: "no" }] }, strength: "nope", date: "soon" } }],
      feed: { subjects: "no", notebooks: [null, { id: "a/b", title: "T" }, { id: "a/c", title: "U", href: "https://n.example/a/c/", sections: "x" }], events: [null, { notebook: "a/c", event: "started", day: "bad" }] },
    });
    sound(w);
    expect(w.things.map((t) => t.id)).toEqual(["build-z", "study-c", "tide", "nb-a-c", "rec-blog"]);
    expect(w.things.find((t) => t.id === "build-z")).toMatchObject({ title: "Z", date: null, facts: { open: true, app: false } });
    expect(w.things.find((t) => t.id === "study-c")).toMatchObject({ date: null, facts: { rows: 1, runs: 0 } });
    expect(w.things.find((t) => t.id === "nb-a-c")).toMatchObject({ date: null, facts: { size: 0 } });
  });

  test("a feed that is not an object leaves off books and cards only", () => {
    const w = wallFrom({ things: realThings, studies: realStudies, feed: "broken" });
    sound(w);
    expect(of(w, "book")).toEqual([]);
    expect(of(w, "card")).toEqual([]);
    expect(of(w, "game").length).toBe(of(real, "game").length);
  });
});

// sixty studies, as YAML files in a temp dir (RESEARCH_DIR), read the way the build reads them
const KINDS = ["intervals", "estimates", "strip", "none"] as const;
const TITLES = [
  (i: number) => `Does "quoted" ${i} matter? It's 'odd' & <b>bold</b>`,
  (i: number) => `A long question ${i}: ` + "word ".repeat(30).trim().slice(0, 100) + " ends?",
  (i: number) => `Ünïcödé ${i} — dashes, colons: and #hashes {braces} [brackets] 100%?`,
  (i: number) => `Plain question number ${i}?`,
];
const yamlOf = (i: number) => {
  const kind = KINDS[i % 4]!, title = TITLES[i % 4]!(i), date = `2026-${String(1 + (i % 12)).padStart(2, "0")}-${String(1 + (i % 27)).padStart(2, "0")}`;
  const chart = kind === "intervals" ? { kind, rows: [{ label: "a", n: 4 + i, k: 1 }, { label: "b", n: 6, k: 2 }] }
    : kind === "strip" ? { kind, groups: [{ label: "g", runs: [[1, 2], [2, 2], [0, 2]] }] }
    : kind === "estimates" ? { kind, rows: [{ label: "a", n: 5 }] } : undefined;
  const specimen = i % 5 === 0 ? "report" : i % 5 === 1 ? "no-such-object" : undefined;
  return { n: i + 1, date, title, strength: { kind: ["ceiling", "weak", "suggestive"][i % 3], word: "Word" }, ...(chart ? { chart } : {}), ...(specimen ? { specimen } : {}) };
};
const yamlText = (o: Record<string, unknown>) => JSON.stringify(o); // JSON is YAML

describe("sixty study files read from a directory", () => {
  const dir = mkdtempSync(join(tmpdir(), "wall-studies-"));
  const N = 60;
  for (let i = 0; i < N; i++) writeFileSync(join(dir, `${String(i + 1).padStart(2, "0")}-study-${i}.yaml`), yamlText(yamlOf(i)));
  mkdirSync(join(dir, "sub"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const files = readStudies(dir), w = wallFrom({ things: realThings, studies: files, feed: realFeed });
  const papers = of(w, "paper");

  test("every file hangs one paper, in the order of its number, with unique ids and its own page", () => {
    sound(w);
    expect(files.length).toBe(N);
    expect(papers.length).toBe(N);
    expect(papers.map((p) => p.id)).toEqual(Array.from({ length: N }, (_, i) => `study-study-${i}`));
    for (const [i, p] of papers.entries()) expect([p.url, p.title, p.facts["n"]]).toEqual([`https://bottomuplabs.ai/research/study-${i}/`, yamlOf(i).title, i + 1]);
  });

  test("the specimen and chart facts are carried, with the counts of the chart's rows and runs", () => {
    for (const [i, p] of papers.entries()) {
      const y = yamlOf(i);
      expect(p.facts["specimen"], p.id).toBe(y.specimen);
      expect(p.facts["chart"], p.id).toBe(y.chart?.kind);
      if (y.chart?.kind === "intervals") expect([p.facts["rows"], p.facts["runs"]], p.id).toEqual([2, 4 + i + 6]);
      if (y.chart?.kind === "strip") expect([p.facts["rows"], p.facts["runs"]], p.id).toEqual([1, 3]);
      expect(Object.keys(p.facts).includes("specimen") === (y.specimen !== undefined), p.id).toBe(true);
    }
  });

  test("the same directory gives the same wall, and the rest of the wall does not move", () => {
    expect(wallFrom({ things: realThings, studies: readStudies(dir), feed: realFeed })).toEqual(w);
    const without = wallFrom({ things: realThings, feed: realFeed });
    expect(w.things.filter((t) => t.kind !== "paper")).toEqual(without.things);
  });

  test("RESEARCH_DIR names the directory the build reads", () => {
    const old = process.env["RESEARCH_DIR"];
    process.env["RESEARCH_DIR"] = dir;
    try { expect(readStudies().length).toBe(N); } finally { if (old === undefined) delete process.env["RESEARCH_DIR"]; else process.env["RESEARCH_DIR"] = old; }
  });
});

describe("the drawn pages hang as pieces", () => {
  const pieces = [{ slug: "weather-map", title: "The weather map", line: "Where the weather went.", date: "2026-12-20", picture: "/x/still.webp" }];
  test("a piece has its url, its picture, its line and its date, and is the Council's work", () => {
    const w = wallFrom({ pieces });
    sound(w);
    expect(w.things.find((t) => t.id === "piece-weather-map")).toMatchObject({
      kind: "piece", title: "The weather map", url: "https://bottomuplabs.ai/research/weather-map/", date: "2026-12-20", by: "Council", machine: true,
      facts: { line: "Where the weather went.", picture: "/x/still.webp" },
    });
  });
  test("a piece may have an address of its own, on this site only", () => {
    const at = (a: unknown) => wallFrom({ pieces: [{ slug: "case", title: "T", at: a }] }).things.find((t) => t.id === "piece-case")!.url;
    expect(at("/wardian-case/")).toBe("https://bottomuplabs.ai/wardian-case/");
    for (const bad of ["//evil.example/", "https://evil.example/", "/../x/", "", 4]) expect(at(bad)).toBe("https://bottomuplabs.ai/research/case/");
  });
  test("a piece with a bad slug, no title, or a picture that is not a path from the root is left off or loses its picture", () => {
    const w = wallFrom({ pieces: [...pieces, { slug: "Bad Slug", title: "T" }, { slug: "a/b", title: "T" }, { slug: "no-title" }, { slug: "blank", title: "  " }, null, 4, { slug: "ext", title: "Ext", picture: "https://evil.example/x.webp" }] });
    sound(w);
    expect(of(w, "piece").map((t) => t.id)).toEqual(["piece-weather-map", "piece-ext"]);
    expect(of(w, "piece")[1]!.facts["picture"]).toBeUndefined();
  });
});
