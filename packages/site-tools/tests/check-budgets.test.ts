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
