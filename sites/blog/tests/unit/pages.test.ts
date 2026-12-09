// Builds the site from the fixture posts and reads what came out.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, test } from "vitest";

const site = fileURLToPath(new URL("../..", import.meta.url));
const astro = fileURLToPath(new URL("../../../../node_modules/.bin/astro", import.meta.url));
const FIXTURES = fileURLToPath(new URL("../fixtures/posts", import.meta.url));

function build(posts: string) {
  const out = mkdtempSync(join(tmpdir(), "blog-site-"));
  const run = spawnSync(astro, ["build", "--outDir", out], { cwd: site, encoding: "utf8", env: { ...process.env, POSTS_DIR: posts } });
  return { out, status: run.status, log: run.stdout + run.stderr };
}

function scratch(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "blog-posts-"));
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
const main = (path: string) => page(path).replace(/^[\s\S]*<main[^>]*>/, "").replace(/<\/main>[\s\S]*$/, "");
const text = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const links = (html: string) => [...html.matchAll(/<a\b[^>]*?\bhref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => [m[1]!, text(m[2]!)]);

const DAY = "2026/01/02/with-day-data/index.html";
const PLAIN = "2026/01/03/plain/index.html";
const LONG = "2026/01/01/long/index.html";

beforeAll(() => {
  const built = build(FIXTURES);
  expect(built.status, built.log).toBe(0);
  out = built.out;
}, 180_000);

describe("the fixture site", () => {
  test("has exactly these files: no draft, no archive pages", () => {
    expect(files(out).filter((path) => !path.startsWith("_astro/"))).toEqual(["404.html", LONG, DAY, PLAIN, "days.json", "favicon.svg", "index.html", "sitemap.xml"].sort());
  });

  test("the index lists the published posts newest first, each with its date", () => {
    expect(links(main("index.html"))).toEqual([
      ["/2026/01/03/plain/", "A plain fixture post"],
      ["/2026/01/02/with-day-data/", "A fixture post with day data"],
      ["/2026/01/01/long/", "A long fixture post"],
    ]);
    expect([...main("index.html").matchAll(/<time datetime="([^"]+)"[^>]*>([^<]+)</g)].map((m) => [m[1], m[2]])).toEqual([
      ["2026-01-03", "2026-01-03"],
      ["2026-01-02", "2026-01-02"],
      ["2026-01-01", "2026-01-01"],
    ]);
    expect(text(main("index.html"))).toContain("Fixture description of the post with day data.");
  });

  test("a post shows its title, date and body", () => {
    const html = main(PLAIN);
    expect(html).toMatch(/<h1[^>]*>A plain fixture post<\/h1>/);
    expect(html).toContain('<time datetime="2026-01-03"');
    expect(html).toMatch(/<h2[^>]*>A heading<\/h2>/);
    expect(html).toContain("astro-code");
    expect(page(PLAIN)).toContain("<title>A plain fixture post · Nathan Douglas</title>");
  });

  test("day data is a block of its own after the post's prose", () => {
    const html = main(DAY);
    const aside = /<aside\b[^>]*aria-labelledby="([^"]+)"[^>]*>([\s\S]*)<\/aside>/.exec(html)!;
    expect(aside).not.toBeNull();
    expect(html.indexOf("comes from the JSON file beside this post")).toBeLessThan(aside.index);
    expect(html.slice(aside.index + aside[0].length)).not.toContain("<p>Fixture");
    const block = aside[2]!;
    expect(block).toMatch(new RegExp(`<h2[^>]*id="${aside[1]}"[^>]*>Day record</h2>`));
    expect(text(block)).toMatch(/Focus 4 Energy 2\.5/);
    // One list per kind, kinds in first-appearance order, headed as written.
    expect([...block.matchAll(/<h3[^>]*>([^<]+)<\/h3>/g)].map((m) => m[1])).toEqual(["mathacademy", "notebook", "anki"]);
    expect(links(block)).toEqual([["https://notebooks.bottomuplabs.ai/", "Fixture lesson one"]]);
    expect(text(block)).toMatch(/Fixture lesson one 40 XP Done Fixture lesson two Review notebook Fixture notebook Not done/);
  });

  test("markup in day data is shown as text, never as HTML", () => {
    const block = /<aside\b[\s\S]*<\/aside>/.exec(main(DAY))![0];
    expect(block).not.toMatch(/<b>|<script|<i>/);
    expect(block).toContain("&lt;b&gt;bold&lt;/b&gt; &amp; &lt;script&gt;alert(1)&lt;/script&gt;");
    expect(block).toContain("&lt;i&gt;120&lt;/i&gt; cards");
  });

  test("a post without day data has no such block", () => {
    expect(main(PLAIN)).not.toContain("<aside");
    expect(main(PLAIN)).not.toContain("Day record");
  });

  test("each post links to the newer and the older one", () => {
    const nav = (path: string) => /<nav\b[^>]*aria-label="Posts"[^>]*>[\s\S]*?<\/nav>/.exec(main(path))?.[0] ?? "";
    expect(links(nav(DAY))).toEqual([
      ["/2026/01/03/plain/", "A plain fixture post"],
      ["/2026/01/01/long/", "A long fixture post"],
    ]);
    expect(text(nav(DAY))).toBe("Newer A plain fixture post Older A long fixture post");
    expect(text(nav(PLAIN))).toBe("Older A fixture post with day data");
    expect(text(nav(LONG))).toBe("Newer A fixture post with day data");
  });

  test("days.json holds every published day, with its post's address", () => {
    const days = JSON.parse(page("days.json"));
    expect(days).toHaveLength(1);
    expect(days[0]).toMatchObject({ version: 1, date: "2026-01-02", focus: 4, energy: 2.5, url: "https://blog.bottomuplabs.ai/2026/01/02/with-day-data/" });
    expect(days[0].items).toHaveLength(4);
    expect(days[0].items[3].title).toBe("<b>bold</b> & <script>alert(1)</script>");
  });

  test("the sitemap lists the index and the published posts", () => {
    expect([...page("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])).toEqual([
      "https://blog.bottomuplabs.ai/",
      "https://blog.bottomuplabs.ai/2026/01/03/plain/",
      "https://blog.bottomuplabs.ai/2026/01/02/with-day-data/",
      "https://blog.bottomuplabs.ai/2026/01/01/long/",
    ]);
  });

  test("nothing of a draft is anywhere in the build", () => {
    for (const path of files(out).filter((p) => /\.(html|json|xml)$/.test(p))) {
      expect(page(path), path).not.toMatch(/DRAFT-BODY-MARK|DRAFT-DATA-MARK|a-draft|A fixture draft|draft-kind/);
    }
  });

  test("pages are this site's: canonical address, home link, navigation", () => {
    expect(page(DAY)).toContain('<link rel="canonical" href="https://blog.bottomuplabs.ai/2026/01/02/with-day-data/"');
    expect(page("index.html")).toContain('<link rel="canonical" href="https://blog.bottomuplabs.ai/"');
    const header = /<header[\s\S]*?<\/header>/.exec(page("index.html"))![0];
    expect(links(header)).toEqual([
      ["https://bottomuplabs.ai/", "Nathan Douglas"],
      ["/", "Blog"],
      ["https://wiki.bottomuplabs.ai/", "Wiki"],
      ["https://notebooks.bottomuplabs.ai/", "Notebooks"],
    ]);
    expect(page(DAY)).toContain('content="Fixture description of the post with day data."');
  });
});

