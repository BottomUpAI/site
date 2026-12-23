// The council page is off unless COUNCIL_PAGE=1 (the Master of Banners' R-2).
// Unset or empty is off: unlike LEARNING_FEED, whose empty value means "use the
// real feed", this switch has no "real" value to fall back to. A build with it
// off has no /council/ route and nothing links to it, whatever the live feeds
// hold, so the page and the writer's one new field can't reach production
// before Nathan says yes (Y2).
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, test, vi } from "vitest";
import { councilPageOn } from "../../src/lib/council-page.mjs";

const site = fileURLToPath(new URL("../..", import.meta.url));
const astro = fileURLToPath(new URL("../../../../node_modules/.bin/astro", import.meta.url));
const FIXTURES = {
  LINES_DIR: fileURLToPath(new URL("../fixtures/lines", import.meta.url)),
  TIMELINE_DIR: fileURLToPath(new URL("../fixtures/timeline", import.meta.url)),
  HIS_TIMELINE_DIR: `${fileURLToPath(new URL("../fixtures/timeline", import.meta.url))}/his`,
  DAYS_DIR: fileURLToPath(new URL("../../../blog/tests/fixtures/days", import.meta.url)),
  HOME_MONTH: "2026-12",
};
const LIVE = fileURLToPath(new URL("../../../../packages/ui/tests/live/fixtures/good", import.meta.url));

afterEach(() => vi.unstubAllEnvs());

describe("the switch", () => {
  test("only the exact value 1 turns it on", () => {
    for (const [value, on] of [
      [undefined, false],
      ["", false],
      ["0", false],
      ["true", false],
      ["yes", false],
      [" 1", false],
      ["1 ", false],
      ["11", false],
      ["1", true],
    ] as const) {
      if (value === undefined) vi.unstubAllEnvs();
      else vi.stubEnv("COUNCIL_PAGE", value);
      if (value === undefined) delete process.env["COUNCIL_PAGE"];
      expect(councilPageOn(), JSON.stringify(value)).toBe(on);
    }
  });
});

/** Every file under a folder, as text where it is text. */
function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
}

function build(env: Record<string, string | undefined>): string {
  const out = mkdtempSync(join(tmpdir(), "apex-switch-"));
  const base: Record<string, string | undefined> = { ...process.env, ...FIXTURES };
  delete base["COUNCIL_PAGE"];
  // The live feeds are written by the house, not built; a page that drew them
  // in a production build would show real-shaped data here.
  const run = spawnSync(astro, ["build", "--outDir", out], { cwd: site, encoding: "utf8", env: { ...base, ...env } });
  expect(run.status, run.stdout + run.stderr).toBe(0);
  mkdirSync(join(out, "live", "v1"), { recursive: true });
  cpSync(LIVE, join(out, "live", "v1"), { recursive: true });
  return out;
}

/** Whether any file in the build links to the council page. */
function linksToCouncil(out: string): string[] {
  const hits: string[] = [];
  for (const file of walk(out)) {
    if (!/\.(html|js|css|json|xml|txt|webmanifest|map)$/.test(file) || file.includes(`${join("live", "v1")}`)) continue;
    const text = readFileSync(file, "utf8");
    if (/href\s*=\s*["']?\/?council\b|["']\/council\/?["']|\/council\//.test(text)) hits.push(file.slice(out.length));
  }
  return hits;
}

describe("a build with the switch off has no council page and no link to it", { timeout: 300_000 }, () => {
  // `build:production` sets LEARNING_FEED= and the switch empty; the deploy
  // workflow's dry run is the plain `npm run build`; a third has it empty.
  const cases: [string, Record<string, string | undefined>][] = [
    ["as build:production builds (COUNCIL_PAGE and LEARNING_FEED empty)", { COUNCIL_PAGE: "", LEARNING_FEED: "" }],
    ["as the dry run's plain build builds (neither set)", { LEARNING_FEED: "" }],
    ["with COUNCIL_PAGE=0", { COUNCIL_PAGE: "0", LEARNING_FEED: "" }],
  ];
  for (const [name, env] of cases) {
    test(name, () => {
      const out = build(env);
      expect(existsSync(join(out, "council")), "dist/council").toBe(false);
      expect(linksToCouncil(out)).toEqual([]);
      expect(existsSync(join(out, "index.html"))).toBe(true);
    });
  }
});

test("a build with COUNCIL_PAGE=1 has the page", { timeout: 300_000 }, () => {
  const out = build({ COUNCIL_PAGE: "1", LEARNING_FEED: "" });
  expect(existsSync(join(out, "council", "index.html"))).toBe(true);
});

test("the package scripts: only the fixtures build turns the page on", () => {
  const scripts = (JSON.parse(readFileSync(join(site, "package.json"), "utf8")) as { scripts: Record<string, string> }).scripts;
  expect(scripts["build:fixtures"]).toMatch(/(^|\s)COUNCIL_PAGE=1(\s|$)/);
  for (const name of ["build", "build:production", "dev", "preview"]) expect(scripts[name], name).not.toMatch(/COUNCIL_PAGE=1/);
});
