import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, readdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { loadJournals, nyDay, readEntry, syncJournals } from "../journals.mjs";

const entry = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ $type: "net.hellholt.agent.entry", title: "T", body: "B", createdAt: "2026-12-26T03:00:00Z", lang: "en", tags: ["learned", "x"], links: ["https://example.org/a"], ...over });
const KEY = "fixturekeyaaa";
const KEY2 = "fixturekeybbb";
const CLEARED = JSON.stringify([KEY, KEY2]);

describe("readEntry", () => {
  test("reads a filed entry: the first tag is the kind, the day is New York's", () => {
    const e = readEntry(entry(), "detent", KEY);
    expect(e).toMatchObject({ handle: "detent", rkey: KEY, kind: "learned", tags: ["x"], day: "2026-12-25" });
    expect(nyDay("2026-12-26T05:00:00Z")).toBe("2026-12-26");
  });
  test.each([
    ["an unknown field", { held: true }],
    ["another type", { $type: "app.bsky.feed.post" }],
    ["a two-line title", { title: "a\nb" }],
    ["an empty body", { body: " " }],
    ["a local time", { createdAt: "2026-12-26T03:00:00" }],
    ["nine tags", { tags: Array(9).fill("t") }],
    ["an IPv4 address", { body: "it was 192.0.2.7 at home" }],
    ["a long token", { body: `key ${"a".repeat(45)}` }],
    ["a private key", { body: "-----BEGIN OPENSSH PRIVATE KEY-----" }],
    ["the word ntfy", { body: "the ntfy topic" }],
    ["a control character", { body: "bell \u0007" }],
    ["an address in a link", { links: ["https://192.0.2.7/x"] }],
  ])("refuses %s", (_, over) => {
    expect(() => readEntry(entry(over), "detent", KEY)).toThrow(/journals\/detent/);
  });
  test("refuses a bad handle, a bad key and text that is not JSON", () => {
    expect(() => readEntry(entry(), "../x", KEY)).toThrow();
    expect(() => readEntry(entry(), "detent", "not-a-key")).toThrow();
    expect(() => readEntry("{", "detent", KEY)).toThrow(/not JSON/);
  });
});

function council(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "council-"));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, name, ".."), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  return dir;
}
/** A site's journals folder holding only the cleared list. */
function site(cleared = CLEARED) {
  const to = join(mkdtempSync(join(tmpdir(), "site-")), "journals");
  mkdirSync(to, { recursive: true });
  writeFileSync(join(to, "cleared.json"), cleared);
  return to;
}
const AGENTS = JSON.stringify({ agents: { rook: { home: "clog" }, detent: { home: "files" }, lintel: { home: "files" } } });

