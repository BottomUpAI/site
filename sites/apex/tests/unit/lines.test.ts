// His line for the day: the newest lines/YYYY-MM-DD.md, exactly as he typed
// it, drawn as inline Markdown (lineHtml).
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { latestLine, lineHtml, linesDir } from "../../src/lib/lines";

const FIXTURES = new URL("../fixtures/lines", import.meta.url).pathname;

function folder(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "apex-lines-"));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

test("latestLine returns the newest file's text exactly", () => {
  expect(latestLine(FIXTURES)).toEqual({ date: "2026-12-21", text: "Finish the *running values* notebook, then row." });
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

// --- lineHtml: inline Markdown, as his posts are read -----------------------

/** A wiki with one page and a blog with one post, for [[links]]. */
function content(): { wiki: string; blog: string } {
  const root = mkdtempSync(join(tmpdir(), "apex-line-links-"));
  const wiki = join(root, "wiki");
  const blog = join(root, "blog");
  mkdirSync(wiki);
  mkdirSync(blog);
  writeFileSync(join(wiki, "mathematics.md"), "---\ntitle: Mathematics\n---\nText.\n");
  writeFileSync(join(blog, "2026-12-01-first-post.md"), "---\ntitle: First post\n---\nText.\n");
  return { wiki, blog };
}

const html = (text: string) => lineHtml(text, content());

test("inline Markdown renders: emphasis, strong, links, inline code", async () => {
  expect(await html("*stars*")).toBe("<em>stars</em>");
  expect(await html("**b**")).toBe("<strong>b</strong>");
  expect(await html("see [the notes](https://example.com/notes)")).toBe('see <a href="https://example.com/notes">the notes</a>');
  expect(await html("run `uv run today.py`")).toBe("run <code>uv run today.py</code>");
});

test("[[links]] resolve to the wiki and the blog; a link to nothing fails", async () => {
  expect(await html("read [[Mathematics]] and [[First post|my post]]")).toBe(
    'read <a href="https://wiki.bottomuplabs.ai/mathematics/">Mathematics</a> and <a href="https://blog.bottomuplabs.ai/2026/12/01/first-post/">my post</a>',
  );
  await expect(html("[[No such page]]")).rejects.toThrow(/No such page/);
  // The error names the day's file.
  await expect(lineHtml("[[No such page]]", content(), "/site/lines/2026-12-21.md")).rejects.toThrow(/lines\/2026-12-21\.md[\s\S]*No such page/);
});

test("raw HTML shows as typed, and a stray < doesn't break the page", async () => {
  expect(await html("<b>x</b>")).toBe("&#x3C;b>x&#x3C;/b>");
  expect(await html("a < b")).toBe("a &#x3C; b");
  expect(await html("<script>alert(1)</script>")).not.toContain("<script");
});

test("block markers show as typed: no heading, list, quote or code block", async () => {
  for (const text of ["# x", "- x", "> x", "1. x", "---", "```js", "[a]: https://example.com/"]) {
    expect(await html(text), text).not.toMatch(/<(h\d|ul|ol|li|blockquote|pre|hr)\b/);
  }
  expect(await html("# x")).toBe("# x");
  expect(await html("- x")).toBe("- x");
});

test("his spaces are kept around the line", async () => {
  expect(await html("  *a*  b\t")).toBe("  <em>a</em>  b\t");
});

test("a bare email address stays text: no mailto he didn't write", async () => {
  expect(await html("write to someone@example.com today")).toBe("write to someone@example.com today");
  // One he writes as a link stays; a web address still links.
  expect(await html("<someone@example.com>")).toBe('<a href="mailto:someone@example.com">someone@example.com</a>');
  expect(await html("see https://example.com/")).toBe('see <a href="https://example.com/">https://example.com/</a>');
});

test("a link to anything but the web, mail or this site shows as its words", async () => {
  expect(await html("[x](javascript:alert(1))")).toBe("x");
  expect(await html("[x](/timeline/)")).toBe('<a href="/timeline/">x</a>');
  expect(await html("[x](mailto:a@example.com)")).toBe('<a href="mailto:a@example.com">x</a>');
});

test("an authorship tag in his line fails: nothing brings another voice into it", async () => {
  await expect(html("mine <!-- quote:0b0e3a8e-6f0e-4d0a-9c1b-2f6d8c1e5a77 -->")).rejects.toThrow(/authorship tag/);
  await expect(html('<!-- quote by="Claude": hi -->')).rejects.toThrow(/authorship tag/);
  await expect(html("<!-- begin-quote -->")).rejects.toThrow(/authorship tag/);
});

test("an ordinary comment shows as text (smart punctuation makes its -- dashes)", async () => {
  expect(await html("x <!-- note --> y")).toBe("x &#x3C;!— note —> y");
});
