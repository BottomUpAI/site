import { cpSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { AGENTS, voiceOf } from "../../src/authorship/agents";
import { StoreError, loadStore, storePath } from "../../src/authorship/store";

const FIXTURES = join(import.meta.dirname, "fixtures/store");
// Copies one fixture file into a fresh store directory at the same relative path.
const only = (rel: string) => {
  const dir = mkdtempSync(join(tmpdir(), "store-"));
  mkdirSync(join(dir, rel, ".."), { recursive: true });
  cpSync(join(FIXTURES, rel), join(dir, rel));
  return dir;
};

describe("loadStore", () => {
  test("loads entry with YAML front matter", () => {
    const entry = loadStore(only("8/f/8f8e9100-1111-4222-8333-444455556666.md")).get("8f8e9100-1111-4222-8333-444455556666");
    expect(entry).toMatchObject({
      id: "8f8e9100-1111-4222-8333-444455556666",
      by: "Claude",
      model: "claude-opus-5-5",
      source: "https://example.com/a",
      made: "2026-12-20",
      body: "The body text.",
    });
    expect(entry?.file).toMatch(/8f8e9100-1111-4222-8333-444455556666\.md$/);
  });

  test("id must equal file name", () => {
    const dir = only("a/b/ab000000-1111-4222-8333-444455556666.md");
    expect(() => loadStore(dir)).toThrow(StoreError);
    expect(() => loadStore(dir)).toThrow(/ab000000-1111-4222-8333-444455556666\.md.*to match its id/);
  });

  test("rejects entry without by", () => {
    const dir = only("c/d/cd000000-1111-4222-8333-444455556666.md");
    expect(() => loadStore(dir)).toThrow(StoreError);
    expect(() => loadStore(dir)).toThrow(/cd000000-1111-4222-8333-444455556666\.md.*by/);
  });

  test("rejects file not at storePath", () => {
    const dir = only("e/f/8e910000-1111-4222-8333-444455556666.md");
    expect(() => loadStore(dir)).toThrow(/8e910000-1111-4222-8333-444455556666\.md.*to match its id/);
  });

  test("a missing directory is an empty store", () => {
    expect(loadStore(join(tmpdir(), "no-such-store-dir")).size).toBe(0);
  });
});

describe("storePath", () => {
  test("shards by the first two characters of the id", () => {
    expect(storePath("/s", "8f8e9100-1111-4222-8333-444455556666")).toBe("/s/8/f/8f8e9100-1111-4222-8333-444455556666.md");
  });
});

describe("voiceOf", () => {
  test("office names are agents, with or without 'the', in any case", () => {
    expect(voiceOf("Castellan")).toBe("agent");
    expect(voiceOf("the Castellan")).toBe("agent");
    expect(voiceOf("THE GOLDENTOOTH WORKS")).toBe("agent");
    expect(voiceOf("Night's Watch")).toBe("agent");
    expect(voiceOf("Claude Code")).toBe("agent");
  });
  test("council seats are agents", () => {
    expect(voiceOf("Master of Whisperers")).toBe("agent");
    expect(voiceOf("the Greenseer")).toBe("agent");
    expect(voiceOf("Greenseer")).toBe("agent");
  });
  test("people are human", () => {
    expect(voiceOf("Paul Batalden")).toBe("human");
  });
  test("AGENTS lists the models and every office", () => {
    expect(AGENTS).toEqual(expect.arrayContaining(["Claude", "Claude Code", "Codex", "the Small Council", "the Castellan", "the Workshop", "the Citadel", "the Goldentooth Works", "the Garden", "the Library", "the Treasury", "the Night's Watch"]));
  });
});
