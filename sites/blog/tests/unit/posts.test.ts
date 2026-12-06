import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { PostsError, frontMatterProblems, loadPostFiles } from "../../src/lib/posts.ts";

function dir(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "posts-"));
  for (const [name, content] of Object.entries(files)) writeFileSync(join(root, name), content);
  return root;
}
const day = (date: string, more: object = {}) => JSON.stringify({ version: 1, date, items: [], ...more });
const problems = (files: Record<string, string>): string[] => {
  try {
    loadPostFiles(dir(files));
  } catch (error) {
    if (error instanceof PostsError) return error.problems;
    throw error;
  }
  return [];
};

describe("loadPostFiles", () => {
  test("posts newest first, each with its URL parts, and its day data when there is some", () => {
    const posts = loadPostFiles(
      dir({ "2026-12-05-first-day.md": "", "2026-12-05-first-day.json": day("2026-12-05", { focus: 2 }), "2026-12-06-second.md": "", ".gitkeep": "", ".DS_Store": "", "notes.txt": "", "_template.md": "", "_template.json": "not day data" }),
    );
    expect(posts.map((p) => p.id)).toEqual(["2026-12-06-second", "2026-12-05-first-day"]);
    expect(posts[0]).toMatchObject({ date: "2026-12-06", year: "2026", month: "12", day: "06", slug: "second", url: "/2026/12/06/second/", file: "2026-12-06-second.md" });
    expect(posts[0]).not.toHaveProperty("data");
    expect(posts[1]!.data).toEqual({ version: 1, date: "2026-12-05", items: [], focus: 2 });
  });

  test("two posts on one day are both kept, in slug order", () => {
    expect(loadPostFiles(dir({ "2026-12-05-b.md": "", "2026-12-05-a.md": "" })).map((p) => p.url)).toEqual(["/2026/12/05/a/", "/2026/12/05/b/"]);
  });

  test("an empty or missing directory has no posts", () => {
    expect(loadPostFiles(dir({}))).toEqual([]);
    expect(loadPostFiles(join(tmpdir(), "definitely-not-here-posts"))).toEqual([]);
  });

  test("a folder inside the posts directory is a problem, not silently skipped", () => {
    const root = dir({});
    mkdirSync(join(root, "2026"));
    expect(() => loadPostFiles(root)).toThrow(/2026: posts are files directly in this folder/);
  });

  test.each([
    [{ "first-day.md": "" }, "first-day.md: must be named YYYY-MM-DD-slug.md"],
    [{ "2026-12-05-First_Day.md": "" }, "2026-12-05-First_Day.md: must be named YYYY-MM-DD-slug.md"],
    [{ "2026-02-30-x.md": "" }, "2026-02-30-x.md: 2026-02-30 is not a date"],
    [{ "2026-12-05-x.json": day("2026-12-05") }, "2026-12-05-x.json: no post beside it (2026-12-05-x.md)"],
    [{ "2026-12-05-x.md": "", "2026-12-05-x.json": day("2026-12-04") }, "2026-12-05-x.json: date: 2026-12-04 does not match the file name"],
    [{ "2026-12-05-x.md": "", "2026-12-05-x.json": "{ nope" }, "2026-12-05-x.json: not valid JSON"],
    [{ "2026-12-05-x.md": "", "2026-12-05-x.json": day("2026-12-05", { mood: 1 }) }, '2026-12-05-x.json: unknown key "mood"'],
  ])("%j", (files, problem) => {
    expect(problems(files)).toEqual([problem]);
  });

  test("every problem in the folder is reported at once", () => {
    expect(problems({ "bad.md": "", "2026-12-05-x.json": day("2026-12-05"), "2026-12-06-y.md": "", "2026-12-06-y.json": day("2026-12-06", { version: 2 }) })).toEqual([
      "2026-12-05-x.json: no post beside it (2026-12-05-x.md)",
      "2026-12-06-y.json: version: must be 1",
      "bad.md: must be named YYYY-MM-DD-slug.md",
    ]);
  });
});

describe("frontMatterProblems", () => {
  const [post] = loadPostFiles(dir({ "2026-12-05-x.md": "" }));
  test("the front matter date must be the file name's, whether YAML made it a Date or left a string", () => {
    expect(frontMatterProblems(post!, { date: new Date("2026-12-05T00:00:00Z") })).toEqual([]);
    expect(frontMatterProblems(post!, { date: "2026-12-05" })).toEqual([]);
    expect(frontMatterProblems(post!, { date: new Date("2026-12-04T00:00:00Z") })).toEqual(["2026-12-05-x.md: date: 2026-12-04 does not match the file name"]);
    expect(frontMatterProblems(post!, { date: "tomorrow" })).toEqual(["2026-12-05-x.md: date: tomorrow does not match the file name"]);
    expect(frontMatterProblems(post!, { date: undefined })).toEqual(["2026-12-05-x.md: date: required"]);
  });
});
