// Builds the site from the fixture notebooks and reads what came out.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, test } from "vitest";

const site = fileURLToPath(new URL("../..", import.meta.url));
const astro = fileURLToPath(new URL("../../../../node_modules/.bin/astro", import.meta.url));

function build(env: Record<string, string> = {}) {
  const out = mkdtempSync(join(tmpdir(), "notebooks-site-"));
  const run = spawnSync(astro, ["build", "--outDir", out], { cwd: site, encoding: "utf8", env: { ...process.env, NOTEBOOKS_DIR: "", ...env } });
  return { out, status: run.status, log: run.stdout + run.stderr };
}

function files(root: string): string[] {
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) walk(join(dir, entry.name));
      else found.push(relative(root, join(dir, entry.name)));
    }
  };
  walk(root);
  return found.sort();
}

let out = "";
let log = "";
const page = (path: string) => readFileSync(join(out, path), "utf8");
/** The text of a page's <main>, tags dropped and whitespace collapsed. */
const text = (path: string) =>
  page(path)
    .replace(/^[\s\S]*<main[^>]*>/, "")
    .replace(/<\/main>[\s\S]*$/, "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const links = (path: string) => [...page(path).replace(/^[\s\S]*<main[^>]*>/, "").matchAll(/<a\b[^>]*?\bhref="([^"]+)"/g)].map((m) => m[1]!);

beforeAll(() => {
  const built = build();
  expect(built.status, built.log).toBe(0);
  ({ out, log } = built);
}, 180_000);

describe("the fixture site", () => {
  test("has exactly these pages", () => {
    const pages = files(out).filter((path) => !path.startsWith("_astro/") && !/\.(png|jpg|gif|svg|webp)$/.test(path));
    expect(pages).toEqual([
      "404.html",
      "all/index.html",
      "basics/00-markdown/index.html",
      "basics/01-outputs/index.html",
      "basics/02-rough-edges/index.html",
      "basics/index.html",
      "borrowed/index.html",
      "borrowed/tutorial/index.html",
      "index.html",
      "long-form/00-long/index.html",
      "long-form/01-short/index.html",
      "long-form/02-next/index.html",
      "long-form/index.html",
      "sitemap.xml",
    ]);
    expect(existsSync(join(out, "favicon.svg"))).toBe(true);
  });

  test("a draft, an unlisted notebook, a subject with nothing published and a folder that isn't a subject have no pages", () => {
    for (const path of ["basics/03-draft", "basics/zz-scratch", "empty", "tools"]) expect(existsSync(join(out, path)), path).toBe(false);
  });

  test("the build says what it read, what it left out and what it couldn't show", () => {
    expect(log).toContain("tests/fixtures/notebooks");
    expect(log).toContain("4 subjects, 7 published, 1 draft, 0 reset, 1 unlisted");
    expect(log).toContain("draft: basics/03-draft");
    expect(log).toContain("unlisted: basics/zz-scratch.ipynb");
    expect(log).toContain("basics/02-rough-edges.ipynb: cell 3: image https://example.com/figure.png not shown");
    expect(log).toContain("basics/01-outputs.ipynb: cell 8: output not shown (text/html)");
  });

  test("the front page lists completed notebooks, newest first, then each subject with its count", () => {
    const home = text("index.html");
    const order = ["The one after", "A short notebook", "Every kind of output", "Markdown, start to finish", "A tutorial, worked through"];
    const at = order.map((title) => home.indexOf(title));
    expect(at.every((i) => i >= 0), home).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(home).not.toContain("A long notebook");
    expect(home).toMatch(/Long Form 3 notebooks/);
    expect(home).toMatch(/Basics 3 notebooks/);
    expect(home).toMatch(/Borrowed 1 notebook\b/);
    expect(home).not.toContain("Nothing Yet");
    expect(links("index.html")).toEqual(expect.arrayContaining(["/long-form/02-next/", "/basics/", "/borrowed/", "/long-form/", "/all/"]));
  });

  test("a subject page has its description and its notebooks in index order, each with status, date and author", () => {
    const basics = text("basics/index.html");
    expect(basics).toContain("Fixture notebooks, one for each kind of content the site shows.");
    expect(links("basics/index.html").filter((href) => href.startsWith("/basics/"))).toEqual([
      "/basics/00-markdown/",
      "/basics/01-outputs/",
      "/basics/02-rough-edges/",
    ]);
    expect(basics).toMatch(/Complete · 2026-11-03 · Nathan Douglas with Claude/);
    expect(basics).toMatch(/Complete · 2026-11-10 · Nathan Douglas\b/);
    expect(basics).toMatch(/In progress · started 2026-11-12 · Claude/);
    // A description from the index, and one taken from the notebook's first paragraph.
    expect(basics).toContain("Every kind of output a code cell can leave behind.");
    expect(basics).toContain("A first paragraph with emphasis, inline code, and a link.");
  });

  test("the full list has every published notebook, grouped by subject", () => {
    const all = links("all/index.html").filter((href) => /^\/[^/]+\/[^/]+\/$/.test(href));
    expect(all.sort()).toEqual([
      "/basics/00-markdown/",
      "/basics/01-outputs/",
      "/basics/02-rough-edges/",
      "/borrowed/tutorial/",
      "/long-form/00-long/",
      "/long-form/01-short/",
      "/long-form/02-next/",
    ]);
    expect(text("all/index.html")).toMatch(/Basics.*Markdown, start to finish/);
  });

  test("a notebook page says who wrote it and when, and links to its neighbours and its source", () => {
    const short = text("long-form/01-short/index.html");
    expect(short).toContain("Complete");
    expect(short).toContain("Started 2026-11-18");
    expect(short).toContain("Completed 2026-11-20");
    expect(short).toContain("Nathan Douglas with Claude");
    const hrefs = links("long-form/01-short/index.html");
    expect(hrefs).toEqual(expect.arrayContaining(["/long-form/", "/long-form/00-long/", "/long-form/02-next/"]));
    expect(hrefs).toContain("https://github.com/BottomUpAI/notebooks/blob/main/long-form/01-short.ipynb");
    expect(page("long-form/01-short/index.html")).toContain('<meta name="description" content="A short one, described in the index.">');
    // The last in its subject has a previous link and no next.
    expect(links("long-form/02-next/index.html")).toContain("/long-form/01-short/");
    expect(text("long-form/02-next/index.html")).not.toContain("Next");
  });

  test("a third-party notebook links to where it came from and shows its licence; the index's title wins", () => {
    const tutorial = text("borrowed/tutorial/index.html");
    expect(page("borrowed/tutorial/index.html")).toContain("<title>A tutorial, worked through · Notebooks · Nathan Douglas</title>");
    expect(tutorial).not.toContain("The original title");
    expect(tutorial).toContain("Third-party");
    expect(links("borrowed/tutorial/index.html")).toContain("https://example.com/tutorial");
    expect(tutorial).toContain("Copyright (c) 2026 An Example Author");
    expect(links("borrowed/tutorial/index.html")).toContain("https://github.com/BottomUpAI/notebooks/blob/main/borrowed/tutorial/tutorial.ipynb");
  });

  test("images are files beside the page that shows them", () => {
    const html = page("basics/00-markdown/index.html");
    const src = /<img src="(\/basics\/00-markdown\/[0-9a-f]{16}\.png)" alt="A blue and cream checkerboard"/.exec(html)?.[1];
    expect(src).toBeDefined();
    expect(readFileSync(join(out, src!)).subarray(1, 4).toString()).toBe("PNG");
    // An output image, an attachment.
    expect(page("basics/01-outputs/index.html")).toMatch(/<img class="output-image" src="\/basics\/01-outputs\/[0-9a-f]{16}\.png"/);
    expect(page("basics/02-rough-edges/index.html")).toMatch(/<img src="\/basics\/02-rough-edges\/[0-9a-f]{16}\.png" alt="pasted"/);
  });

  test("what can't be shown is said on the page", () => {
    const rough = text("basics/02-rough-edges/index.html");
    expect(page("basics/02-rough-edges/index.html")).toContain("<title>02-rough-edges · Notebooks · Nathan Douglas</title>");
    expect(rough).toContain("Image not shown: https://example.com/figure.png");
    expect(rough).toContain("Image not shown: images/gone.png");
    expect(rough).toContain("the helper");
    expect(page("basics/02-rough-edges/index.html")).not.toMatch(/alert|onclick|checks\.py/);
    const outputs = text("basics/01-outputs/index.html");
    expect(outputs).toContain("Output not shown (text/html)");
    expect(outputs).toContain("Interactive widget");
    expect(outputs).toContain("ZeroDivisionError: division by zero");
  });

  test("every page is in the sitemap, by its full address", () => {
    const sitemap = page("sitemap.xml");
    const expected = files(out)
      .filter((path) => path.endsWith("index.html"))
      .map((path) => `https://notebooks.bottomuplabs.ai/${path.replace(/index\.html$/, "")}`);
    expect([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort()).toEqual(expected.sort());
  });

  test("navigation leads to the apex, the front page, the full list and the blog", () => {
    const nav = /<header[\s\S]*?<\/header>/.exec(page("all/index.html"))?.[0] ?? "";
    expect([...nav.matchAll(/<a[^>]*href="([^"]+)"/g)].map((m) => m[1])).toEqual(["https://bottomuplabs.ai/", "/", "/all/", "https://blog.bottomuplabs.ai/", "https://wiki.bottomuplabs.ai/"]);
  });
});

describe("a notebooks checkout with a problem", () => {
  test("fails the build, naming the problem", () => {
    const root = mkdtempSync(join(tmpdir(), "broken-notebooks-"));
    mkdirSync(join(root, "nes"));
    writeFileSync(join(root, "nes/index.yaml"), "title: NES\nnotebooks:\n  00-a:\n    status: in-progress\n");
    writeFileSync(join(root, "nes/00-a.ipynb"), "{ not a notebook");
    const built = build({ NOTEBOOKS_DIR: root });
    expect(built.status).not.toBe(0);
    expect(built.log).toContain("nes/00-a.ipynb: not valid JSON");
  }, 120_000);
});

describe("a reset notebook", () => {
  test("keeps a page with its title and no contents, and is in no list", () => {
    const root = mkdtempSync(join(tmpdir(), "reset-notebooks-"));
    mkdirSync(join(root, "nes"));
    writeFileSync(
      join(root, "nes/index.yaml"),
      "title: NES\nnotebooks:\n  00-a:\n    status: complete\n    completed: 2026-11-03\n  01-b:\n    status: complete\n    started: 2026-11-04\n    completed: 2026-11-05\n    reset: 2026-12-06\n",
    );
    const notebook = (title: string, body: string) =>
      JSON.stringify({ nbformat: 4, nbformat_minor: 5, metadata: {}, cells: [{ cell_type: "markdown", metadata: {}, source: `# ${title}\n\n${body}` }] });
    writeFileSync(join(root, "nes/00-a.ipynb"), notebook("Kept", "Shown words."));
    writeFileSync(join(root, "nes/01-b.ipynb"), notebook("Blanked", "Hidden words."));
    const built = build({ NOTEBOOKS_DIR: root });
    expect(built.status, built.log).toBe(0);
    const read = (path: string) => readFileSync(join(built.out, path), "utf8");
    const page = read("nes/01-b/index.html");
    expect(page).toContain("Blanked");
    expect(page).toMatch(/Reset\s*<time datetime="2026-12-06"/);
    expect(page).not.toContain("Hidden words.");
    expect(page).not.toMatch(/Complete|Started|rel="prev"/);
    for (const list of ["index.html", "all/index.html", "nes/index.html", "sitemap.xml"]) expect(read(list), list).not.toContain("nes/01-b");
    expect(read("nes/00-a/index.html")).toContain("Shown words.");
    expect(read("nes/00-a/index.html")).not.toContain('rel="next"');
  }, 120_000);
});
