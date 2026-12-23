// The one-time migration: migrate.mjs moves agent passages out of his posts into
// the store and leaves a quote tag in their place. Runs against temp fixtures only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { migrate, planMigration } from "../tools/authorship/migrate.mjs";
import { loadStore } from "../packages/ui/src/authorship/store.ts";

const CLI = fileURLToPath(new URL("../tools/authorship/migrate.mjs", import.meta.url));
const POST = "sites/blog/src/content/posts/post.md";

const AGENT_PARAGRAPH = "> The plan is the single place he looks each day.\n\n> - Goal one.\n>- Goal two.";
const BEFORE = "---\ntitle: \"Post\"\n---\nMy intro, written by me.\n\n";
const AFTER = "\n\nMy closing words, also mine.\n";
const POST_TEXT = `${BEFORE}${AGENT_PARAGRAPH}${AFTER}`;

/** A temp site root with the given files, plus an empty store directory beside it. */
const fixture = (files) => {
  const dir = mkdtempSync(join(tmpdir(), "migrate-"));
  const root = join(dir, "site");
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return { dir, root, store: join(dir, "store") };
};

const entry = (exact, extra = {}) => ({ file: POST, exact, by: "Claude Code", source: "Claude Code plan for the boot camp, Oct 21, 2026", made: "2026-10-21", ...extra });

const run = (args, f, manifest) => {
  const path = join(f.dir, "migration.json");
  writeFileSync(path, JSON.stringify(manifest));
  return spawnSync(process.execPath, [CLI, "--manifest", path, "--root", f.root, "--store", f.store, ...args], {
    encoding: "utf8",
    env: { ...process.env, NODE_NO_WARNINGS: "1" },
  });
};

test("replaces exactly one occurrence", () => {
  const f = fixture({ [POST]: POST_TEXT });
  try {
    const [result] = migrate(f.root, f.store, [entry(AGENT_PARAGRAPH)]);
    const text = readFileSync(join(f.root, POST), "utf8");
    assert.equal(text, `${BEFORE}<!-- quote:${result.id} -->${AFTER}`);
    const stored = loadStore(f.store).get(result.id);
    assert.equal(stored.by, "Claude Code");
    assert.equal(stored.source, "Claude Code plan for the boot camp, Oct 21, 2026");
    assert.equal(stored.made, "2026-10-21");
    assert.equal(stored.model, undefined);
  } finally {
    rmSync(f.dir, { recursive: true });
  }
});

test("leaves his surrounding text byte-for-byte unchanged", () => {
  // Awkward neighbors: no trailing newline at the end, unicode, a passage at the very end.
  const before = "---\ntitle: x\n---\nCafé — “quoted” words.\n\n  indented line\n\n";
  const passage = "> Last block, at the end of the file.";
  const f = fixture({ [POST]: `${before}${passage}` });
  try {
    const original = readFileSync(join(f.root, POST));
    const [result] = migrate(f.root, f.store, [entry(passage)]);
    const after = readFileSync(join(f.root, POST));
    const start = original.indexOf(Buffer.from(passage));
    const tag = Buffer.from(`<!-- quote:${result.id} -->`);
    assert.deepEqual(after.subarray(0, start), original.subarray(0, start));
    assert.deepEqual(after.subarray(start, start + tag.length), tag);
    assert.deepEqual(after.subarray(start + tag.length), original.subarray(start + Buffer.byteLength(passage)));
  } finally {
    rmSync(f.dir, { recursive: true });
  }
});

test("stores a block-quoted passage without its quote markers", () => {
  const f = fixture({ [POST]: POST_TEXT });
  try {
    const [result] = migrate(f.root, f.store, [entry(AGENT_PARAGRAPH)]);
    assert.equal(loadStore(f.store).get(result.id).body, "The plan is the single place he looks each day.\n\n- Goal one.\n- Goal two.");
  } finally {
    rmSync(f.dir, { recursive: true });
  }
});

