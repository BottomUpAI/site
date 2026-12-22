// His line for the day: the newest lines/YYYY-MM-DD.md, exactly as he typed it.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { latestLine, linesDir } from "../../src/lib/lines";

const FIXTURES = new URL("../fixtures/lines", import.meta.url).pathname;

function folder(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "apex-lines-"));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

test("latestLine returns the newest file's text exactly, trailing spaces kept", () => {
  expect(latestLine(FIXTURES)).toEqual({ date: "2026-12-21", text: "fixture line  *stars* <b>bold</b>  " });
});

test("latestLine removes one final newline and nothing else", () => {
  expect(latestLine(folder({ "2026-12-01.md": "  as typed\t" }))).toEqual({ date: "2026-12-01", text: "  as typed\t" });
  expect(latestLine(folder({ "2026-12-01.md": "as typed \n" }))).toEqual({ date: "2026-12-01", text: "as typed " });
});

test("latestLine ignores _template.md and non-date names", () => {
  const dir = folder({
    "2026-12-01.md": "the one\n",
    "_template.md": "not a day\n",
    "notes.md": "not a day\n",
    "2026-12-31.txt": "not markdown\n",
    "2027-01-01.md.bak": "a backup\n",
    "2027-1-2.md": "not zero-padded\n",
  });
  expect(latestLine(dir)).toEqual({ date: "2026-12-01", text: "the one" });
});

test("latestLine ignores names that are no real date", () => {
  const dir = folder({
    "2026-12-01.md": "the one\n",
    "2026-13-45.md": "no month 13\n",
    "2026-02-30.md": "no Feb 30\n",
    "9999-99-99.md": "not a date\n",
  });
  expect(latestLine(dir)).toEqual({ date: "2026-12-01", text: "the one" });
});

test("a two-line file fails naming the file", () => {
  expect(() => latestLine(folder({ "2026-12-02.md": "one\ntwo\n" }))).toThrow(/2026-12-02\.md/);
  expect(() => latestLine(folder({ "2026-12-02.md": "one\n\n" }))).toThrow(/2026-12-02\.md/);
  expect(() => latestLine(folder({ "2026-12-02.md": "one\r\n" }))).toThrow(/2026-12-02\.md/);
});

test("only the newest file is read: an older bad file doesn't matter", () => {
  expect(latestLine(folder({ "2026-12-01.md": "one\ntwo\n", "2026-12-02.md": "fine\n" }))).toEqual({ date: "2026-12-02", text: "fine" });
});

test("no lines folder, or no day files in it, means no line", () => {
  expect(latestLine(join(tmpdir(), "apex-lines-missing-folder"))).toBeUndefined();
  expect(latestLine(folder({ "_template.md": "x\n" }))).toBeUndefined();
  // `today ""` deletes the day's file; an empty one says nothing either.
  expect(latestLine(folder({ "2026-12-01.md": "\n" }))).toBeUndefined();
});

test("linesDir is LINES_DIR when set, else the content folder", () => {
  expect(linesDir()).toBe(resolve("src/content/pages/lines"));
  vi.stubEnv("LINES_DIR", "tests/fixtures/lines");
  expect(linesDir()).toBe(resolve("tests/fixtures/lines"));
});
