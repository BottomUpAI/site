// One-time check that the migration into content/timeline/ lost nothing: every
// entry of the blog's old timeline JSON and of about.md's `timeline:` block is
// in entries.json, and the view reproduces the post. Deleted with
// tools/timeline/migrate.mjs once the migration is committed.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { parse } from "yaml";
import { loadEntries, loadView } from "@bottomuplabs/ui/timeline/load";

const OLD = fileURLToPath(new URL("../../src/content/timelines/learning-before-boot-camp.json", import.meta.url));
const ABOUT = fileURLToPath(new URL("../../../apex/src/content/pages/about.md", import.meta.url));

type OldEntry = { date: unknown; end?: unknown; era: string; kind: string; title: string; description: string; source: unknown[] };
const old = JSON.parse(readFileSync(OLD, "utf8")) as { title: string; note: string; eras: unknown[]; entries: OldEntry[] };
const about = (parse(readFileSync(ABOUT, "utf8").split(/^---$/m)[1]!) as { timeline: { date: string; title: string; href?: string; detail: string }[] }).timeline;
const entries = loadEntries();
const byTitle = new Map(entries.map((e) => [e.title, e]));
const point = (date: string) => {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month, day };
};

describe("the timeline migration", () => {
  test("there are 51 entries: 47 from the blog, 5 from About, BlueDot AGI Strategy merged", () => {
    expect(old.entries).toHaveLength(47);
    expect(about).toHaveLength(5);
    expect(entries).toHaveLength(51);
  });

  test("every blog entry is in entries.json with the same date, end, kind, title, description and source", () => {
    for (const e of old.entries.filter((e) => e.title !== "BlueDot AGI Strategy")) {
      const now = byTitle.get(e.title);
      expect(now, e.title).toBeDefined();
      expect({ date: now!.date, end: now!.end, kind: now!.kind, title: now!.title, description: now!.description, source: now!.source }, e.title).toEqual({
        date: e.date,
        end: e.end,
        kind: e.kind,
        title: e.title,
        description: e.description,
        source: e.source,
      });
      expect(now!.tags).toEqual(["learning"]);
      expect("era" in now!).toBe(false);
    }
  });

  test("every about.md entry is in entries.json with the same date, title, href and detail as description", () => {
    for (const a of about) {
      const now = byTitle.get(a.title);
      expect(now, a.title).toBeDefined();
      expect({ date: now!.date, title: now!.title, href: now!.href, description: now!.description }).toEqual({
        date: point(a.date),
        title: a.title,
        href: a.href,
        description: a.detail,
      });
      expect(now!.source.at(-1)).toEqual({ name: "BottomUpAI/site", detail: expect.stringMatching(/^about\.md timeline, commit [0-9a-f]{7}$/) });
    }
  });

  test("BlueDot AGI Strategy is one entry, with both sources", () => {
    const merged = entries.filter((e) => /AGI Strategy/.test(e.title));
    expect(merged).toHaveLength(1);
    const blog = old.entries.find((e) => e.title === "BlueDot AGI Strategy")!;
    expect(merged[0]!.id).toBe("bluedot-agi-strategy");
    expect(merged[0]!.date).toEqual(blog.date);
    expect(merged[0]!.kind).toBe("course");
    expect(merged[0]!.tags).toEqual(["ai-safety", "learning"]);
    expect(merged[0]!.source).toEqual([...blog.source, { name: "BottomUpAI/site", detail: "about.md timeline, commit f1707d1" }]);
  });

  test("the About entries' ids and kinds", () => {
    const of = (id: string) => entries.find((e) => e.id === id);
    expect(of("bluedot-technical-ai-safety")).toMatchObject({ kind: "course", tags: ["ai-safety", "learning"] });
    for (const id of ["apart-collusion-sprint", "swarm-weight-reading", "apart-epistemics-sprint"])
      expect(of(id), id).toMatchObject({ kind: "project", tags: ["ai-safety", "research"] });
  });

  test("ai-safety is exactly the five About entries", () => {
    expect(entries.filter((e) => e.tags.includes("ai-safety")).map((e) => e.title).sort()).toEqual(about.map((a) => a.title).sort());
  });

  test("view reproduces the post: 47 entries, same eras, nothing after 2026-10-21", () => {
    const view = loadView("learning-before-boot-camp");
    expect(view.title).toBe(old.title);
    expect(view.note).toBe(old.note);
    expect(view.eras).toEqual(old.eras);
    expect(view.entries).toHaveLength(47);
    expect(view.entries.map((e) => e.title)).toEqual(old.entries.map((e) => (e.title === "BlueDot AGI Strategy" ? "BlueDot Impact: AGI Strategy" : e.title)));
    expect(view.entries.map((e) => e.era)).toEqual(old.entries.map((e) => e.era));
    const count = (era: string) => view.entries.filter((e) => e.era === era).length;
    expect({ tutorials: count("tutorials"), planned: count("planned"), katas: count("katas"), methods: count("methods") }).toEqual({
      tutorials: 8,
      planned: 8,
      katas: 12,
      methods: 19,
    });
  });

  test("all authors are Claude and no entry is private", () => {
    for (const e of entries) {
      expect(e.author, e.id).toBe("Claude");
      expect(e.visibility, e.id).toBeUndefined();
    }
  });
});
