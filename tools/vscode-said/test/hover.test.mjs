import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { writeEntry } from "../../authorship/new-quote.mjs";
import { findStore, hoverFor, hoverText, parseEntry, tagAt } from "../hover.mjs";

const ID = "c1000000-1111-4222-8333-444455556666";
const entryFile = `---
id: ${ID}
by: Claude
model: "claude-opus-5-5"
source: 'a fixture: conversation'
made: 2026-12-21
---

First line.
Second line.
`;

const store = () => {
  const root = mkdtempSync(join(tmpdir(), "said-"));
  mkdirSync(join(root, "content", "store", "c", "1"), { recursive: true });
  writeFileSync(join(root, "content", "store", "c", "1", `${ID}.md`), entryFile);
  mkdirSync(join(root, "content", "posts"), { recursive: true });
  return root;
};

test("parseEntry reads plain, double- and single-quoted values and the body", () => {
  const entry = parseEntry(entryFile);
  assert.equal(entry.by, "Claude");
  assert.equal(entry.model, "claude-opus-5-5");
  assert.equal(entry.source, "a fixture: conversation");
  assert.equal(entry.made, "2026-12-21");
  assert.equal(entry.body, "First line.\nSecond line.");
});

test("parseEntry returns undefined without front matter", () => {
  assert.equal(parseEntry("just text"), undefined);
});

test("hoverText shows by, model, source, made and the body", () => {
  const text = hoverText(parseEntry(entryFile));
  for (const part of ["Claude", "claude-opus-5-5", "a fixture: conversation", "2026-12-21", "First line.\nSecond line."]) {
    assert.ok(text.includes(part), part);
  }
});

test("hoverText omits absent fields and cuts the body at 20 lines", () => {
  const body = Array.from({ length: 25 }, (_, i) => `line ${i + 1}`).join("\n");
  const text = hoverText({ id: ID, by: "Claude", body });
  assert.ok(text.includes("line 20"));
  assert.ok(!text.includes("line 21"));
  assert.ok(text.includes("5 more lines"));
  assert.ok(!/model|source|made/i.test(text.split("line 1")[0]));
});

test("tagAt finds the uuid when the position is inside a quote tag, else undefined", () => {
  const line = `before <!-- quote:${ID} --> after`;
  assert.deepEqual(tagAt(line, 10), { id: ID, start: 7, end: 7 + `<!-- quote:${ID} -->`.length });
  assert.equal(tagAt(line, 0), undefined);
  assert.equal(tagAt(line, line.length - 1), undefined);
  assert.equal(tagAt("<!-- begin-quote by=\"x\" -->", 5), undefined);
});

test("tagAt accepts whitespace after quote:, as the build and the guard do", () => {
  const tag = `<!-- quote: ${ID} -->`;
  assert.deepEqual(tagAt(tag, 12), { id: ID, start: 0, end: tag.length });
  const tab = `<!--quote:\t${ID}-->`;
  assert.deepEqual(tagAt(tab, 12), { id: ID, start: 0, end: tab.length });
});

test("findStore walks up from a document to the folder holding content/store", () => {
  const root = store();
  assert.equal(findStore(join(root, "content", "posts", "a.md")), join(root, "content", "store"));
  assert.equal(findStore(join(tmpdir(), "nowhere-at-all", "a.md")), undefined);
});

test("hoverFor reads the entry, and says so plainly when it is missing", () => {
  const root = store();
  const doc = join(root, "content", "posts", "a.md");
  assert.ok(hoverFor(doc, ID).includes("First line."));
  const other = "d1000000-1111-4222-8333-444455556666";
  assert.equal(hoverFor(doc, other), `No store entry for ${other}`);
  assert.equal(hoverFor(join(tmpdir(), "nowhere-at-all", "a.md"), other), `No store entry for ${other}`);
});

test("hoverFor does not throw on a malformed entry", () => {
  const root = store();
  writeFileSync(join(root, "content", "store", "c", "1", `${ID}.md`), "no front matter");
  assert.match(hoverFor(join(root, "content", "posts", "a.md"), ID), /unreadable/i);
});

test("round trip: what writeEntry stores, parseEntry reads back exactly", () => {
  const sources = [
    "x".repeat(200),
    `say "hi": ${"word ".repeat(40)}`.trim(),
    "colon: here, # hash, and 'apostrophes' too",
    "it's a back\\slash path C:\\temp\\x and \\n literal",
    "- leading dash, ends with colon:",
    "a \"double\" and 'single' mix",
    "bell\x07 bs\b esc\x1b vt\v ff\f nul\0 nel\x85 ls\u2028 emoji 😀 tab\t end",
  ];
  for (const source of sources) {
    const dir = mkdtempSync(join(tmpdir(), "said-rt-"));
    const { id } = writeEntry(dir, { by: "Claude: the \"agent\"", model: "m # 1", source, made: "2026-12-21" }, "Body text.");
    const entry = parseEntry(readFileSync(join(dir, id.charAt(0), id.charAt(1), `${id}.md`), "utf8"));
    assert.equal(entry.source, source);
    assert.equal(entry.by, 'Claude: the "agent"');
    assert.equal(entry.model, "m # 1");
    assert.equal(entry.made, "2026-12-21");
    assert.equal(entry.body, "Body text.");
  }
});

test("writeEntry refuses metadata with a newline", () => {
  const dir = mkdtempSync(join(tmpdir(), "said-nl-"));
  for (const key of ["by", "model", "source", "made"]) {
    assert.throws(() => writeEntry(dir, { by: "Claude", [key]: "two\nlines" }, "text"), /single line/);
  }
});

test("a hand-written block or folded scalar is unreadable, not wrong text", () => {
  const block = `---\nid: ${ID}\nby: Claude\nsource: |-\n  one\n  two\n---\n\nBody\n`;
  const folded = `---\nid: ${ID}\nby: Claude\nsource: a long\n  continued line\n---\n\nBody\n`;
  const openQuote = `---\nid: ${ID}\nby: Claude\nsource: "starts here\n  and ends there"\n---\n\nBody\n`;
  for (const text of [block, folded, openQuote]) assert.equal(parseEntry(text), undefined);
  const root = store();
  writeFileSync(join(root, "content", "store", "c", "1", `${ID}.md`), block);
  assert.match(hoverFor(join(root, "content", "posts", "a.md"), ID), /unreadable/i);
});

test("a hand-written unknown escape is unreadable, a known one is decoded", () => {
  const entry = (source) => `---\nid: ${ID}\nby: Claude\nsource: "${source}"\n---\n\nBody\n`;
  assert.equal(parseEntry(entry("bad \\q escape")), undefined);
  assert.equal(parseEntry(entry("short \\u12")), undefined);
  assert.equal(parseEntry(entry("too big \\U00110000")), undefined);
  assert.equal(parseEntry(entry("\\a\\e\\_\\L\\P\\N\\U0001F600")).source, "\x07\x1b\xa0\u2028\u2029\x85😀");
});
