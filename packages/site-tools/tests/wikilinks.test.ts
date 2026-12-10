import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
// @ts-expect-error a plain .mjs with no types
import { findPage, problemsIn, readPages, splitLinks } from "../wikilinks.mjs";

const script = fileURLToPath(new URL("../wikilinks.mjs", import.meta.url));
const page = (title: string, extra = "", body = "Words.") => `---\ntitle: ${title}\n${extra}---\n\n${body}\n`;
/** A scratch wiki pages folder and blog posts folder. */
function folders(wiki: Record<string, string>, blog: Record<string, string> = {}) {
  const root = mkdtempSync(join(tmpdir(), "wikilinks-"));
  const dirs = { wiki: join(root, "pages"), blog: join(root, "posts") };
  mkdirSync(dirs.wiki);
  mkdirSync(dirs.blog);
  for (const [name, source] of Object.entries(wiki)) writeFileSync(join(dirs.wiki, name), source);
  for (const [name, source] of Object.entries(blog)) writeFileSync(join(dirs.blog, name), source);
  return dirs;
}
const problem = (file: string, link: string) => `${file}: ${link} links to no page or post. Create it first; a draft will do`;

test("readPages: every page and post with its title, address and whether it is a draft; not the templates", () => {
  const dirs = folders(
    {
      "maths.md": page('"Mathematics"'),
      "later.md": page("Later On", "draft: true   # delete this line to publish\n"),
      "quoted.md": page(`'It''s'`),
      "said.md": page('"The \\"Best\\" Page"', "draft: false\n"),
      "_template.md": page('"[[WRITE: title]]"', "draft: true\n"),
      "notes.txt": "x",
    },
    { "2026-12-09-where-im-going.md": page(`"Where I'm Going"`), "_template.md": page("x"), "undated.md": page("x") },
  );
  expect(readPages(dirs)).toEqual([
    { site: "wiki", file: "later.md", names: ["later"], title: "Later On", draft: true, path: "/later/" },
    { site: "wiki", file: "maths.md", names: ["maths"], title: "Mathematics", draft: false, path: "/maths/" },
    { site: "wiki", file: "quoted.md", names: ["quoted"], title: "It's", draft: false, path: "/quoted/" },
    { site: "wiki", file: "said.md", names: ["said"], title: 'The "Best" Page', draft: false, path: "/said/" },
    {
      site: "blog",
      file: "2026-12-09-where-im-going.md",
      names: ["where-im-going", "2026-12-09-where-im-going"],
      title: "Where I'm Going",
      draft: false,
      path: "/2026/12/09/where-im-going/",
    },
  ]);
  expect(readPages({ wiki: join(dirs.wiki, "nowhere"), blog: undefined })).toEqual([]);
});

test("findPage: by title or file name, whatever the case, accents, apostrophes or spacing", () => {
  const pages = readPages(
    folders(
      { "impunitive-math.md": page('"Impunitive Math"', "draft: true\n"), "mathacademy.md": page('"MathAcademy"'), "cafe.md": page('"Café"'), "going.md": page('"Shared"') },
      { "2026-12-09-where-im-going.md": page(`"Where I'm Going"`), "2026-12-10-shared.md": page('"Shared"') },
    ),
  );
  const found = (name: string, site: string) => findPage(name, pages, site)?.file;
  for (const name of ["Impunitive Math", "impunitive math", "impunitive-math", " Impunitive  Math "]) expect(found(name, "wiki"), name).toBe("impunitive-math.md");
  expect(found("mathacademy", "blog")).toBe("mathacademy.md");
  expect(found("cafe", "wiki")).toBe("cafe.md");
  for (const name of ["Where I'm Going", "Where I’m Going", "where-im-going", "2026-12-09-where-im-going"]) expect(found(name, "wiki"), name).toBe("2026-12-09-where-im-going.md");
  // A page and a post with one title: a link means the one on its own site.
  expect(found("Shared", "wiki")).toBe("going.md");
  expect(found("Shared", "blog")).toBe("2026-12-10-shared.md");
  expect(found("Math", "wiki")).toBeUndefined();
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

test("problemsIn: links to nothing, but not ones inside code or front matter", () => {
  const pages = readPages(folders({ "b.md": page('"B"', "draft: true\n") }));
  const source = '---\ntitle: "[[Front]]"\n---\n[[B]] and [[C]] and `[[D]]`\n\n```\n[[E]]\n```\n\n[[F|g]]\n';
  expect(problemsIn("a.md", source, pages, "wiki")).toEqual([problem("a.md", "[[C]]"), problem("a.md", "[[F|g]]")]);
});

test("check: names each link to nothing and exits 1; drafts are not checked", () => {
  const dirs = folders(
    { "a.md": page('"A"', "", "[[B]] [[Post]] [[Nowhere]]"), "b.md": page('"B"', "draft: true\n", "[[Also Nowhere]]") },
    { "2026-01-01-post.md": page('"Post"', "", "[[A]] [[Gone]]") },
  );
  const run = (...args: string[]) => {
    const r = spawnSync("node", [script, ...args], { encoding: "utf8" });
    return { status: r.status, out: r.stdout.trim() };
  };
  const a = problem("a.md", "[[Nowhere]]");
  const post = problem("2026-01-01-post.md", "[[Gone]]");
  expect(run("check", dirs.wiki, dirs.blog)).toEqual({ status: 1, out: `${a}\n${post}` });
  expect(run("check", dirs.wiki, dirs.blog, join(dirs.wiki, "a.md"))).toEqual({ status: 1, out: a });
  expect(run("check", dirs.wiki, dirs.blog, join(dirs.blog, "2026-01-01-post.md"))).toEqual({ status: 1, out: post });
  expect(run("check", dirs.wiki, dirs.blog, join(dirs.wiki, "b.md"))).toEqual({ status: 0, out: "" });
  expect(run("check", dirs.wiki, dirs.blog, join(dirs.wiki, "gone.md"))).toEqual({ status: 0, out: "" });
  expect(run("check", dirs.wiki).status).toBe(2);
});
