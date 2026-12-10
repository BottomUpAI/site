import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, test } from "vitest";
import { CatalogError, type Dates, loadCatalog } from "../../src/lib/catalog.ts";

const NOTEBOOK = JSON.stringify({ nbformat: 4, nbformat_minor: 5, metadata: {}, cells: [] });

/** A scratch notebooks repo. */
function tree(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "catalog-"));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

const noDates: Dates = () => ({});
/** Today, as the catalog reckons it. (Read before and after: a run may cross midnight.) */
const today = () => new Date().toISOString().slice(0, 10);

/** The problems loading a tree reports. */
function problems(files: Record<string, string>): string[] {
  try {
    loadCatalog(tree(files), noDates);
  } catch (error) {
    if (error instanceof CatalogError) return error.problems;
    throw error;
  }
  return [];
}

const index = (notebooks: string, title = "NES") => `title: ${title}\nnotebooks:\n${notebooks}`;

describe("a valid tree", () => {
  const files = {
    "nes/index.yaml": index(
      [
        "  00-a:",
        "    status: complete",
        "    completed: 2026-11-07",
        "    started: 2026-11-05",
        "  01-b:",
        "    status: in-progress",
        "    by: claude",
        "    title: B, retitled",
        "    description: About b.",
      ].join("\n"),
    ),
    "nes/00-a.ipynb": NOTEBOOK,
    "nes/01-b.ipynb": NOTEBOOK,
    "nes/helpers.py": "x = 1",
    "arena-preparation/index.yaml": [
      "title: ARENA Preparation",
      "description: Getting ready.",
      "notebooks:",
      "  einops:",
      "    status: complete",
      "    completed: 2026-11-04",
      "    by: third-party",
      "    source: https://example.com/einops",
      "    licence: EINOPS-LICENSE",
    ].join("\n"),
    "arena-preparation/einops/einops.ipynb": NOTEBOOK,
    "arena-preparation/einops/EINOPS-LICENSE": "MIT",
    "tools/drill.ipynb": NOTEBOOK,
    "tools/drill.py": "",
    ".hidden/index.yaml": "title: no",
  };
  const dates: Dates = (file) =>
    file === "nes/01-b.ipynb" ? { first: "2026-11-20", last: "2026-12-01" } : { first: "2026-11-01", last: "2026-11-10" };
  const catalog = loadCatalog(tree(files), dates);

  test("subjects carry their title and description, newest activity first", () => {
    expect(catalog.subjects.map((s) => [s.id, s.title, s.description])).toEqual([
      ["nes", "NES", undefined],
      ["arena-preparation", "ARENA Preparation", "Getting ready."],
    ]);
  });

  test("entries get their defaults, dates and order", () => {
    const [a, b] = catalog.subjects[0]!.notebooks;
    expect(a).toEqual({
      subject: "nes",
      name: "00-a",
      file: "nes/00-a.ipynb",
      dir: "nes",
      status: "complete",
      by: "nathan-and-claude",
      started: "2026-11-05",
      completed: "2026-11-07",
      updated: "2026-11-10",
      order: 0,
    });
    expect(b).toMatchObject({
      name: "01-b",
      status: "in-progress",
      by: "claude",
      started: "2026-11-20",
      updated: "2026-12-01",
      title: "B, retitled",
      description: "About b.",
      order: 1,
    });
    expect(b).not.toHaveProperty("completed");
  });

  test("a notebook in a folder of its own name resolves, with that folder as its directory", () => {
    expect(catalog.subjects[1]!.notebooks[0]).toMatchObject({
      file: "arena-preparation/einops/einops.ipynb",
      dir: "arena-preparation/einops",
      by: "third-party",
      source: "https://example.com/einops",
      licence: "EINOPS-LICENSE",
    });
  });

  test("a top-level folder without index.yaml is ignored, and hidden folders are not looked at", () => {
    expect(catalog.ignored).toEqual(["tools"]);
  });

  test("with no commit dates, updated is the completed date, else the started date", () => {
    const fresh = loadCatalog(
      tree({
        "nes/index.yaml": index("  00-a:\n    status: complete\n    started: 2026-11-01\n    completed: 2026-11-03\n  01-b:\n    status: in-progress\n    started: 2026-11-02"),
        "nes/00-a.ipynb": NOTEBOOK,
        "nes/01-b.ipynb": NOTEBOOK,
      }),
      noDates,
    );
    expect(fresh.subjects[0]!.notebooks.map((n) => n.updated)).toEqual(["2026-11-03", "2026-11-02"]);
  });

  test("with no dates known, started and updated are today", () => {
    const before = today();
    const fresh = loadCatalog(tree({ "nes/index.yaml": index("  00-a:\n    status: in-progress"), "nes/00-a.ipynb": NOTEBOOK }), noDates);
    const entry = fresh.subjects[0]!.notebooks[0]!;
    expect([before, today()]).toContain(entry.started);
    expect(entry.updated).toBe(entry.started);
  });
});

