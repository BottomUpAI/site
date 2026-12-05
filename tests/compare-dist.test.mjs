// Tests for scripts/compare-dist.mjs, on small scratch trees.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../scripts/compare-dist.mjs", import.meta.url));

function tree(files) {
  const root = mkdtempSync(join(tmpdir(), "compare-dist-"));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

const compare = (a, b) => spawnSync("node", [script, tree(a), tree(b)], { encoding: "utf8" });

const SITE = {
  "index.html": '<link rel="stylesheet" href="/_astro/Base.AAAA1111.css"><p>hi</p>',
  "about.txt": "about",
  "_astro/Base.AAAA1111.css": "body{color:red}",
  "_astro/inter.BBBB2222.woff2": "font-bytes",
};

test("identical trees are equivalent", () => {
  const result = compare(SITE, SITE);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^equivalent$/m);
});

test("a hash-only rename, in _astro/ and where it is referenced, is equivalent", () => {
  const renamed = {
    "index.html": '<link rel="stylesheet" href="/_astro/Base.ZZZZ9999.css"><p>hi</p>',
    "about.txt": "about",
    "_astro/Base.ZZZZ9999.css": "body{color:red}",
    "_astro/inter.YYYY8888.woff2": "font-bytes",
  };
  assert.equal(compare(SITE, renamed).status, 0);
});

test("a missing file is named", () => {
  const { "about.txt": _gone, ...rest } = SITE;
  const result = compare(SITE, rest);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /about\.txt/);
});

test("an added file is named", () => {
  const result = compare(SITE, { ...SITE, "extra/index.html": "x" });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /extra\/index\.html/);
});

test("one changed byte in a page is named", () => {
  const result = compare(SITE, { ...SITE, "index.html": SITE["index.html"].replace("hi", "ho") });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /index\.html/);
});

test("an extra font fails", () => {
  const result = compare(SITE, { ...SITE, "_astro/serif.CCCC3333.woff2": "more-font" });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /woff2/);
});

test("a font of a different size fails", () => {
  const result = compare(SITE, { ...SITE, "_astro/inter.BBBB2222.woff2": "font-bytes-longer" });
  assert.equal(result.status, 1);
});

test("changed CSS rules fail", () => {
  assert.equal(compare(SITE, { ...SITE, "_astro/Base.AAAA1111.css": "body{color:blue}" }).status, 1);
});

// Astro names each component's scoped styles after a hash of the component's
// file path, so moving a component renames them everywhere.
const SCOPED = {
  "index.html": '<link rel="stylesheet" href="/_astro/Base.AAAA1111.css"><nav data-astro-cid-aaaa1111><p data-astro-cid-bbbb2222>hi</p></nav>',
  "_astro/Base.AAAA1111.css": "nav[data-astro-cid-aaaa1111]{color:red}p[data-astro-cid-bbbb2222]{color:blue}",
};

test("scoped-style ids that are renamed consistently are equivalent", () => {
  const moved = {
    "index.html": SCOPED["index.html"].replaceAll("aaaa1111", "cccc3333").replaceAll("bbbb2222", "dddd4444"),
    "_astro/Base.AAAA1111.css": SCOPED["_astro/Base.AAAA1111.css"].replaceAll("aaaa1111", "cccc3333").replaceAll("bbbb2222", "dddd4444"),
  };
  assert.equal(compare(SCOPED, moved).status, 0);
});

test("scoped-style ids that end up on different elements are not equivalent", () => {
  const swapped = {
    ...SCOPED,
    "index.html": SCOPED["index.html"].replace("<nav data-astro-cid-aaaa1111>", "<nav data-astro-cid-bbbb2222>"),
  };
  assert.equal(compare(SCOPED, swapped).status, 1);
  const merged = {
    "index.html": SCOPED["index.html"].replaceAll("bbbb2222", "aaaa1111"),
    "_astro/Base.AAAA1111.css": SCOPED["_astro/Base.AAAA1111.css"].replaceAll("bbbb2222", "aaaa1111"),
  };
  assert.equal(compare(SCOPED, merged).status, 1);
});

// ---- Cases a per-file comparison would miss ----

test("a scoped-style id in a page that its stylesheet does not use is not equivalent", () => {
  const detached = { ...SCOPED, "_astro/Base.AAAA1111.css": SCOPED["_astro/Base.AAAA1111.css"].replaceAll("aaaa1111", "zzzz9999") };
  assert.equal(compare(SCOPED, detached).status, 1);
});

const TWO_PAGES = {
  "index.html": '<link rel="stylesheet" href="/_astro/index.AAAA1111.css">',
  "about/index.html": '<link rel="stylesheet" href="/_astro/index.BBBB2222.css">',
  "_astro/index.AAAA1111.css": "h1{color:red}",
  "_astro/index.BBBB2222.css": "h1{color:blue}",
};

test("two pages swapping same-named stylesheets is not equivalent", () => {
  const swapped = {
    ...TWO_PAGES,
    "index.html": TWO_PAGES["about/index.html"],
    "about/index.html": TWO_PAGES["index.html"],
  };
  const result = compare(TWO_PAGES, swapped);
  assert.equal(result.status, 1, result.stdout);
});

test("same-named stylesheets under new hashes, each still on its own page, is equivalent", () => {
  const rehashed = {
    "index.html": '<link rel="stylesheet" href="/_astro/index.CCCC3333.css">',
    "about/index.html": '<link rel="stylesheet" href="/_astro/index.DDDD4444.css">',
    "_astro/index.CCCC3333.css": "h1{color:red}",
    "_astro/index.DDDD4444.css": "h1{color:blue}",
  };
  const result = compare(TWO_PAGES, rehashed);
  assert.equal(result.status, 0, result.stdout);
});

test("a reference to an asset that is not there is named", () => {
  const { "_astro/Base.AAAA1111.css": _gone, ...rest } = SITE;
  const result = compare(rest, rest);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Base\.AAAA1111\.css/);
});

test("a font of the same size but different bytes fails", () => {
  assert.equal(compare(SITE, { ...SITE, "_astro/inter.BBBB2222.woff2": "FONT-BYTES" }).status, 1);
});

test("a font reached only through a stylesheet is compared too", () => {
  const withFont = {
    "index.html": '<link rel="stylesheet" href="/_astro/Base.AAAA1111.css">',
    "_astro/Base.AAAA1111.css": "@font-face{src:url(/_astro/inter.BBBB2222.woff2)}",
    "_astro/inter.BBBB2222.woff2": "font-bytes",
  };
  const changed = { ...withFont, "_astro/inter.BBBB2222.woff2": "FONT-BYTES" };
  assert.equal(compare(withFont, withFont).status, 0);
  assert.equal(compare(withFont, changed).status, 1);
});

test("two empty directories are not a site", () => {
  assert.equal(compare({}, {}).status, 1);
});
