import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { GET } from "../../src/pages/timeline.json";

const FIXTURES = new URL("../fixtures/timeline", import.meta.url).pathname;

const saved = { dir: process.env.TIMELINE_DIR, his: process.env.HIS_TIMELINE_DIR };
const use = (dir: string, his = join(dir, "his")) => {
  process.env.TIMELINE_DIR = dir;
  process.env.HIS_TIMELINE_DIR = his;
};
beforeEach(() => use(FIXTURES));
afterEach(() => {
  for (const [key, value] of [["TIMELINE_DIR", saved.dir], ["HIS_TIMELINE_DIR", saved.his]] as const) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

const call = async (): Promise<Response> => GET({} as never) as Promise<Response>;

test("timeline.json is JSON: every public entry, oldest first, with its voice", async () => {
  const response = await call();
  expect(response.headers.get("Content-Type")).toMatch(/^application\/json/);
  const { entries } = (await response.json()) as { entries: { id: string; voice: string; words?: { markdown: string } }[] };
  expect(entries.map((e) => e.id)).toEqual([
    "fixture-year-only",
    "fixture-approx",
    "fixture-span",
    "fixture-day-job",
    "fixture-course",
    "fixture-sprint",
  ]);
  const span = entries.find((e) => e.id === "fixture-span")!;
  expect(span.voice).toBe("me");
  expect(span.words).toEqual({ markdown: "His own words about the span,\nacross *two* lines." });
  expect(entries.filter((e) => e.voice === "agent")).toHaveLength(5);
});

test("timeline.json has only public entries and no visibility private", async () => {
  const text = await (await call()).text();
  expect(text).not.toContain('"private"');

  const dir = mkdtempSync(join(tmpdir(), "timeline-json-"));
  mkdirSync(join(dir, "his"));
  const leaked = {
    id: "leaked",
    date: { year: 2026 },
    kind: "plan",
    title: "A private plan",
    description: "Never public.",
    author: "Claude",
    source: [{ name: "boot-camp" }],
    tags: ["learning"],
    visibility: "private",
  };
  writeFileSync(join(dir, "entries.json"), JSON.stringify({ entries: [leaked] }));
  use(dir);
  await expect(call()).rejects.toThrow(/leaked is private/);
});

test("timeline.json carries no file paths", async () => {
  const text = await (await call()).text();
  expect(text).not.toContain('"file"');
  expect(text).not.toContain(FIXTURES);
  expect(text).not.toMatch(/\.md"/);
});

// Darkdell is built from /timeline.json and from the blog's /days.json (the days left the blog for darkdell.net, these two stayed): same address, same shape.
test("timeline.json keeps its shape: {entries: [...]}, and each entry the keys it has always had", async () => {
  const body = (await (await call()).json()) as { entries: Record<string, unknown>[] };
  expect(Object.keys(body)).toEqual(["entries"]);
  const keys = new Set(body.entries.flatMap((e) => Object.keys(e)));
  // Every key any fixture entry carries; the schema (packages/ui/src/timeline/schema.ts) is the rest.
  expect([...keys].sort()).toEqual(["author", "date", "description", "end", "href", "id", "kind", "source", "tags", "title", "voice", "words"]);
  expect(Object.keys(body.entries.find((e) => e["id"] === "fixture-span")!)).toContain("words");
  expect(Object.keys((body.entries.find((e) => e["id"] === "fixture-span")!["words"]) as object)).toEqual(["markdown"]);
});