test("stores an unquoted passage as it is", () => {
  const passage = "| a | b |\n|---|---|\n| 1 | 2 |";
  const f = fixture({ [POST]: `Intro.\n\n${passage}\n\nOutro.\n` });
  try {
    const [result] = migrate(f.root, f.store, [entry(passage)]);
    assert.equal(loadStore(f.store).get(result.id).body, passage);
  } finally {
    rmSync(f.dir, { recursive: true });
  }
});

test("refuses an indented code block, whose indent the store would trim", () => {
  const passage = "    boot-camp/\n      README.md   the why";
  const f = fixture({ [POST]: `Intro.\n\n${passage}\n\nOutro.\n` });
  try {
    assert.throws(() => migrate(f.root, f.store, [entry(passage)]), /indented code block/);
    assert.equal(existsSync(f.store), false);
  } finally {
    rmSync(f.dir, { recursive: true });
  }
});

test("refuses a missing passage", () => {
  const f = fixture({ [POST]: POST_TEXT });
  try {
    assert.throws(() => migrate(f.root, f.store, [entry("> Not in the post.")]), /not found/);
    assert.equal(readFileSync(join(f.root, POST), "utf8"), POST_TEXT);
    assert.equal(existsSync(f.store), false);
  } finally {
    rmSync(f.dir, { recursive: true });
  }
});

test("refuses a passage found twice", () => {
  const twice = `${POST_TEXT}\n${AGENT_PARAGRAPH}\n`;
  const f = fixture({ [POST]: twice });
  try {
    assert.throws(() => migrate(f.root, f.store, [entry(AGENT_PARAGRAPH)]), /found 2 times/);
    assert.equal(readFileSync(join(f.root, POST), "utf8"), twice);
    assert.equal(existsSync(f.store), false);
  } finally {
    rmSync(f.dir, { recursive: true });
  }
});

test("refuses everything when any one entry fails", () => {
  const other = "sites/wiki/src/content/pages/page.md";
  const f = fixture({ [POST]: POST_TEXT, [other]: "Mine.\n\n> Agent words.\n" });
  try {
    const good = entry("> Agent words.", { file: other });
    assert.throws(() => migrate(f.root, f.store, [good, entry("> Missing.")]), /not found/);
    assert.equal(readFileSync(join(f.root, POST), "utf8"), POST_TEXT);
    assert.equal(readFileSync(join(f.root, other), "utf8"), "Mine.\n\n> Agent words.\n");
    assert.equal(existsSync(f.store), false);
  } finally {
    rmSync(f.dir, { recursive: true });
  }
});

test("refuses a passage that is not whole blocks", () => {
  const f = fixture({ [POST]: "My words and then agent words, mid-paragraph.\nMore of mine.\n\n> Quote line one\n> quote line two\n" });
  try {
    for (const exact of ["agent words, mid-paragraph.", "More of mine.", "> Quote line one"]) {
      assert.throws(() => migrate(f.root, f.store, [entry(exact)]), /whole blocks/, exact);
    }
    assert.throws(() => migrate(f.root, f.store, [entry("\n> Quote line one\n> quote line two")]), /whitespace/);
    assert.equal(existsSync(f.store), false);
  } finally {
    rmSync(f.dir, { recursive: true });
  }
});

test("refuses a byline that is not an agent, and a session-like source", () => {
  const f = fixture({ [POST]: POST_TEXT });
  try {
    assert.throws(() => migrate(f.root, f.store, [entry(AGENT_PARAGRAPH, { by: "Ada Lovelace" })]), /agent/);
    assert.throws(() => migrate(f.root, f.store, [entry(AGENT_PARAGRAPH, { by: "" })]), /by/);
    assert.throws(() => migrate(f.root, f.store, [entry(AGENT_PARAGRAPH, { source: "https://claude.ai/code/session_01abc" })]), /plain description/);
    assert.throws(() => migrate(f.root, f.store, [entry(AGENT_PARAGRAPH, { made: "Oct 21" })]), /made/);
    assert.throws(() => migrate(f.root, f.store, [entry(AGENT_PARAGRAPH, { file: "../outside.md" })]), /inside/);
    assert.equal(readFileSync(join(f.root, POST), "utf8"), POST_TEXT);
    assert.equal(existsSync(f.store), false);
  } finally {
    rmSync(f.dir, { recursive: true });
  }
});