describe("drafts and unlisted notebooks", () => {
  const catalog = loadCatalog(
    tree({
      "nes/index.yaml": index("  00-a:\n    status: in-progress\n  01-draft:\n    status: draft"),
      "nes/00-a.ipynb": NOTEBOOK,
      "nes/01-draft.ipynb": "{ this is not JSON",
      "nes/zz-scratch.ipynb": NOTEBOOK,
      "nes/deep/er/x.ipynb": NOTEBOOK,
      "nes/.ipynb_checkpoints/00-a-checkpoint.ipynb": NOTEBOOK,
    }),
    noDates,
  );

  test("neither gets an entry", () => {
    expect(catalog.subjects[0]!.notebooks.map((n) => n.name)).toEqual(["00-a"]);
  });

  test("both are reported; a broken draft is not a problem; checkpoints are not notebooks", () => {
    expect(catalog.drafts).toEqual(["nes/01-draft"]);
    expect(catalog.unlisted).toEqual(["nes/deep/er/x.ipynb", "nes/zz-scratch.ipynb"]);
  });

  test("a subject may list no notebooks at all", () => {
    const empty = loadCatalog(tree({ "arena/index.yaml": "title: ARENA\nnotebooks: {}\n" }), noDates);
    expect(empty.subjects).toEqual([{ id: "arena", title: "ARENA", notebooks: [] }]);
  });
});

