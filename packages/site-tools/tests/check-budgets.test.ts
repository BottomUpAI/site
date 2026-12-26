import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const script = fileURLToPath(new URL("../check-budgets.mjs", import.meta.url));

// A scratch site directory: dist/ files plus, usually, a budgets.json.
function site(files: Record<string, string>) {
  const cwd = mkdtempSync(join(tmpdir(), "budgets-"));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(cwd, path)), { recursive: true });
    writeFileSync(join(cwd, path), content);
  }
  return cwd;
}

const run = (cwd: string, ...args: string[]) => {
  const r = spawnSync("node", [script, "dist", ...args], { cwd, encoding: "utf8" });
  return { status: r.status, out: r.stdout + r.stderr };
};

const KB = "x".repeat(1024);
const CONFIG = JSON.stringify({
  default: { html: 2, css: 30, js: 0, fonts: 170, images: 100, total: 250 },
  overrides: [{ name: "notebook pages", match: "^notebooks/[^/]+/index\\.html$", budgets: { html: 5, total: 750 } }],
});

test("a page within its budget passes, and the budgets are printed in KB", () => {
  const r = run(site({ "budgets.json": CONFIG, "dist/index.html": KB }));
  expect(r.status, r.out).toBe(0);
  expect(r.out).toContain("budgets (KB): html 2, css 30, js 0, fonts 170, images 100, total 250");
  expect(r.out).toContain("notebook pages (KB): html 5, css 30, js 0, fonts 170, images 100, total 750");
});

test("a page over its budget fails and says which measure", () => {
  const r = run(site({ "budgets.json": CONFIG, "dist/index.html": KB.repeat(3) }));
  expect(r.status).toBe(1);
  expect(r.out).toMatch(/index\.html.*html/s);
});

test("an override applies only to pages its pattern matches", () => {
  const files = { "budgets.json": CONFIG, "dist/index.html": KB };
  expect(run(site({ ...files, "dist/notebooks/a/index.html": KB.repeat(4) })).status).toBe(0);
  expect(run(site({ ...files, "dist/other/a/index.html": KB.repeat(4) })).status).toBe(1);
});

test("a picture used twice on a page counts once; two different ones both count", () => {
  const page = (...srcs: string[]) => srcs.map((s) => `<img src="${s}">`).join("");
  const files = { "budgets.json": CONFIG, "dist/a.webp": KB.repeat(60), "dist/b.webp": KB.repeat(60) };
  expect(run(site({ ...files, "dist/index.html": page("/a.webp", "/a.webp", "/a.webp?v=2") })).status).toBe(0);
  const r = run(site({ ...files, "dist/index.html": page("/a.webp", "/b.webp") }));
  expect(r.status).toBe(1);
  expect(r.out).toMatch(/index\.html.*images/s);
});

test("--config names another file", () => {
  const cwd = site({ "elsewhere.json": CONFIG, "dist/index.html": KB });
  expect(run(cwd, "--config", "elsewhere.json").status).toBe(0);
});

test("no budgets file is an error that names the file", () => {
  const r = run(site({ "dist/index.html": KB }));
  expect(r.status).toBe(2);
  expect(r.out).toContain("budgets.json");
});

test("a budgets file with an unknown measure is an error", () => {
  const bad = JSON.stringify({ default: { html: 2, css: 30, js: 0, fonts: 170, images: 100, total: 250, video: 1 } });
  const r = run(site({ "budgets.json": bad, "dist/index.html": KB }));
  expect(r.status).toBe(2);
  expect(r.out).toContain("video");
});

test("--config=file works like --config file", () => {
  const cwd = site({ "other.json": CONFIG, "dist/index.html": KB });
  const r = run(cwd, "--config=other.json");
  expect(r.status, r.out).toBe(0);
  expect(r.out).toContain("budgets (KB): html 2,");
});

test("an unknown flag is an error, not ignored", () => {
  const r = run(site({ "budgets.json": CONFIG, "dist/index.html": KB }), "--confg", "x.json");
  expect(r.status).toBe(2);
  expect(r.out).toContain("check-budgets: unknown option --confg");
});

