import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { PagesError, loadPageFiles } from "../../src/lib/pages.ts";

function dir(files: Record<string, string>, folders: string[] = []): string {
  const root = mkdtempSync(join(tmpdir(), "pages-"));
  for (const [name, content] of Object.entries(files)) writeFileSync(join(root, name), content);
  for (const name of folders) mkdirSync(join(root, name));
  return root;
}
const problems = (files: Record<string, string>, folders: string[] = []): string[] => {
  try {
    loadPageFiles(dir(files, folders));
  } catch (error) {
    if (error instanceof PagesError) return error.problems;
    throw error;
  }
  return [];
};

describe("loadPageFiles", () => {
  test("pages in slug order, each with its address; dotfiles are not looked at", () => {
    expect(loadPageFiles(dir({ "mathematics.md": "", "anki.md": "", "2-things.md": "", ".gitkeep": "", ".DS_Store": "" }))).toEqual([
      { slug: "2-things", file: "2-things.md", url: "/2-things/" },
      { slug: "anki", file: "anki.md", url: "/anki/" },
      { slug: "mathematics", file: "mathematics.md", url: "/mathematics/" },
    ]);
  });

  test("an empty or missing folder has no pages", () => {
    expect(loadPageFiles(dir({}))).toEqual([]);
    expect(loadPageFiles(join(tmpdir(), "definitely-not-here-pages"))).toEqual([]);
  });

  test.each([
    ["Maths_History.md", "Maths_History.md: must be named slug.md (a-z, 0-9, -)"],
    ["-anki.md", "-anki.md: must be named slug.md (a-z, 0-9, -)"],
    ["sitemap.xml.md", "sitemap.xml.md: must be named slug.md (a-z, 0-9, -)"],
    ["_astro.md", "_astro.md: must be named slug.md (a-z, 0-9, -)"],
    ["404.md", "404.md: this name is used by the site"],
    ["notes.markdown", "notes.markdown: must end in .md"],
    ["anki.json", "anki.json: must end in .md"],
    ["favicon.svg", "favicon.svg: must end in .md"],
  ])("%s", (name, problem) => {
    expect(problems({ [name]: "" })).toEqual([problem]);
  });

  test("a folder", () => {
    expect(problems({}, ["drafts"])).toEqual(["drafts: pages are files directly in this folder, not in folders inside it"]);
  });

  test("every problem is reported at once, and the error names them", () => {
    const root = dir({ "404.md": "", "Anki.md": "", "fine.md": "" }, ["sub"]);
    expect(() => loadPageFiles(root)).toThrow(/the pages folder has 3 problems:\n404\.md: this name/);
    expect(problems({ "404.md": "", "Anki.md": "", "fine.md": "" }, ["sub"])).toHaveLength(3);
  });
});
