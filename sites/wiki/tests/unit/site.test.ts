// Builds the site from the fixture pages and reads what came out.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, test } from "vitest";

const site = fileURLToPath(new URL("../..", import.meta.url));
const astro = fileURLToPath(new URL("../../../../node_modules/.bin/astro", import.meta.url));
const FIXTURES = fileURLToPath(new URL("../fixtures/pages", import.meta.url));
const REVISIONS = fileURLToPath(new URL("../fixtures/revisions.json", import.meta.url));
/** Today, as the build reckons it. (Read before and after: a run may cross midnight.) */
const today = () => new Date().toISOString().slice(0, 10);

function build(pages: string, env: Record<string, string> = {}) {
  const out = mkdtempSync(join(tmpdir(), "wiki-site-"));
  // Not this run's CI or REVISIONS_FILE: each build says what it wants.
  const { CI: _, REVISIONS_FILE: __, ...rest } = process.env;
  const run = spawnSync(astro, ["build", "--outDir", out], { cwd: site, encoding: "utf8", env: { ...rest, PAGES_DIR: pages, ...env } });
  return { out, status: run.status, log: run.stdout + run.stderr };
}

function scratch(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "wiki-pages-"));
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
  return dir;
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
const page = (path: string) => readFileSync(join(out, path), "utf8");
const mainOf = (html: string) => html.replace(/^[\s\S]*<main[^>]*>/, "").replace(/<\/main>[\s\S]*$/, "");
const main = (path: string) => mainOf(page(path));
const text = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const links = (html: string) => [...html.matchAll(/<a\b[^>]*?\bhref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => [m[1]!, text(m[2]!)]);
const list = (html: string, name: string) => new RegExp(`<ul\\b[^>]*class="[^"]*\\b${name}\\b[^"]*"[^>]*>[\\s\\S]*?</ul>`).exec(html)?.[0] ?? "";
const contents = (html: string) => /<nav\b[^>]*aria-label="Contents"[^>]*>[\s\S]*?<\/nav>/.exec(html)?.[0] ?? "";

const PUBLISHED = ["described", "filler-1", "filler-2", "filler-3", "filler-4", "filler-5", "filler-6", "filler-7", "long", "short", "two-headings"];

beforeAll(() => {
  const built = build(FIXTURES, { REVISIONS_FILE: REVISIONS });
  expect(built.status, built.log).toBe(0);
  out = built.out;
}, 180_000);

describe("the fixture site", () => {
  test("has exactly these files: one page each, nothing for the draft, and the answers for the three removed addresses", () => {
    expect(files(out).filter((path) => !path.startsWith("_astro/") && !path.startsWith("share/"))).toEqual(
      ["404.html", "favicon.svg", "index.html", "sitemap.xml", ...["mathacademy", "mathematics", "generative-ai-policy"].map((s) => `${s}/index.html`), ...PUBLISHED.map((slug) => `${slug}/index.html`)].sort(),
    );
  });

  test("a page shows its title, then when it was last revised and its history, then its body", () => {
    const html = main("long/index.html");
    expect(html).toMatch(/<h1[^>]*>Long fixture page<\/h1>/);
    const line = /<p\b[^>]*class="[^"]*\brevised\b[^"]*"[^>]*>[\s\S]*?<\/p>/.exec(html)!;
    expect(line).not.toBeNull();
    expect(text(line[0])).toBe("Last revised 2026-02-03 · History");
    expect(line[0]).toMatch(/<time datetime="2026-02-03"[^>]*>2026-02-03<\/time>/);
    expect(links(line[0])).toEqual([["https://github.com/BottomUpAI/site/commits/main/sites/wiki/src/content/pages/long.md", "History"]]);
    expect(html.indexOf("<h1")).toBeLessThan(line.index);
    expect(line.index).toBeLessThan(html.indexOf("Fixture page for tests."));
    expect(html).toContain("astro-code");
    expect(page("long/index.html")).toContain("<title>Long fixture page · Bottom-Up Labs</title>");
  });

  test("a page with three or more sections lists them under Contents, each linked to its heading", () => {
    const html = main("long/index.html");
    const nav = contents(html);
    expect(text(nav)).toBe("Contents First part Second part Third part Fourth part");
    expect(links(nav)).toEqual([
      ["#first-part", "First part"],
      ["#second-part", "Second part"],
      ["#third-part", "Third part"],
      ["#fourth-part", "Fourth part"],
    ]);
    for (const id of ["first-part", "second-part", "third-part", "fourth-part"]) expect(html).toMatch(new RegExp(`<h2[^>]*id="${id}"`));
    expect(html.indexOf("Last revised")).toBeLessThan(html.indexOf(nav));
    expect(html.indexOf(nav)).toBeLessThan(html.indexOf("Fixture page for tests."));
  });

  test("a page with fewer has no Contents", () => {
    for (const slug of ["two-headings", "short", "described"]) {
      expect(contents(main(`${slug}/index.html`))).toBe("");
      expect(text(main(`${slug}/index.html`))).not.toContain("Contents");
    }
  });

  test("the front page lists every page by title, whatever its case, with its date and its own first sentence", () => {
    const all = list(main("index.html"), "all");
    expect(links(all)).toEqual([
      ["/filler-3/", "apple fixture page"],
      ["/described/", "Described fixture page"],
      ["/filler-1/", "Filler fixture page 1"],
      ["/filler-2/", "Filler fixture page 2"],
      ["/filler-4/", "Filler fixture page 4"],
      ["/filler-5/", "Filler fixture page 5"],
      ["/filler-6/", "Filler fixture page 6"],
      ["/filler-7/", "Filler fixture page 7"],
      ["/long/", "Long fixture page"],
      ["/short/", "Short fixture page"],
      ["/two-headings/", "Two-heading fixture page"],
    ]);
    expect([...all.matchAll(/<time datetime="([^"]+)"[^>]*>([^<]+)</g)].map((m) => m[1] === m[2] && m[1]).slice(0, 3)).toEqual(["2026-01-15", "2026-01-20", "2026-01-01"]);
    expect(text(all)).toContain("Described fixture page 2026-01-20 Fixture page for tests. Filler");
  });

  test("with more than ten pages, the five most recently revised come first, ties by title", () => {
    const html = main("index.html");
    const recent = list(html, "recent");
    expect(html).toMatch(/<h2[^>]*>Recently revised<\/h2>/);
    expect(links(recent)).toEqual([
      ["/long/", "Long fixture page"],
      ["/described/", "Described fixture page"],
      ["/filler-3/", "apple fixture page"],
      ["/filler-4/", "Filler fixture page 4"],
      ["/two-headings/", "Two-heading fixture page"],
    ]);
    expect(html.indexOf(recent)).toBeLessThan(html.indexOf(list(html, "all")));
    // critique A5/B12: the list of every page under the recent five (and the drawer) had no heading; it has one now
    expect(html).toMatch(/<section[^>]*aria-labelledby="all-pages"[^>]*>\s*<h2 id="all-pages"[^>]*>All pages<\/h2>\s*<ul\b[^>]*class="[^"]*\ball\b/);
    expect(page("index.html")).toContain("<title>Wiki · Bottom-Up Labs</title>");
  });

  test("the sitemap lists the front page and the published pages", () => {
    expect([...page("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort()).toEqual(
      ["https://wiki.bottomuplabs.ai/", ...PUBLISHED.map((slug) => `https://wiki.bottomuplabs.ai/${slug}/`)].sort(),
    );
  });

  test("nothing of a draft is anywhere in the build", () => {
    for (const path of files(out).filter((p) => /\.(html|json|xml)$/.test(p))) {
      expect(page(path), path).not.toMatch(/DRAFT-BODY-MARK|DRAFT-DESCRIPTION-MARK|a-draft|A fixture draft|2026-03-01/);
    }
  });

  test("pages are this site's: canonical address, description, home link, navigation", () => {
    expect(page("long/index.html")).toContain('<link rel="canonical" href="https://wiki.bottomuplabs.ai/long/"');
    expect(page("index.html")).toContain('<link rel="canonical" href="https://wiki.bottomuplabs.ai/"');
    expect(page("described/index.html")).toContain('<meta name="description" content="Fixture description of a page."');
    expect(page("short/index.html")).toContain('<meta name="description" content="Short fixture page"');
    const header = /<header[\s\S]*?<\/header>/.exec(page("index.html"))![0];
    expect(links(header)).toEqual([
      ["https://bottomuplabs.ai/", "Bottom-Up Labs"],
      ["/", "Wiki"],
      ["https://blog.bottomuplabs.ai/", "Journals"],
      ["https://notebooks.bottomuplabs.ai/", "Notebooks"],
    ]);
    expect(text(main("404.html"))).toBe("404 Page not found. Wiki");
  });
});

describe("other builds", () => {
  const md = (title: string, more = "") => `---\ntitle: ${title}\n${more}---\n\nBody.\n`;

  test("with ten pages or fewer there is no Recently revised; a page git knows nothing of is revised today", () => {
    const before = today();
    const built = build(scratch({ "b.md": md("Bee"), "a.md": md("Ay"), "c.md": md("Sea") }));
    const after = today();
    expect(built.status, built.log).toBe(0);
    const index = mainOf(readFileSync(join(built.out, "index.html"), "utf8"));
    expect(index).not.toContain("Recently revised");
    expect(links(index)).toEqual([["/a/", "Ay"], ["/b/", "Bee"], ["/c/", "Sea"]]);
    const page = text(mainOf(readFileSync(join(built.out, "a/index.html"), "utf8")));
    expect([before, after].some((day) => page.includes(`Last revised ${day} · History`)), page).toBe(true);
  }, 180_000);

  test("dates come from the repository the pages are in", () => {
    const root = mkdtempSync(join(tmpdir(), "wiki-repo-"));
    mkdirSync(join(root, "pages"));
    writeFileSync(join(root, "pages/a.md"), md("Ay"));
    const git = (args: string[]) =>
      execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], {
        cwd: root,
        stdio: "ignore",
        env: { ...process.env, GIT_AUTHOR_DATE: "2026-02-03T12:00:00+00:00", GIT_COMMITTER_DATE: "2026-02-03T12:00:00+00:00" },
      });
    git(["init", "-q", "-b", "main"]);
    git(["add", "-A"]);
    git(["commit", "-q", "-m", "a page"]);
    const built = build(join(root, "pages"), { CI: "true" });
    expect(built.status, built.log).toBe(0);
    expect(text(mainOf(readFileSync(join(built.out, "a/index.html"), "utf8")))).toContain("Last revised 2026-02-03 · History");

    // A page no commit revises has no date. Locally it shows today's; CI,
    // whose build is the one published, refuses and names it.
    // (Unlike a.md: git takes a new file much like another for a copy of it, with its history.)
    writeFileSync(join(root, "pages/mech.md"), "---\ntitle: Mech\ndescription: Something else entirely.\n---\n\nNothing in common with the other page at all.\n");
    git(["add", "-A"]);
    git(["commit", "-q", "-m", "Import a page [no-revision]"]);
    const undated = build(join(root, "pages"), { CI: "true" });
    expect(undated.status, undated.log).not.toBe(0);
    expect(undated.log).toContain("mech.md: no commit revises it");
    expect(undated.log).not.toContain("a.md: no commit");
    expect(build(join(root, "pages")).status).toBe(0);
    git(["rm", "-q", "pages/mech.md"]);
    git(["commit", "-q", "-m", "Remove it"]);

    // The same repository cloned without its history: CI must refuse, not guess.
    writeFileSync(join(root, "pages/a.md"), md("Ay", "description: Changed.\n"));
    git(["commit", "-q", "-am", "revise"]);
    const shallow = mkdtempSync(join(tmpdir(), "wiki-shallow-"));
    execFileSync("git", ["clone", "-q", "--depth", "1", `file://${root}`, shallow], { stdio: "ignore" });
    const refused = build(join(shallow, "pages"), { CI: "true" });
    expect(refused.status, refused.log).not.toBe(0);
    expect(refused.log).toContain("the wiki needs the repository's full history for its revision dates");
    expect(refused.log).not.toContain("another user owns it");

    // A full clone that git refuses to read because another user owns it is
    // not a shallow one, and its fix is not fetch-depth.
    // Without the machine's own git settings: GitHub's runners trust every folder (safe.directory = *).
    const foreign = build(join(root, "pages"), { CI: "true", GIT_TEST_ASSUME_DIFFERENT_OWNER: "1", GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null" });
    expect(foreign.status, foreign.log).not.toBe(0);
    expect(foreign.log).toContain("git refuses to read this checkout because another user owns it");
    expect(foreign.log).toContain("safe.directory");
    expect(foreign.log).not.toContain("needs the repository's full history");
  }, 360_000);

  test("in CI, pages that are not in a repository at all are refused too", () => {
    const refused = build(scratch({ "a.md": md("Ay") }), { CI: "true" });
    expect(refused.status, refused.log).not.toBe(0);
    expect(refused.log).toContain("the wiki needs the repository's full history for its revision dates");
    // With no pages there are no dates to get wrong.
    expect(build(scratch({}), { CI: "true" }).status).toBe(0);
  }, 180_000);

  test.each([
    ["an unknown front matter key", { "x.md": md("T", "tags: [a]\n") }, 'Unrecognized key: "tags"'],
    ["a date in the front matter", { "x.md": md("T", "date: 2026-01-05\n") }, 'Unrecognized key: "date"'],
    ["a page with no title", { "x.md": "---\ndescription: D\n---\n\nBody.\n" }, "title: "],
    ["a title that is not text", { "x.md": md("2026") }, "title: "],
    ["a file name that is not a slug", { "Maths_History.md": md("T") }, "Maths_History.md: must be named slug.md (a-z, 0-9, -)"],
    ["a name the site uses", { "404.md": md("T") }, "404.md: this name is used by the site"],
  ])("%s fails the build, named", (_, tree, message) => {
    const built = build(scratch(tree));
    expect(built.status, built.log).not.toBe(0);
    expect(built.log).toContain(message);
    // Astro reports a front matter that fails the schema itself, by page.
    if ("x.md" in tree) expect(built.log).toContain("x data does not match collection schema");
  }, 180_000);

  test("no pages at all still builds, with a front page that lists nothing", () => {
    const built = build(scratch({}));
    expect(built.status, built.log).toBe(0);
    const index = readFileSync(join(built.out, "index.html"), "utf8");
    expect(index).toContain("<h1");
    expect(index).not.toMatch(/<main[\s\S]*<ul[\s\S]*<\/main>/);
  }, 180_000);
});