test("a budget that isn't a number is an error, not a budget nothing can exceed", () => {
  const config = JSON.stringify({ default: { html: "2", css: 30, js: 0, fonts: 170, images: 100, total: 250 } });
  const r = run(site({ "budgets.json": config, "dist/index.html": KB.repeat(3) }));
  expect(r.status).toBe(2);
  expect(r.out).toContain('default: "html" must be a number of KB');
});

test("an override must say which pages it is for", () => {
  const config = JSON.stringify({ ...JSON.parse(CONFIG), overrides: [{ name: "everything", budgets: { html: 500 } }] });
  const r = run(site({ "budgets.json": config, "dist/index.html": KB }));
  expect(r.status).toBe(2);
  expect(r.out).toContain('override "everything" has no "match"');
});

test("a warn-only override reports a page over its budget without failing", () => {
  const config = JSON.stringify({
    ...JSON.parse(CONFIG),
    overrides: [{ name: "notebook pages", match: "^notebooks/", warn: true, budgets: { html: 2 } }],
  });
  const r = run(site({ "budgets.json": config, "dist/index.html": KB, "dist/notebooks/a/index.html": KB.repeat(3) }));
  expect(r.status, r.out).toBe(0);
  expect(r.out).toContain("warn: notebooks/a/index.html is over its html budget (notebook pages)");
  // The same page under a budget that isn't warn-only still fails.
  const strict = run(site({ "budgets.json": CONFIG, "dist/index.html": KB, "dist/notebooks/a/index.html": KB.repeat(6) }));
  expect(strict.status).toBe(1);
});

test("a script counts with the chunks it imports (static import, side-effect import, export from, modulepreload), each once", () => {
  const cfg = JSON.stringify({ default: { html: 2, css: 30, js: 5, fonts: 170, images: 100, total: 250 } });
  const page = (extra = "") => `<script type="module" src="/_astro/a.js"></script>${extra}`;
  const chunk = (n: number) => "y".repeat(n * 1024);
  const base = {
    "budgets.json": cfg,
    "dist/_astro/a.js": `import{x}from"./b.js";import"./c.js";export*from"../_astro/d.js";${chunk(1)}`,
    "dist/_astro/b.js": `import "./c.js";${chunk(1)}`,
    "dist/_astro/c.js": chunk(1),
    "dist/_astro/d.js": chunk(1),
  };
  // 4 KB of script in all (a, b, c, d; c once): under the 5 KB budget it passes ...
  const ok = run(site({ ...base, "dist/index.html": page() }));
  expect(ok.status, ok.out).toBe(0);
  expect(ok.out).toMatch(/\b4\.[0-3]\b/);
  // ... and an extra preloaded chunk the script does not import tips it over.
  const over = run(site({ ...base, "dist/_astro/e.js": chunk(1), "dist/index.html": page('<link rel="modulepreload" href="/_astro/e.js">') }));
  expect(over.status).toBe(1);
  expect(over.out).toMatch(/js/);
  // A dynamic import() with a literal path counts like a static one (9 KB of it tips the page over); a package name is not followed.
  const dyn = run(site({ ...base, "dist/_astro/a.js": `import("./e.js");import "lodash";import"./b.js";import"./c.js";import"./d.js";${chunk(1)}`, "dist/_astro/e.js": chunk(9), "dist/index.html": page() }));
  expect(dyn.status, dyn.out).toBe(1);
  const dynSmall = run(site({ ...base, "dist/_astro/a.js": `const h=await import('./e.js');import "lodash";import"./b.js";import"./c.js";import"./d.js";${chunk(1)}`, "dist/_astro/e.js": chunk(0.5), "dist/index.html": page() }));
  expect(dynSmall.status, dynSmall.out).toBe(0);
  expect(dynSmall.out).toMatch(/\b4\.[5-9]\b/);
  // A computed path cannot be followed and is not counted.
  const computed = run(site({ ...base, "dist/_astro/a.js": `import("./"+n);import"./b.js";import"./c.js";import"./d.js";${chunk(1)}`, "dist/_astro/e.js": chunk(9), "dist/index.html": page() }));
  expect(computed.status, computed.out).toBe(0);
});

