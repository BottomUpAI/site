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
  test("posts newest first, each with its URL parts", () => {
    const posts = loadPostFiles(dir({ "2026-12-05-first-day.md": "", "2026-12-06-second.md": "", ".gitkeep": "", ".DS_Store": "", "notes.txt": "", "_template.md": "", "_template.json": "not a post" }));
    expect(posts.map((p) => p.id)).toEqual(["2026-12-06-second", "2026-12-05-first-day"]);
    expect(posts[0]).toMatchObject({ date: "2026-12-06", year: "2026", month: "12", day: "06", slug: "second", url: "/2026/12/06/second/", file: "2026-12-06-second.md" });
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
    // Day records have their own folder: a JSON file here is a mistake, with a post beside it or not.
    [{ "2026-12-05-x.md": "", "2026-12-05-x.json": "{}" }, "2026-12-05-x.json: day records live in the days folder (src/content/days), named YYYY-MM-DD.json, not beside a post"],
    [{ "2026-12-05.json": "{}" }, "2026-12-05.json: day records live in the days folder (src/content/days), named YYYY-MM-DD.json, not beside a post"],
  ])("%j", (files, problem) => {
    expect(problems(files)).toEqual([problem]);
  });

  test("every problem in the folder is reported at once", () => {
    expect(problems({ "bad.md": "", "2026-02-30-x.md": "", "2026-12-06-y.md": "" })).toEqual(["2026-02-30-x.md: 2026-02-30 is not a date", "bad.md: must be named YYYY-MM-DD-slug.md"]);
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
