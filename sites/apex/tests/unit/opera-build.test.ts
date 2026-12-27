// The contract "a new piece is a folder and a record, no code in the page", built: with OPERA_DIR on the fixtures, the piece that plays has its page, its text and its chunk, and each piece
// the door leaves out leaves NOTHING in dist: no page, no file, no chunk, no picture, no string (a marker in each is searched for in every file and every file's name).
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";

const site = fileURLToPath(new URL("../..", import.meta.url));
const astro = fileURLToPath(new URL("../../../../node_modules/.bin/astro", import.meta.url));
const FIX = fileURLToPath(new URL("../fixtures/opera", import.meta.url));
// a piece is a folder with a record or a scene of its own; open/, closed/ and solo/ are folders of pieces for the house's tests, not pieces
const isPiece = (d: string) => ["record.json", "scene.js"].some((f) => existsSync(join(FIX, d, f)));
const LEFT_OUT = readdirSync(FIX).filter((d) => d !== "plays-fine" && isPiece(d));
const markOf = (slug: string) => {
  const file = ["scene.js", "record.json"].map((f) => join(FIX, slug, f)).find((f) => existsSync(f))!;
  return /MARK-[A-Z]+-[0-9a-f]+/.exec(readFileSync(file, "utf8"))![0];
};
test("the fixtures hold pieces left out for every reason, each with its own marker", () => {
  expect(LEFT_OUT.length).toBeGreaterThanOrEqual(13);
  expect(LEFT_OUT).not.toContain("open");
  expect(new Set(LEFT_OUT.map(markOf)).size).toBe(LEFT_OUT.length);
});

const FIXTURES = {
  JOURNALS_DIR: fileURLToPath(new URL("../../../blog/tests/fixtures/journals", import.meta.url)),
  TIMELINE_DIR: fileURLToPath(new URL("../fixtures/timeline", import.meta.url)),
  HIS_TIMELINE_DIR: `${fileURLToPath(new URL("../fixtures/timeline", import.meta.url))}/his`,
  DAYS_DIR: fileURLToPath(new URL("../../../blog/tests/fixtures/days", import.meta.url)),
  HOME_MONTH: "2026-12",
  LEARNING_FEED: "",
  PAPER_DIR: mkdtempSync(join(tmpdir(), "apex-opera-no-paper-")),   // no newspaper: a printed story may link to a play that was on that day, and the links check answers for it
};
const build = (operaDir: string): string => {
  const out = mkdtempSync(join(tmpdir(), "apex-opera-"));
  const run = spawnSync(astro, ["build", "--outDir", out], { cwd: site, encoding: "utf8", env: { ...process.env, ...FIXTURES, LOOK: "chart", AGENT_PAGES: "1", COUNCIL_PAGE: "1", OPERA_DIR: operaDir } });
  expect(run.status, run.stdout + run.stderr).toBe(0);
  return out;
};
const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));

describe("builds", { timeout: 400_000 }, () => {
  test("the piece that plays has its page; each piece left out leaves nothing anywhere in dist", () => {
    const out = build(FIX);
    const files = walk(out);
    // the page, with the playbill and the script as text
    const html = readFileSync(join(out, "opera", "plays-fine", "index.html"), "utf8");
    expect(html).toContain("<h1>Title MARK-PLAYS-3f9a</h1>");
    expect(html).toContain("A line MARK-PLAYS-3f9a.");
    expect(html).toContain('data-line="a1"');
    expect(html).toContain("A stage direction MARK-PLAYS-3f9a.");
    expect(html).toContain("A source MARK-PLAYS-3f9a.");
    // its chunk and its picture are in dist, and nothing of the others
    expect(files.some((f) => /plays-fine\.[\w-]+\.js$/.test(f) || readFileSync(f).includes("MARK-PLAYS-3f9a")), "the piece's own chunk").toBe(true);
    expect(files.some((f) => /board-MARK-PLAYS-3f9a\.[\w-]+\.webp$/.test(f)), "the piece's picture").toBe(true);
    for (const slug of LEFT_OUT) {
      const mark = markOf(slug);
      expect(existsSync(join(out, "opera", slug)), `${slug}: a page`).toBe(false);
      expect(files.filter((f) => f.includes(mark) || f.includes(slug)).map((f) => f.slice(out.length)), `${slug}: a file named for it`).toEqual([]);
      const hits = files.filter((f) => readFileSync(f).includes(mark));
      expect(hits.map((f) => f.slice(out.length)), `${slug}: ${mark} appears in`).toEqual([]);
    }
    expect(readdirSync(join(out, "opera")).sort()).toEqual(["index.html", "plays-fine"]);
    // the agent's page (built here, as the footer is) links the piece that plays
    expect(readFileSync(join(out, "agents", "postern", "index.html"), "utf8")).toContain("/opera/plays-fine/");
  });

  test("with no piece the door lets in there is no /opera/ page at all, and no piece's string anywhere", () => {
    const only = mkdtempSync(join(tmpdir(), "apex-opera-none-"));
    for (const slug of LEFT_OUT) { mkdirSync(join(only, slug)); cpSync(join(FIX, slug), join(only, slug), { recursive: true }); }
    const out = build(only);
    expect(existsSync(join(out, "opera")), "an /opera/ folder").toBe(false);
    expect(existsSync(join(out, "agents", "postern", "index.html")), "the agent pages are in this build").toBe(true);
    expect(walk(out).filter((f) => f.endsWith(".html") && /href="(https:\/\/bottomuplabs\.ai)?\/opera\//.test(readFileSync(f, "utf8"))).map((f) => f.slice(out.length)), "a link to the house").toEqual([]);
    for (const f of walk(out)) for (const slug of LEFT_OUT) expect(readFileSync(f).includes(markOf(slug)), `${slug} in ${f.slice(out.length)}`).toBe(false);
  });
});
