// The quoting workflow: new-quote.mjs writes one store entry per piece of agent text.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { writeEntry } from "../tools/authorship/new-quote.mjs";
import { loadStore, storePath } from "../packages/ui/src/authorship/store.ts";

const CLI = fileURLToPath(new URL("../tools/authorship/new-quote.mjs", import.meta.url));
const scratch = () => mkdtempSync(join(tmpdir(), "new-quote-"));
const run = (args, input, storeDir) =>
  spawnSync(process.execPath, [CLI, ...args], { input, encoding: "utf8", env: { ...process.env, STORE_DIR: storeDir, PATH: "/nonexistent" , NODE_NO_WARNINGS: "1" } });

test("writes a loadable entry", () => {
  const dir = scratch();
  try {
    const { id, tag } = writeEntry(dir, { by: "Claude Code", model: "claude-opus-5-5", source: "session abc", made: "2026-12-21" }, "A line of agent text.\n\nAnd another.");
    assert.equal(tag, `<!-- quote:${id} -->`);
    assert.ok(existsSync(storePath(dir, id)));
    const entry = loadStore(dir).get(id);
    assert.equal(entry.by, "Claude Code");
    assert.equal(entry.model, "claude-opus-5-5");
    assert.equal(entry.source, "session abc");
    assert.equal(entry.made, "2026-12-21");
    assert.equal(entry.body, "A line of agent text.\n\nAnd another.");
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("round-trips awkward text in metadata and body", () => {
  const dir = scratch();
  try {
    const body = "---\nnot front matter\n---\n\nColons: and # hashes";
    const { id } = writeEntry(dir, { by: "Claude", source: 'a "quoted": source # here' }, body);
    const entry = loadStore(dir).get(id);
    assert.equal(entry.source, 'a "quoted": source # here');
    assert.equal(entry.body, body);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("refuses without by", () => {
  const dir = scratch();
  try {
    assert.throws(() => writeEntry(dir, {}, "text"), /by/);
    assert.throws(() => writeEntry(dir, { by: "  " }, "text"), /by/);
    assert.throws(() => writeEntry(dir, { by: "Claude" }, "  \n"), /empty|body/i);
    const result = run([], "text", dir);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /--by/);
    assert.equal(existsSync(join(dir, "0")), false);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("never overwrites an existing id", () => {
  const dir = scratch();
  try {
    const id = "0b7c8f2e-3a4d-4c1b-9e6f-1a2b3c4d5e6f";
    mkdirSync(join(dir, "0", "b"), { recursive: true });
    writeFileSync(storePath(dir, id), "keep me");
    assert.throws(() => writeEntry(dir, { by: "Claude" }, "text", () => id), /exists/);
    assert.equal(readFileSync(storePath(dir, id), "utf8"), "keep me");
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("the command writes the entry and prints the tag", () => {
  const dir = scratch();
  try {
    const result = run(["--by", "Claude Code", "--model", "m", "--made", "2026-12-21"], "Body from stdin.\n", dir);
    assert.equal(result.status, 0, result.stderr);
    const tag = result.stdout.trim();
    const id = /^<!-- quote:([0-9a-f-]{36}) -->$/.exec(tag)?.[1];
    assert.ok(id, tag);
    assert.equal(loadStore(dir).get(id).body, "Body from stdin.");
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("refuses a source that is a session id or a claude.ai link", () => {
  const dir = scratch();
  try {
    for (const source of ["https://claude.ai/code/session_01abc", "0b7c8f2e-3a4d-4c1b-9e6f-1a2b3c4d5e6f", "session 0B7C8F2E-3A4D-4C1B-9E6F-1A2B3C4D5E6F"]) {
      assert.throws(() => writeEntry(dir, { by: "Claude", source }, "text"), /plain description/);
    }
    assert.ok(writeEntry(dir, { by: "Claude", source: "conversation with Nathan, the authorship brainstorm" }, "text").id);
    assert.equal(loadStore(dir).size, 1);
  } finally {
    rmSync(dir, { recursive: true });
  }
});