describe("builds that must fail, or must not", () => {
  const post = (date: string, more = "") => `---\ntitle: T\ndate: ${date}\n${more}---\n\nBody.\n`;
  const day = (date: string) => JSON.stringify({ version: 1, date, items: [] });

  test.each([
    ["a front matter date that disagrees with the file name", { "2026-01-05-x.md": post("2026-01-06") }, "2026-01-05-x.md: date: 2026-01-06 does not match the file name"],
    ["day data with no post", { "2026-01-05-x.md": post("2026-01-05"), "2026-01-06-y.json": day("2026-01-06") }, "2026-01-06-y.json: no post beside it (2026-01-06-y.md)"],
    ["day data that fails the schema", { "2026-01-05-x.md": post("2026-01-05"), "2026-01-05-x.json": '{"version":1,"date":"2026-01-05","items":[{"kind":"a"}]}' }, "2026-01-05-x.json: items.0.title: required"],
    ["an unknown front matter key", { "2026-01-05-x.md": post("2026-01-05", "tags: [a]\n") }, "tags"],
    ["a post with no title", { "2026-01-05-x.md": "---\ndate: 2026-01-05\n---\n\nBody.\n" }, "title"],
  ])("%s fails the build, named", (_, tree, message) => {
    const built = build(scratch(tree));
    expect(built.status, built.log).not.toBe(0);
    expect(built.log).toContain(message);
  }, 180_000);

  test("no posts at all still builds, with an index that lists nothing", () => {
    const built = build(scratch({}));
    expect(built.status, built.log).toBe(0);
    const index = readFileSync(join(built.out, "index.html"), "utf8");
    expect(index).toContain("<h1");
    expect(index).not.toMatch(/<main[\s\S]*<ul[\s\S]*<\/main>/);
    expect(JSON.parse(readFileSync(join(built.out, "days.json"), "utf8"))).toEqual([]);
  }, 180_000);
});
