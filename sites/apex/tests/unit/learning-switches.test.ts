import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { FIXTURE_FEED, REAL_FEED, feedPath, hasFeed } from "../../src/lib/learning-feed.mjs";
import { words } from "../../src/lib/learning-words";

afterEach(() => vi.unstubAllEnvs());

test("without LEARNING_FEED the window reads the published feed, never the fixture", () => {
  vi.stubEnv("LEARNING_FEED", "");
  expect(feedPath()).toMatch(new RegExp(`${REAL_FEED.replace(/[./]/g, "\\$&")}$`));
  expect(feedPath()).not.toContain("fixtures");
});

test("LEARNING_FEED names the fixture for the tests, and a missing file it names is an error", () => {
  vi.stubEnv("LEARNING_FEED", FIXTURE_FEED);
  expect(hasFeed()).toBe(true);
  vi.stubEnv("LEARNING_FEED", "tests/fixtures/learning/nope.json");
  expect(() => feedPath()).toThrow(/does not exist/);
});

test("his words show unless hidden; a hidden or missing entry leaves only the page's label", () => {
  const entry = (hide: boolean) => ({ data: { description: "His line.", hide } });
  expect(words(entry(false), "Label.")).toEqual({ description: "His line.", show: true });
  expect(words(entry(true), "Label.")).toEqual({ description: "Label.", show: false });
  expect(words(undefined, "Label.")).toEqual({ description: "Label.", show: false });
});

test("every words file carries its one-line switch", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));
  const all = files("src/content/learning");
  expect(all.length).toBeGreaterThan(2);
  for (const f of all) expect(readFileSync(f, "utf8")).toMatch(/^hide: (true|false)$/m);
});