test("migrates several passages in one file", () => {
  const text = "Mine one.\n\n> Agent A.\n\nMine two.\n\n> Agent B.\n\nMine three.\n";
  const f = fixture({ [POST]: text });
  try {
    const [b, a] = migrate(f.root, f.store, [entry("> Agent B."), entry("> Agent A.")]);
    assert.equal(readFileSync(join(f.root, POST), "utf8"), `Mine one.\n\n<!-- quote:${a.id} -->\n\nMine two.\n\n<!-- quote:${b.id} -->\n\nMine three.\n`);
    assert.equal(loadStore(f.store).get(a.id).body, "Agent A.");
    assert.equal(loadStore(f.store).get(b.id).body, "Agent B.");
  } finally {
    rmSync(f.dir, { recursive: true });
  }
});

test("planMigration reports line ranges and writes nothing", () => {
  const f = fixture({ [POST]: POST_TEXT });
  try {
    const [plan] = planMigration(f.root, [entry(AGENT_PARAGRAPH)]);
    assert.equal(plan.file, POST);
    assert.equal(plan.startLine, 6);
    assert.equal(plan.endLine, 9);
    assert.equal(readFileSync(join(f.root, POST), "utf8"), POST_TEXT);
    assert.equal(existsSync(f.store), false);
  } finally {
    rmSync(f.dir, { recursive: true });
  }
});

test("--check exits 0 when every entry is found once, 1 otherwise, and writes nothing", () => {
  const f = fixture({ [POST]: POST_TEXT });
  try {
    const ok = run(["--check"], f, [entry(AGENT_PARAGRAPH)]);
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /1 entr/);
    const bad = run(["--check"], f, [entry(AGENT_PARAGRAPH), entry("> Missing.")]);
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /entry 2.*not found/s);
    assert.equal(readFileSync(join(f.root, POST), "utf8"), POST_TEXT);
    assert.equal(existsSync(f.store), false);
  } finally {
    rmSync(f.dir, { recursive: true });
  }
});

test("--dry-run prints file, lines and both ends of each passage, and writes nothing", () => {
  const long = `> ${"a".repeat(70)} middle ${"z".repeat(70)}`;
  const f = fixture({ [POST]: `Mine.\n\n${long}\n` });
  try {
    const result = run(["--dry-run"], f, [entry(long)]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, new RegExp(`${POST}:3-3`));
    assert.ok(result.stdout.includes(JSON.stringify(long.slice(0, 60))), result.stdout);
    assert.ok(result.stdout.includes(JSON.stringify(long.slice(-60))), result.stdout);
    assert.equal(readFileSync(join(f.root, POST), "utf8"), `Mine.\n\n${long}\n`);
    assert.equal(existsSync(f.store), false);
  } finally {
    rmSync(f.dir, { recursive: true });
  }
});

test("the command migrates when run without a mode", () => {
  const f = fixture({ [POST]: POST_TEXT });
  try {
    const result = run([], f, [entry(AGENT_PARAGRAPH)]);
    assert.equal(result.status, 0, result.stderr);
    const id = /quote:([0-9a-f-]{36})/.exec(readFileSync(join(f.root, POST), "utf8"))?.[1];
    assert.ok(id);
    assert.ok(loadStore(f.store).get(id));
  } finally {
    rmSync(f.dir, { recursive: true });
  }
});
