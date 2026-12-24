// The page's switch and its build: off means no /agents/ at all; on builds only the live agents.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { agentPaletteCss } from "@bottomuplabs/ui/agents/palette";
import { AGENTS, agentOf } from "../../src/lib/agent-data.ts";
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

test("no comment in the site's stylesheets swallows a rule (an unclosed comment eats the rules after it)", () => {
  const dir = join(site, "src/styles");
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".css"))) {
    const text = readFileSync(join(dir, f), "utf8");
    for (const m of text.matchAll(/\/\*[\s\S]*?(?:\*\/|$)/g)) expect(m[0], `${f}: a rule inside a comment`).not.toMatch(/\{[^}]*\}/);
    expect(text.replace(/\/\*[\s\S]*?\*\//g, ""), `${f}: a comment never closed`).not.toContain("/*");
  }
  // the crumb's own rules are live, not commented out
  const page = readFileSync(join(dir, "agent-page.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  for (const sel of [".agentpage .crumb {", ".agentpage .crumb span:first-child {", ".agentpage .crumb span + span {"]) expect(page, sel).toContain(sel);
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
    expect(LIVE_AGENTS).toEqual(expect.arrayContaining(["rook", "postern", "akmon"]));
    for (const h of LIVE_AGENTS) {
      const html = readFileSync(join(out, "agents", h, "index.html"), "utf8");
      const agent = agentOf(h)!;
      expect(html).toContain(`<h1>${agent.name}</h1>`);
      if (agent.voice !== null) expect(html.includes(agent.voice) || html.includes(agent.voice.replace(/"/g, "&quot;").replace(/'/g, "&#39;")), `${h}: its own words`).toBe(true);
      if (agent.notLive.length + agent.arrives.length > 0) expect(html.match(/What is not live yet/g), h).toHaveLength(1);
      else expect(html, h).not.toContain("What is not live yet");
    }
    expect(readFileSync(join(out, "agents", "rook", "index.html"), "utf8")).toContain("No reading yet.");
    for (const a of AGENTS.filter((x) => !LIVE_AGENTS.includes(x.handle))) expect(existsSync(join(out, "agents", a.handle)), a.handle).toBe(false);
  });
});