test("an import right after a block comment is followed, and a cycle of imports is counted once and ends", () => {
  const cfg = JSON.stringify({ default: { html: 2, css: 30, js: 5, fonts: 170, images: 100, total: 250 } });
  const chunk = (n: number) => "y".repeat(n * 1024);
  const files = {
    "budgets.json": cfg,
    "dist/index.html": '<script type="module" src="/_astro/a.js"></script>',
    // a -> b -> c -> a (a cycle), and b is reached right after a block comment
    "dist/_astro/a.js": `/* header */import"./b.js";${chunk(1)}`,
    "dist/_astro/b.js": `/* x */import"./c.js";/**/export*from"./c.js";${chunk(1)}`,
    "dist/_astro/c.js": `import"./a.js";${chunk(1)}`,
  };
  const r = run(site(files));
  expect(r.status, r.out).toBe(0);
  expect(r.out).toMatch(/\b3\.[0-2]\b/);
  // the same chunks, each 2 KB: 6 KB of the three, over the 5 KB budget, so the comment-led import really was counted
  const over = run(site({ ...files, "dist/_astro/b.js": `/* x */import"./c.js";${chunk(3)}` }));
  expect(over.status).toBe(1);
});

test("a dynamic import written with backticks counts like one in quotes; a template with ${…} is computed and is not", () => {
  const cfg = JSON.stringify({ default: { html: 2, css: 30, js: 5, fonts: 170, images: 100, total: 250 } });
  const files = (code: string) => ({ "budgets.json": cfg, "dist/index.html": `<script type="module" src="/_astro/a.js"></script>`, "dist/_astro/a.js": code, "dist/_astro/live.js": `import(\`./art.js\`);${"y".repeat(1024)}`, "dist/_astro/art.js": "y".repeat(9 * 1024) });
  // a.js -> live.js -> art.js, every one by backticks: 10 KB, over 5
  const tick = run(site(files("const m=import(`./live.js`);")));
  expect(tick.status, tick.out).toBe(1);
  expect(tick.out).toMatch(/over budget: index\.html: js/);
  const computed = run(site(files("const m=import(`./${name}.js`);")));
  expect(computed.status, computed.out).toBe(0);
});

test("a picture a page's stylesheet sets with url() counts, each once, beside its <img>s; fonts stay fonts", () => {
  const cfg = JSON.stringify({ default: { html: 2, css: 30, js: 0, fonts: 170, images: 100, total: 250 } });
  const files = {
    "budgets.json": cfg,
    "dist/_astro/a.css": `.w{background:url("./board.webp") top/768px}.x{background:url(/_astro/board.webp?v=1)}.y{background-image:url('../tile.png')}@font-face{src:url(./f.woff2)}`,
    "dist/_astro/board.webp": KB.repeat(60), "dist/tile.png": KB.repeat(30), "dist/_astro/f.woff2": KB.repeat(5), "dist/p.webp": KB.repeat(20),
  };
  // board once (60) + tile (30): 90, under 100
  const css = run(site({ ...files, "dist/index.html": `<link rel="stylesheet" href="/_astro/a.css">` }));
  expect(css.status, css.out).toBe(0);
  expect(css.out).toMatch(/'90\.0'/);
  // with a 20 KB <img> as well: 110, over
  const both = run(site({ ...files, "dist/index.html": `<link rel="stylesheet" href="/_astro/a.css"><img src="/p.webp">` }));
  expect(both.status).toBe(1);
  expect(both.out).toMatch(/over budget: index\.html: images/);
});