describe("syncJournals", () => {
  test("copies entries of files-journals only, never held/, reviewed.json or Rook's, and writes the roster", () => {
    const from = council({
      "journals/agents.json": AGENTS,
      [`journals/detent/entries/${KEY}.json`]: entry(),
      "journals/detent/held/3n5aaaaaaaaaa.json": '{"secret":"never"}',
      "journals/detent/reviewed.json": "[]",
      [`journals/rook/entries/${KEY}.json`]: entry(),
    });
    const to = site();
    expect(syncJournals(from, to)).toEqual({ added: [`detent/${KEY}.json`], removed: [], same: 0, waiting: 0 });
    syncJournals(from, to, true);
    expect(readFileSync(join(to, `detent/${KEY}.json`), "utf8")).toBe(entry());
    expect(JSON.parse(readFileSync(join(to, "agents.json"), "utf8"))).toEqual({ agents: ["detent", "lintel"] });
    expect(existsSync(join(to, "detent/held"))).toBe(false);
    expect(loadJournals(to).entries.map((e) => e.rkey)).toEqual([KEY]);
    expect(syncJournals(from, to).same).toBe(1);
  });
  test("an entry that differs from its copy is an error, and one that left the council's tree leaves the site", () => {
    const from = council({ "journals/agents.json": AGENTS, [`journals/detent/entries/${KEY}.json`]: entry() });
    const to = site();
    syncJournals(from, to, true);
    writeFileSync(join(from, `journals/detent/entries/${KEY}.json`), entry({ body: "edited" }));
    expect(() => syncJournals(from, to)).toThrow(/never edited/);
    const empty = council({ "journals/agents.json": AGENTS });
    expect(syncJournals(empty, to, true).removed).toEqual([`detent/${KEY}.json`]);
  });
  test("an entry the checks refuse stops the sync", () => {
    const from = council({ "journals/agents.json": AGENTS, [`journals/detent/entries/${KEY}.json`]: entry({ body: "at 192.0.2.7" }) });
    expect(() => syncJournals(from, site())).toThrow(/IPv4/);
  });
  test("default is not public: with no cleared list nothing is copied, and the others are only counted", () => {
    const from = council({ "journals/agents.json": AGENTS, [`journals/detent/entries/${KEY}.json`]: entry(), [`journals/lintel/entries/${KEY2}.json`]: entry() });
    const none = join(mkdtempSync(join(tmpdir(), "site-")), "journals");
    expect(syncJournals(from, none, true)).toEqual({ added: [], removed: [], same: 0, waiting: 2 });
    expect(loadJournals(none).entries).toEqual([]);
    const some = site(JSON.stringify([KEY2]));
    const r = syncJournals(from, some, true);
    expect(r).toEqual({ added: [`lintel/${KEY2}.json`], removed: [], same: 0, waiting: 1 });
    expect(existsSync(join(some, "detent"))).toBe(false);
  });
  test("what waits is never written: not its id, title or text, anywhere in the site folder", () => {
    const from = council({ "journals/agents.json": AGENTS, [`journals/detent/entries/${KEY}.json`]: entry({ title: "WAITING-TITLE", body: "WAITING-BODY" }), [`journals/lintel/entries/${KEY2}.json`]: entry() });
    const to = site(JSON.stringify([KEY2]));
    syncJournals(from, to, true);
    const all: string[] = [];
    const walk = (d: string) => readdirSync(d, { withFileTypes: true }).forEach((f) => (f.isDirectory() ? walk(join(d, f.name)) : all.push(f.name, readFileSync(join(d, f.name), "utf8"))));
    walk(to);
    expect(all.join("\n")).not.toMatch(new RegExp(`${KEY}|WAITING`));
  });
  test("an entry whose id leaves the cleared list leaves the site at the next sync", () => {
    const from = council({ "journals/agents.json": AGENTS, [`journals/detent/entries/${KEY}.json`]: entry() });
    const to = site();
    syncJournals(from, to, true);
    writeFileSync(join(to, "cleared.json"), "[]");
    expect(syncJournals(from, to, true)).toMatchObject({ removed: [`detent/${KEY}.json`], waiting: 1 });
  });
});

describe("loadJournals", () => {
  test("a folder off the roster, or a stray file, fails the build with every problem", () => {
    const dir = council({ "agents.json": '{"agents":["detent"]}', "cleared.json": CLEARED, [`detent/${KEY}.json`]: entry(), "lintel/x.json": "{}", "detent/notes.txt": "x" });
    expect(() => loadJournals(dir)).toThrow(/lintel: not on the roster/);
    expect(() => loadJournals(dir)).toThrow(/notes\.txt/);
  });
  test("newest first", () => {
    const dir = council({ "agents.json": '{"agents":["detent"]}', "cleared.json": CLEARED, [`detent/${KEY}.json`]: entry(), [`detent/${KEY2}.json`]: entry({ createdAt: "2026-12-26T09:00:00Z" }) });
    expect(loadJournals(dir).entries.map((e) => e.rkey)).toEqual([KEY2, KEY]);
  });
  test("the build refuses an entry that is not on the cleared list, and one with no list at all", () => {
    const dir = council({ "agents.json": '{"agents":["detent"]}', "cleared.json": JSON.stringify([KEY]), [`detent/${KEY}.json`]: entry(), [`detent/${KEY2}.json`]: entry() });
    expect(() => loadJournals(dir)).toThrow(new RegExp(`${KEY2}.json: not on the cleared list`));
    expect(() => loadJournals(council({ "agents.json": '{"agents":["detent"]}', [`detent/${KEY}.json`]: entry() }))).toThrow(/not on the cleared list/);
  });
  test("the cleared list is ids and nothing else", () => {
    for (const bad of ['{"cleared":[]}', '["x"]', "[1]", `["${KEY}","${KEY}"]`]) expect(() => loadJournals(council({ "agents.json": '{"agents":["detent"]}', "cleared.json": bad }))).toThrow(/cleared\.json/);
  });
});
