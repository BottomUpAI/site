import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
// @ts-expect-error a plain .mjs with no types
import { findPage, problemsIn, readPages, splitLinks } from "../wikilinks.mjs";

const script = fileURLToPath(new URL("../wikilinks.mjs", import.meta.url));
const page = (title: string, extra = "", body = "Words.") => `---\ntitle: ${title}\n${extra}---\n\n${body}\n`;
function dir(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "wikilinks-"));
  for (const [name, source] of Object.entries(files)) writeFileSync(join(root, name), source);
  return root;
}

test("readPages: every page with its title and whether it is a draft; not the template", () => {
  const root = dir({
    "maths.md": page('"Mathematics"'),
    "later.md": page("Later On", "draft: true   # delete this line to publish\n"),
    "quoted.md": page(`'It''s'`),
    "said.md": page('"The \\"Best\\" Page"', "draft: false\n"),
    "_template.md": page('"[[WRITE: title]]"', "draft: true\n"),
    "notes.txt": "x",
  });
  expect(readPages(root)).toEqual([
    { slug: "later", title: "Later On", draft: true },
    { slug: "maths", title: "Mathematics", draft: false },
    { slug: "quoted", title: "It's", draft: false },
    { slug: "said", title: 'The "Best" Page', draft: false },
  ]);
  expect(readPages(join(root, "nowhere"))).toEqual([]);
});

test("findPage: by title or file name, whatever the case, accents or spacing", () => {
  const pages = [
    { slug: "impunitive-math", title: "Impunitive Math", draft: true },
    { slug: "mathacademy", title: "MathAcademy", draft: false },
    { slug: "cafe", title: "Café", draft: false },
  ];
  for (const name of ["Impunitive Math", "impunitive math", "impunitive-math", " Impunitive  Math "]) expect(findPage(name, pages)?.slug, name).toBe("impunitive-math");
  expect(findPage("mathacademy", pages)?.slug).toBe("mathacademy");
  expect(findPage("cafe", pages)?.title).toBe("Café");
  expect(findPage("Math", pages)).toBeUndefined();
});

test("splitLinks: links, other words to show, headings; placeholders are not links", () => {
  expect(splitLinks("a [[B]] c [[D E|f g]] [[H#I j]] [[WRITE: more]] [[]] [x]")).toEqual([
    { text: "a " },
    { target: "B", heading: undefined, shown: "B", raw: "[[B]]" },
    { text: " c " },
    { target: "D E", heading: undefined, shown: "f g", raw: "[[D E|f g]]" },
    { text: " " },
    { target: "H", heading: "I j", shown: "H#I j", raw: "[[H#I j]]" },
    { text: " [[WRITE: more]] [[]] [x]" },
  ]);
});

test("problemsIn: links to no page, but not ones inside code or front matter", () => {
  const pages = [{ slug: "b", title: "B", draft: true }];
  const source = '---\ntitle: "[[Front]]"\n---\n[[B]] and [[C]] and `[[D]]`\n\n```\n[[E]]\n```\n\n[[F|g]]\n';
  expect(problemsIn("a.md", source, pages)).toEqual([
    "a.md: [[C]] links to no page. Create the page first; a draft will do",
    "a.md: [[F|g]] links to no page. Create the page first; a draft will do",
  ]);
});

test("check: names each link to no page and exits 1; drafts are not checked", () => {
  const root = dir({
    "a.md": page('"A"', "", "[[B]] [[Nowhere]]"),
    "b.md": page('"B"', "draft: true\n", "[[Also Nowhere]]"),
  });
  const run = (...args: string[]) => {
    const r = spawnSync("node", [script, ...args], { encoding: "utf8" });
    return { status: r.status, out: r.stdout.trim() };
  };
  const problem = "a.md: [[Nowhere]] links to no page. Create the page first; a draft will do";
  expect(run("check", root)).toEqual({ status: 1, out: problem });
  expect(run("check", root, "some/where/a.md")).toEqual({ status: 1, out: problem });
  expect(run("check", root, "b.md")).toEqual({ status: 0, out: "" });
  expect(run("check", root, "gone.md")).toEqual({ status: 0, out: "" });
  expect(run("nonsense").status).toBe(2);
});
