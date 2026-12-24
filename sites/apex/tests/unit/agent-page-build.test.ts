// The page's switch and its build: off means no /agents/ at all; on builds only the live agents.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { agentPaletteCss } from "@bottomuplabs/ui/agents/palette";
import { agentPagesOn, LIVE_AGENTS } from "../../src/lib/agent-pages.mjs";

const site = fileURLToPath(new URL("../..", import.meta.url));
const astro = fileURLToPath(new URL("../../../../node_modules/.bin/astro", import.meta.url));
const FIXTURES = {
  LINES_DIR: fileURLToPath(new URL("../fixtures/lines", import.meta.url)),
  TIMELINE_DIR: fileURLToPath(new URL("../fixtures/timeline", import.meta.url)),
  HIS_TIMELINE_DIR: `${fileURLToPath(new URL("../fixtures/timeline", import.meta.url))}/his`,
  DAYS_DIR: fileURLToPath(new URL("../../../blog/tests/fixtures/days", import.meta.url)),
  HOME_MONTH: "2026-12",
  LEARNING_FEED: "",
};

test("only the exact value 1 turns the pages on", () => {
  const was = process.env["AGENT_PAGES"];
  try {
    for (const [v, on] of [[undefined, false], ["", false], ["0", false], ["true", false], [" 1", false], ["11", false], ["1", true]] as const) {
      if (v === undefined) delete process.env["AGENT_PAGES"];
      else process.env["AGENT_PAGES"] = v;
      expect(agentPagesOn(), JSON.stringify(v)).toBe(on);
    }
  } finally {
    if (was === undefined) delete process.env["AGENT_PAGES"];
    else process.env["AGENT_PAGES"] = was;
  }
});

test("the package scripts that build the site turn the pages on, dev does not", () => {
  const scripts = (JSON.parse(readFileSync(join(site, "package.json"), "utf8")) as { scripts: Record<string, string> }).scripts;
  for (const name of ["build", "build:fixtures", "build:production"]) expect(scripts[name], name).toMatch(/(^|\s)AGENT_PAGES=1(\s|$)/);
  expect(scripts["dev"]).not.toMatch(/AGENT_PAGES/);
});

test.each(["rook", "postern", "akmon"])("%s's palette file is exactly agentPaletteCss", (h) => {
  const file = readFileSync(join(site, `src/styles/agent-${h}.css`), "utf8");
  expect(file.replace(/^\/\*[\s\S]*?\*\/\n/, "").trim()).toBe(agentPaletteCss(h));
});

describe("builds", { timeout: 300_000 }, () => {
  const build = (env: Record<string, string>): string => {
    const out = mkdtempSync(join(tmpdir(), "apex-agents-"));
    const base: Record<string, string | undefined> = { ...process.env, ...FIXTURES };
    delete base["AGENT_PAGES"];
    const run = spawnSync(astro, ["build", "--outDir", out], { cwd: site, encoding: "utf8", env: { ...base, ...env } });
    expect(run.status, run.stdout + run.stderr).toBe(0);
    return out;
  };
  test("with the switch off there is no /agents/ at all", () => {
    for (const env of [{}, { AGENT_PAGES: "" }, { AGENT_PAGES: "0" }]) expect(existsSync(join(build(env), "agents")), JSON.stringify(env)).toBe(false);
  });
  test("with it on, exactly the live agents have a page, built from the data", () => {
    const out = build({ AGENT_PAGES: "1" });
    expect(LIVE_AGENTS).toEqual(["rook", "postern", "akmon"]);
    const VOICE: Record<string, string | null> = { rook: "A node that comes back on its own. Every reboot that needs a hand is a defect.", postern: "Handing work over with instructions good enough that nobody has to guess.", akmon: null };
    for (const h of LIVE_AGENTS) {
      const html = readFileSync(join(out, "agents", h, "index.html"), "utf8");
      expect(html).toContain(`<h1>${h[0]!.toUpperCase()}${h.slice(1)}</h1>`);
      if (VOICE[h]) expect(html).toContain(VOICE[h]);
      else expect(html).not.toContain("mast-voice");
      expect(html).toContain("What is not live yet");
      expect(html).toContain("No reading yet.");
      expect(html.match(/What is not live yet/g)).toHaveLength(1);
    }
    for (const h of ["hindcast", "house", "evenhand"]) expect(existsSync(join(out, "agents", h)), h).toBe(false);
  });
});
