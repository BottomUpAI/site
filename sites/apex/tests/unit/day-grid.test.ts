// Builds the apex with the blog's fixture days, and with none, and reads the front page.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const site = fileURLToPath(new URL("../..", import.meta.url));
const astro = fileURLToPath(new URL("../../../../node_modules/.bin/astro", import.meta.url));
const FIXTURE_DAYS = fileURLToPath(new URL("../../../blog/tests/fixtures/days", import.meta.url));

function frontPage(days: string): string {
  const out = mkdtempSync(join(tmpdir(), "apex-site-"));
  const run = spawnSync(astro, ["build", "--outDir", out], { cwd: site, encoding: "utf8", env: { ...process.env, DAYS_DIR: days } });
  expect(run.status, run.stdout + run.stderr).toBe(0);
  return readFileSync(join(out, "index.html"), "utf8");
}

test("the front page shows the grid of days, each recorded day a link to the blog", () => {
  const html = frontPage(FIXTURE_DAYS);
  const grid = /<section\b[^>]*class="day-grid[\s\S]*?<\/section>/.exec(html)![0];
  expect(html.indexOf("day-grid")).toBeGreaterThan(html.indexOf('id="name"'));
  expect([...grid.matchAll(/<a\b[^>]*class="day-sq[^"]*"[^>]*href="([^"]+)"[^>]*aria-label="([^":]+):/g)].map((m) => [m[1], m[2]])).toEqual([
    // Newest week first.
    ["https://blog.bottomuplabs.ai/2026/01/05/", "Jan 5, 2026"],
    // One post that day, named in the record: the square goes straight to it.
    ["https://blog.bottomuplabs.ai/2026/01/02/with-day-data/", "Jan 2, 2026"],
    ["https://blog.bottomuplabs.ai/2025/12/20/", "Dec 20, 2025"],
  ]);
  // Each week back is fainter: the newest shows in full, the oldest barely.
  const fades = [...grid.matchAll(/class="wk[^"]*"[^>]*style="--fade:([\d.]+)"/g)].map((m) => Number(m[1]));
  expect(fades[0]).toBe(1);
  expect(fades.at(-1)).toBe(0.1);
  expect(fades).toEqual([...fades].sort((x, y) => y - x));
  expect(grid).not.toMatch(/<script/);
}, 180_000);

test("with no day records the front page has no grid", () => {
  expect(frontPage(mkdtempSync(join(tmpdir(), "apex-days-")))).not.toContain("day-grid");
}, 180_000);
