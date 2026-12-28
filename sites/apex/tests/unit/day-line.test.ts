// Builds the apex with the blog's fixture days, and with none: the line of days is on the Learning page, and no longer on the front page.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const site = fileURLToPath(new URL("../..", import.meta.url));
const astro = fileURLToPath(new URL("../../../../node_modules/.bin/astro", import.meta.url));
const FIXTURE_DAYS = fileURLToPath(new URL("../../../blog/tests/fixtures/days", import.meta.url));
const FEED = fileURLToPath(new URL("../fixtures/learning/feed.json", import.meta.url));

function pages(days: string): { front: string; learning: string } {
  const out = mkdtempSync(join(tmpdir(), "apex-site-"));
  const run = spawnSync(astro, ["build", "--outDir", out], { cwd: site, encoding: "utf8", env: { ...process.env, DAYS_DIR: days, LEARNING_FEED: FEED } });
  expect(run.status, run.stdout + run.stderr).toBe(0);
  return { front: readFileSync(join(out, "index.html"), "utf8"), learning: readFileSync(join(out, "learning/index.html"), "utf8") };
}

test("the line of days is on the Learning page, below the counts, one link to darkdell.net/days/ and one plain sentence; the front page has none", () => {
  const { front, learning } = pages(FIXTURE_DAYS);
  expect(front).not.toMatch(/day-line|blog\.bottomuplabs\.ai\/days|darkdell\.net\/days/);
  const line = /<section\b[^>]*class="day-line[\s\S]*?<\/section>/.exec(learning)![0];
  // Below the counts (the stands), above the subjects.
  expect(learning.indexOf("day-line")).toBeGreaterThan(learning.indexOf('aria-label="Figures"'));
  expect(learning.indexOf("day-line")).toBeLessThan(learning.search(/<h2[^>]*>Subjects</));
  // The region keeps its name from the span of the record; the one link leads to Darkdell's days and says what it is.
  expect(line).toMatch(/aria-label="Days, Dec 20, 2025 to Jan 5, 2026"/);
  expect([...line.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map((m) => m[1])).toEqual(["https://darkdell.net/days/"]);
  expect(line).toContain("Days, Dec 20, 2025 to Jan 5, 2026: all the days");
  expect(line).not.toMatch(/day-sq|<script/);
  // Twenty-four flags drawn (the phone shows the latest fourteen), the knot for a day with no record.
  expect(line.match(/class="dl-f[ "]/g)!.length).toBe(24);
  expect(line).toContain("dl-none");
  // The one sentence before it: what a flag is. No key, no legend.
  expect(/<div class="paper rh-words rh-days[^"]*"[^>]*>\s*<p[^>]*>([^<]*)<\/p>/.exec(learning)![1]).toBe("One flag a day, with a band for each kind of work done on it.");
  expect(learning).not.toContain("dl-key");
}, 180_000);

test("with no day records the Learning page has no line of days", () => {
  expect(pages(mkdtempSync(join(tmpdir(), "apex-days-"))).learning).not.toContain("day-line");
}, 180_000);
