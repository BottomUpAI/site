import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const script = fileURLToPath(new URL("../check-cross-links.mjs", import.meta.url));
const check = (...args: string[]) => {
  const run = spawnSync("node", [script, ...args], { encoding: "utf8" });
  return { status: run.status, out: run.stdout.trim(), err: run.stderr.trim() };
};
/** A built site in a scratch folder. */
const dist = (files: Record<string, string>) => {
  const root = mkdtempSync(join(tmpdir(), "cross-links-"));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
};
const a = (href: string) => `<p><a class="x" href="${href}">link</a></p>`;

const WIKI = {
  "index.html": "<h1>Wiki</h1>",
  "anki/index.html": '<h1>Anki</h1><h2 id="why">Why</h2><h2 class="x" id="café">Café</h2>',
  "404.html": "<h1>404</h1>",
  "sitemap.xml": "<urlset/>",
};

test("links to pages, files and headings the other site builds are fine, and counted", () => {
  const wiki = dist(WIKI);
  const blog = dist({
    "index.html": [
      a("https://wiki.bottomuplabs.ai/"),
      a("https://wiki.bottomuplabs.ai"),
      a("https://wiki.bottomuplabs.ai/anki/"),
      a("https://wiki.bottomuplabs.ai/anki"),
      a("https://wiki.bottomuplabs.ai/anki/index.html"),
      a("https://wiki.bottomuplabs.ai/anki/#why"),
      a("https://wiki.bottomuplabs.ai/anki/?from=blog#why"),
      a("https://wiki.bottomuplabs.ai/anki/#caf%C3%A9"),
      a("https://wiki.bottomuplabs.ai/anki/#"),
      a("https://wiki.bottomuplabs.ai/sitemap.xml"),
    ].join("\n"),
  });
  expect(check(`blog.bottomuplabs.ai=${blog}`, `wiki.bottomuplabs.ai=${wiki}`)).toEqual({ status: 0, out: "ok 10 cross-site links", err: "" });
});

test("a link to a page or heading the other site does not build is a problem, each named", () => {
  const wiki = dist(WIKI);
  const blog = dist({
    "index.html": a("https://wiki.bottomuplabs.ai/anki/"),
    "2026/01/02/x/index.html": [
      a("https://wiki.bottomuplabs.ai/mathematics/"),
      a("https://wiki.bottomuplabs.ai/anki/#recovery"),
      a("https://wiki.bottomuplabs.ai/anki/extra/"),
      a("https://wiki.bottomuplabs.ai/sitemap.xml#x"),
      `<a href='https://wiki.bottomuplabs.ai/gone/'>single quotes</a>`,
      a("https://wiki.bottomuplabs.ai/../outside/"),
    ].join("\n"),
  });
  const run = check(`blog.bottomuplabs.ai=${blog}`, `wiki.bottomuplabs.ai=${wiki}`);
  expect(run.status).toBe(1);
  expect(run.err.split("\n")).toEqual([
    "blog.bottomuplabs.ai: 2026/01/02/x/index.html: https://wiki.bottomuplabs.ai/mathematics/: no such page",
    "blog.bottomuplabs.ai: 2026/01/02/x/index.html: https://wiki.bottomuplabs.ai/anki/#recovery: no such heading",
    "blog.bottomuplabs.ai: 2026/01/02/x/index.html: https://wiki.bottomuplabs.ai/anki/extra/: no such page",
    "blog.bottomuplabs.ai: 2026/01/02/x/index.html: https://wiki.bottomuplabs.ai/sitemap.xml#x: no such heading",
    "blog.bottomuplabs.ai: 2026/01/02/x/index.html: https://wiki.bottomuplabs.ai/gone/: no such page",
    "blog.bottomuplabs.ai: 2026/01/02/x/index.html: https://wiki.bottomuplabs.ai/outside/: no such page",
    "6 broken cross-site links",
  ]);
});

test("every pair is checked, both ways; a site's links to itself and to other hosts are not this check's", () => {
  const apex = dist({ "index.html": a("https://wiki.bottomuplabs.ai/nope/") + a("https://bottomuplabs.ai/nope/") + a("/nope/") });
  const wiki = dist({
    ...WIKI,
    "anki/index.html": a("https://bottomuplabs.ai/about/") + a("https://notebooks.bottomuplabs.ai/nope/") + a("https://example.com/") + a("http://bottomuplabs.ai/about/") + a("mailto:x@bottomuplabs.ai"),
  });
  const run = check(`bottomuplabs.ai=${apex}`, `wiki.bottomuplabs.ai=${wiki}`);
  expect(run.status).toBe(1);
  expect(run.err.split("\n")).toEqual([
    "bottomuplabs.ai: index.html: https://wiki.bottomuplabs.ai/nope/: no such page",
    "wiki.bottomuplabs.ai: anki/index.html: https://bottomuplabs.ai/about/: no such page",
    "2 broken cross-site links",
  ]);
});

test("a host is not confused with one it is the end of", () => {
  const apex = dist({ "index.html": "<h1>Home</h1>" });
  const wiki = dist({ ...WIKI, "anki/index.html": a("https://notbottomuplabs.ai/x/") + a("https://bottomuplabs.ai.example.com/x/") });
  expect(check(`bottomuplabs.ai=${apex}`, `wiki.bottomuplabs.ai=${wiki}`)).toMatchObject({ status: 0, out: "ok 0 cross-site links" });
});

test("ids and links in comments, scripts and code samples are not the page's", () => {
  const wiki = dist({ ...WIKI, "anki/index.html": '<h1>Anki</h1><!-- <h2 id="why"> --><script>var s = \'<h2 id="why">\';</script><pre>&lt;h2 id="why"&gt;</pre>' });
  const blog = dist({ "index.html": a("https://wiki.bottomuplabs.ai/anki/#why") + '<!-- <a href="https://wiki.bottomuplabs.ai/commented/">x</a> -->' });
  const run = check(`blog.bottomuplabs.ai=${blog}`, `wiki.bottomuplabs.ai=${wiki}`);
  expect(run.status).toBe(1);
  expect(run.err.split("\n")).toEqual(["blog.bottomuplabs.ai: index.html: https://wiki.bottomuplabs.ai/anki/#why: no such heading", "1 broken cross-site link"]);
});

test("usage, a build that is not there, and a single site are errors of their own", () => {
  expect(check().status).toBe(2);
  expect(check("wiki.bottomuplabs.ai").status).toBe(2);
  const wiki = dist(WIKI);
  expect(check(`wiki.bottomuplabs.ai=${wiki}`).status).toBe(2);
  const missing = check(`wiki.bottomuplabs.ai=${wiki}`, `blog.bottomuplabs.ai=${join(tmpdir(), "no-such-dist")}`);
  expect(missing.status).toBe(2);
  expect(missing.err).toContain("no-such-dist: no such folder (build that site first)");
});