test("a picture a style attribute sets with url() counts too, each once, with the img of the same file", () => {
  const cfg = JSON.stringify({ default: { html: 2, css: 30, js: 0, fonts: 170, images: 100, total: 250 } });
  const files = { "budgets.json": cfg, "dist/a.webp": KB.repeat(40), "dist/b.webp": KB.repeat(50), "dist/c.webp": KB.repeat(30) };
  const two = run(site({ ...files, "dist/index.html": `<i style="--still:url(/a.webp)"></i><i style="background:url(&quot;/b.webp&quot;)"></i><img src="/a.webp">` }));
  expect(two.status, two.out).toBe(0);
  expect(two.out).toMatch(/'90\.0'/);
  const three = run(site({ ...files, "dist/index.html": `<i style="--still:url(/a.webp)"></i><i style="--still:url(/b.webp)"></i><i style="--still:url('/c.webp')"></i>` }));
  expect(three.status).toBe(1);
  expect(three.out).toMatch(/'120\.0'/);
});

test("a srcset counts its largest candidate, not its src; a <source>'s too", () => {
  const cfg = JSON.stringify({ default: { html: 2, css: 30, js: 0, fonts: 170, images: 100, total: 250 } });
  const files = { "budgets.json": cfg, "dist/s.webp": KB.repeat(10), "dist/m.webp": KB.repeat(40), "dist/l.webp": KB.repeat(120), "dist/x2.webp": KB.repeat(110) };
  // src is the small one; the 1200w candidate is 120 KB: over 100
  const w = run(site({ ...files, "dist/index.html": `<img src="/s.webp" srcset="/s.webp 400w, /l.webp 1200w, /m.webp 800w" sizes="50vw">` }));
  expect(w.status, w.out).toBe(1);
  expect(w.out).toMatch(/'120\.0'/);
  const x = run(site({ ...files, "dist/index.html": `<picture><source srcset="/m.webp 1x, /x2.webp 2x"><img src="/s.webp"></picture>` }));
  expect(x.out).toMatch(/'120\.0'/); // x2 (110) + the img's own src (10)
  const small = run(site({ ...files, "dist/index.html": `<img src="/s.webp" srcset="/s.webp 400w, /m.webp 800w">` }));
  expect(small.status, small.out).toBe(0);
  expect(small.out).toMatch(/'40\.0'/);
});

test("a referenced file that isn't there fails, rather than counting as 0 bytes", () => {
  for (const html of [
    '<link rel="stylesheet" href="/gone.css">',
    '<script src="/gone.js"></script>',
    '<img src="/gone.png">',
  ]) {
    const r = run(site({ "budgets.json": CONFIG, "dist/index.html": html }));
    expect(r.status, html).toBe(1);
    expect(r.out).toContain("missing: index.html references /gone.");
  }
  const font = run(site({
    "budgets.json": CONFIG,
    "dist/index.html": '<link rel="stylesheet" href="/css/a.css">',
    "dist/css/a.css": "@font-face { src: url(/fonts/gone.woff2) }",
  }));
  expect(font.status).toBe(1);
  expect(font.out).toContain("missing: index.html references /fonts/gone.woff2");
});

test("a relative font url is measured against its stylesheet, so its budget can fail", () => {
  const files = {
    "budgets.json": CONFIG,
    "dist/index.html": '<link rel="stylesheet" href="/css/a.css">',
    "dist/css/a.css": "@font-face { src: url('../fonts/big.woff2') }",
  };
  expect(run(site({ ...files, "dist/fonts/big.woff2": KB })).status).toBe(0);
  const r = run(site({ ...files, "dist/fonts/big.woff2": KB.repeat(171) }));
  expect(r.status, r.out).toBe(1);
  expect(r.out).toMatch(/index\.html.*fonts/s);
});

test("a big site's log is whole and ends with the page that is over", () => {
  const pages = Object.fromEntries(Array.from({ length: 900 }, (_, i) => [`dist/page-${i}/index.html`, "<p>small</p>"]));
  const r = run(site({ "budgets.json": CONFIG, ...pages, "dist/a-big-one/index.html": KB.repeat(31) }));
  expect(r.status).toBe(1);
  expect(r.out.trimEnd().split("\n").at(-1)).toMatch(/^over budget: a-big-one\/index\.html: html/);
});