describe("problems, each named", () => {
  const entry = (lines: string, files: Record<string, string> = {}) =>
    problems({ "nes/index.yaml": index(`  00-a:\n${lines}`), "nes/00-a.ipynb": NOTEBOOK, ...files });

  test.each([
    ["status: finished", "nes/index.yaml: 00-a: status must be one of draft, in-progress, complete"],
    ["status: complete", "nes/index.yaml: 00-a: complete needs a completed date"],
    ["status: in-progress\n    completed: 2026-11-07", "nes/index.yaml: 00-a: completed is only for complete notebooks"],
    ["status: in-progress\n    by: third-party", "nes/index.yaml: 00-a: third-party needs a source"],
    ["status: in-progress\n    source: https://x.example/", "nes/index.yaml: 00-a: source is only for third-party notebooks"],
    ["status: in-progress\n    by: third-party\n    source: ftp://x", "nes/index.yaml: 00-a: source must be an https:// address"],
    [
      "status: in-progress\n    by: third-party\n    source: https://x.example/\n    licence: LICENSE-X",
      "nes/index.yaml: 00-a: licence file LICENSE-X not found beside the notebook",
    ],
    ["status: in-progress\n    licence: LICENSE-X", "nes/index.yaml: 00-a: licence is only for third-party notebooks"],
    ["status: in-progress\n    by: nathan-and-gpt", "nes/index.yaml: 00-a: by must be one of nathan, nathan-and-claude, claude, third-party"],
    ["status: in-progress\n    started: 5 Nov 2026", "nes/index.yaml: 00-a: started must be a date like 2026-11-05"],
    ["status: complete\n    completed: 2026-02-30", "nes/index.yaml: 00-a: completed must be a date like 2026-11-05"],
    [
      "status: complete\n    started: 2026-11-08\n    completed: 2026-11-07",
      "nes/index.yaml: 00-a: completed (2026-11-07) is before started (2026-11-08)",
    ],
    ["status: in-progress\n    tags: [x]", 'nes/index.yaml: 00-a: unknown key "tags"'],
  ])("%s", (lines, problem) => {
    expect(entry(`    ${lines}`)).toEqual([problem]);
  });

  test("an entry that is not a mapping", () => {
    expect(problems({ "nes/index.yaml": index("  00-a: complete"), "nes/00-a.ipynb": NOTEBOOK })).toEqual([
      "nes/index.yaml: 00-a: must be a mapping with at least a status",
    ]);
  });

  test("a listed notebook that is not there, or is there twice", () => {
    expect(problems({ "nes/index.yaml": index("  00-a:\n    status: in-progress") })).toEqual([
      "nes/index.yaml: 00-a: no notebook at nes/00-a.ipynb or nes/00-a/00-a.ipynb",
    ]);
    expect(entry("    status: in-progress", { "nes/00-a/00-a.ipynb": NOTEBOOK })).toEqual([
      "nes/index.yaml: 00-a: found at both nes/00-a.ipynb and nes/00-a/00-a.ipynb",
    ]);
  });

  test("a published notebook that is not a notebook", () => {
    expect(entry("    status: in-progress", { "nes/00-a.ipynb": "{ nope" })).toEqual(["nes/00-a.ipynb: not valid JSON"]);
    expect(entry("    status: in-progress", { "nes/00-a.ipynb": '{"nbformat": 3, "worksheets": []}' })).toEqual([
      "nes/00-a.ipynb: not an nbformat 4 notebook",
    ]);
    expect(entry("    status: in-progress", { "nes/00-a.ipynb": "[]" })).toEqual(["nes/00-a.ipynb: not an nbformat 4 notebook"]);
  });

  test("index.yaml itself", () => {
    expect(problems({ "nes/index.yaml": "title: NES\nnotebooks:\n  00-a: status: complete\n  01-b: {}\n" })).toEqual([
      "nes/index.yaml: not valid YAML (line 3)",
    ]);
    expect(problems({ "nes/index.yaml": "titel: NES\nnotebooks: {}\n" })).toEqual([
      'nes/index.yaml: unknown key "titel"',
      "nes/index.yaml: title is required",
    ]);
    expect(problems({ "nes/index.yaml": "title: NES\n" })).toEqual(["nes/index.yaml: notebooks is required (it may be empty: {})"]);
    expect(problems({ "nes/index.yaml": "- a\n- b\n" })).toEqual(["nes/index.yaml: must be a mapping with title and notebooks"]);
    expect(problems({ "nes/index.yaml": "" })).toEqual(["nes/index.yaml: must be a mapping with title and notebooks"]);
  });

  test("names that cannot be URLs, or that the site needs for itself", () => {
    expect(problems({ "Nes/index.yaml": "title: NES\nnotebooks: {}\n" })).toEqual(["Nes: subject folder names must be slugs (a-z, 0-9, -)"]);
    expect(problems({ "nes/index.yaml": index("  00_a:\n    status: in-progress"), "nes/00_a.ipynb": NOTEBOOK })).toEqual([
      "nes/index.yaml: 00_a: notebook names must be slugs (a-z, 0-9, -)",
    ]);
    for (const reserved of ["all", "404", "_astro"]) {
      expect(problems({ [`${reserved}/index.yaml`]: "title: X\nnotebooks: {}\n" })).toContain(
        `${reserved}: this folder name is reserved by the site`,
      );
    }
  });

  test("every problem in the tree is reported at once", () => {
    const found = problems({
      "nes/index.yaml": index("  00-a:\n    status: complete\n  01-b:\n    status: in-progress"),
      "nes/00-a.ipynb": NOTEBOOK,
      "shaders/index.yaml": "notebooks: {}\n",
    });
    expect(found).toEqual([
      "nes/index.yaml: 00-a: complete needs a completed date",
      "nes/index.yaml: 01-b: no notebook at nes/01-b.ipynb or nes/01-b/01-b.ipynb",
      "shaders/index.yaml: title is required",
    ]);
  });
});

describe("a reset notebook", () => {
  const files = (entry: string) => ({ "nes/index.yaml": index(`  00-a:\n${entry}`), "nes/00-a.ipynb": NOTEBOOK });

  test("keeps its entry and its dates, and is reported", () => {
    const catalog = loadCatalog(tree(files("    status: complete\n    started: 2026-11-01\n    completed: 2026-11-03\n    reset: 2026-12-06")), noDates);
    expect(catalog.subjects[0]!.notebooks[0]).toMatchObject({ name: "00-a", status: "complete", completed: "2026-11-03", reset: "2026-12-06" });
    expect(catalog.resets).toEqual(["nes/00-a"]);
  });

  test("only a complete notebook can be reset, on a real date, not before it was completed", () => {
    expect(problems(files("    status: in-progress\n    reset: 2026-12-06")).join("\n")).toContain("reset is only for complete notebooks");
    expect(problems(files("    status: complete\n    completed: 2026-11-03\n    reset: soon")).join("\n")).toContain("reset must be a date like 2026-11-05");
    expect(problems(files("    status: complete\n    completed: 2026-11-03\n    reset: 2026-11-02")).join("\n")).toContain("reset (2026-11-02) is before completed (2026-11-03)");
  });
});
