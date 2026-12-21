import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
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
  assert.equal(tagAt(line, 10), ID);
  assert.equal(tagAt(line, 0), undefined);
  assert.equal(tagAt(line, line.length - 1), undefined);
  assert.equal(tagAt("<!-- begin-quote by=\"x\" -->", 5), undefined);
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
