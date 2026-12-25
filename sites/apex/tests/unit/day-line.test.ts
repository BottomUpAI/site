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

test("the front page shows the line of days: one link to the blog's page of days, named by the span of the record", () => {
  const html = frontPage(FIXTURE_DAYS);
  const line = /<section\b[^>]*class="day-line[\s\S]*?<\/section>/.exec(html)![0];
  expect(html.indexOf("day-line")).toBeGreaterThan(html.indexOf('id="name"'));
  // The region keeps the grid's accessible name; the one link leads to the days page and says what it is.
  expect(line).toMatch(/aria-label="Days, Dec 20, 2025 to Jan 5, 2026"/);
  expect([...line.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map((m) => m[1])).toEqual(["https://blog.bottomuplabs.ai/days/"]);
  expect(line).toContain("Days, Dec 20, 2025 to Jan 5, 2026: all the days");
  // No day square, no per-day link, no script: the grid it replaces is gone.
  expect(line).not.toMatch(/day-sq|<script/);
  // Twenty-four flags drawn (the phone shows the latest fourteen), the knot for a day with no record.
  expect(line.match(/class="dl-f[ "]/g)!.length).toBe(24);
  expect(line).toContain("dl-none");
}, 180_000);

test("with no day records the front page has no grid", () => {
  expect(frontPage(mkdtempSync(join(tmpdir(), "apex-days-")))).not.toContain("day-line");
}, 180_000);
