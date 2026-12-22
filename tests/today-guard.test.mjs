// The `today` guard: no agent runs his `today` command or writes the folder
// his daily lines live in. It is a Claude Code PreToolUse hook on Bash.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const GUARD = fileURLToPath(new URL("../tools/authorship/today-guard.mjs", import.meta.url));
const MESSAGE = 'Refused: the daily line is his; he types it with ! today "…". No agent runs today or writes content/pages/lines.';

function guard(input) {
  return spawnSync(process.execPath, [GUARD], { input: typeof input === "string" ? input : JSON.stringify(input), encoding: "utf8" });
}

const bash = (command) => guard({ tool_name: "Bash", tool_input: { command } });

function refuses(command) {
  const result = bash(command);
  assert.equal(result.status, 2, `should refuse: ${command}`);
  assert.equal(result.stderr.trim(), MESSAGE);
}

function allows(command) {
  const result = bash(command);
  assert.equal(result.status, 0, `should allow: ${command}\n${result.stderr}`);
}

// --- Bypasses a review found (Dec 22) ---------------------------------------

const PAGES = "sites/apex/src/content/pages";
for (const command of [
  `echo x > ${PAGES}/l\\ines/2026-12-22.md`,         // backslash inside the folder name
  `cd ${PAGES} && echo x > l\\ines/2026-12-22.md`,
  `echo x > ${PAGES}/Lines/2026-12-22.md`,           // letter case: the Mac's disk ignores it
  `cd ${PAGES}/LINES && echo x > 2026-12-22.md`,
  `to""day "x"`,                                      // quotes or a backslash inside the command name
  `to'd'ay x`,
  `t\\oday x`,
  `\\today x`,
  `~/.local/bin/to""day x`,
  `sort x -olines/2026-12-22.md`,                     // an attached option hiding a fixed name
  `cd ${PAGES} && sort x -olines/note.md`,
  `sort x -9lines/$d.md`,
]) test(`refuses: ${command}`, () => refuses(command));

// --- The plan's cases -------------------------------------------------------

test('refuses: today "x"', () => refuses('today "x"'));
test('refuses: cd ~/src/site && today "x"', () => refuses('cd ~/src/site && today "x"'));
test("refuses: echo x > sites/apex/src/content/pages/lines/2026-12-22.md", () => refuses("echo x > sites/apex/src/content/pages/lines/2026-12-22.md"));
test("allows: uv run tools/today.py", () => allows("uv run tools/today.py"));
test("allows: cat today.md", () => allows("cat today.md"));
test("allows: git status", () => allows("git status"));

// --- The controller's cases (Ruling 10) ------------------------------------

test('allows: git commit -m "feat: his today command; agents can\'t run it"', () => allows('git commit -m "feat: his today command; agents can\'t run it"'));
test("allows: grep -n today README.md", () => allows("grep -n today README.md"));
test('refuses: tools/today/today.sh "x"', () => refuses('tools/today/today.sh "x"'));
test('refuses: ~/.local/bin/today "x"', () => refuses('~/.local/bin/today "x"'));
test("refuses: bash -c 'today \"x\"'", () => refuses("bash -c 'today \"x\"'"));

// --- Command position, both ways --------------------------------------------

test("refuses today wherever a command starts", () => {
  for (const command of [
    "today",
    "today x",
    "  today",
    "git pull; today x",
    "true || today x",
    "echo x | today",
    "echo x |today",
    "(today x)",
    "x=$(today)",
    "x=`today`",
    "{ today x; }",
    "if today; then :; fi",
    "if ! today x; then :; fi",
    "xargs today < f",
    "xargs -I{} today {} < f",
    "env today x",
    "env A=1 today x",
    "A=1 today x",
    "exec today x",
    "command today x",
    "sudo today x",
    "nohup today x &",
    "sh -c 'today x'",
    'zsh -lc "today x"',
    "/Users/someone/.local/bin/today x",
    "./today x",
    "echo hi\ntoday x",
    "timeout 5 today x",
    "timeout -s KILL 5s today x",
    "timeout -k 2 5 today x",
    "nice today x",
    "nice -n 5 today x",
    'bash --norc -c "today x"',
    '"$HOME"/.local/bin/today x',
  ]) refuses(command);
});

test("refuses any command naming today.sh, tools/today/ or the lines folder", () => {
  for (const command of [
    "bash tools/today/today.sh x",
    "sh ./today.sh x",
    "cp x tools/today/",
    "ls ~/src/site/sites/apex/src/content/pages/lines",
    "cat > /tmp/x/content/pages/lines/2026-12-22.md",
    "rm content/pages/lines/2026-12-22.md",
  ]) refuses(command);
});

test("refuses the lines folder by a relative path one cd away", () => {
  for (const command of [
    'cd sites/apex/src/content/pages && printf "x\\n" > lines/2026-12-21.md',
    "cd sites/apex/src/content && mkdir -p pages/lines && echo x > pages/lines/2026-12-21.md",
    "cd sites/apex/src/content/pages && cat > lines/2026-12-21.md <<EOF\nx\nEOF",
    "cd sites/apex/src/content/pages && cat >lines/2026-12-21.md <<EOF\nx\nEOF",
    "cd sites/apex/src/content/pages && cp /tmp/x 'lines/2026-12-21.md'",
    "cd sites/apex/src/content/pages && touch lines/2026-12-21.md",
    "cd sites/apex/src/content/pages && rm lines/2026-12-21.md",
    "ls pages/lines",
  ]) refuses(command);
});

test("refuses a computed line file name (Ruling 29)", () => {
  for (const command of [
    "cd sites/apex/src/content/pages && echo hi > lines/$(date +%F).md",
    'cd sites/apex/src/content/pages && echo hi > "lines/$d.md"',
    "echo hi > lines/$(date +%F).md",
    "echo hi > lines/`date +%F`.md",
    'cp x "lines/${d}.md"',
    "sort x -olines/$d.md",
  ]) refuses(command);
});

test("refuses lines/ followed by anything when the command names pages or apex/src (Ruling 29)", () => {
  for (const command of [
    "cd sites/apex/src/content/pages && echo hi > lines/today.md",
    "cd sites/apex/src && cat content/x lines/x",
    "cd pages; ls lines/",
    "cd sites/apex/src/content/pages && echo hi > 'lines/x.md'",
  ]) refuses(command);
});

test("refuses the lines folder with its name quoted", () => {
  for (const command of [
    'cd sites/apex/src/content/pages && echo x > "lines"/note.md',
    "cd sites/apex/src/content && echo x > pages/'lines'/note.md",
    'echo x > "lines"/2026-12-22.md',
    'echo x > "lines"/$d.md',
    'sh tools/"today"/today."sh" x',
  ]) refuses(command);
});

test("allows the tests' own lines, and other folders that end in lines", () => {
  for (const command of [
    "cat sites/apex/tests/fixtures/lines/2026-12-20.md",
    "ls tests/fixtures/pages tests/fixtures/lines/",
    'cp "tests/fixtures/lines/$d.md" /tmp/x',
    "cat deadlines/$d.md",
    "ls pipelines/`date +%F`",
  ]) allows(command);
});

test("allows today as an ordinary word", () => {
  for (const command of [
    "echo today",
    'echo "today x"',
    "git log --since today",
    'rg " today " docs/',
    "grep -c 'today' notes.txt",
    'git commit -m "fix! today it works"',
    "uv run tools/today.py --no-launch",
    "python3 tools/today.py",
    "cat today.md",
    "ls todays-notes",
    "echo yesterday",
    "echo today-ish",
    "node tools/authorship/today-guard.mjs < input.json",
    "ls sites/apex/src/content/pages",
    "wc -l lines.txt",
    "grep -n deadlines/ notes.md",
    "uv run tools/stats.py --lines 2026-12-21",
  ]) allows(command);
});

// --- The adapter ------------------------------------------------------------

test("other tools pass", () => {
  assert.equal(guard({ tool_name: "Write", tool_input: { file_path: "x", content: 'today "x"' } }).status, 0);
  assert.equal(guard({ tool_name: "Read", tool_input: { file_path: "content/pages/lines/2026-12-22.md" } }).status, 0);
});

test("a call it can't read is refused", () => {
  assert.equal(guard("not json").status, 2);
  for (const input of [null, [], 3, "s", {}, { tool_name: 3 }, { tool_name: null, tool_input: { command: "ls" } }]) {
    assert.equal(guard(JSON.stringify(input)).status, 2, JSON.stringify(input));
  }
  assert.equal(guard({ tool_name: "Bash", tool_input: {} }).status, 2);
  assert.equal(guard({ tool_name: "Bash", tool_input: { command: 3 } }).status, 2);
});

test("the repo's Claude Code settings run the guard on Bash, failing open only when it is missing", () => {
  const settings = JSON.parse(readFileSync(new URL("../.claude/settings.json", import.meta.url), "utf8"));
  const entry = settings.hooks.PreToolUse.find((e) => e.matcher === "Bash");
  assert.ok(entry, "a PreToolUse entry for Bash");
  const command = entry.hooks[0].command;
  assert.match(command, /tools\/authorship\/today-guard\.mjs/);
  assert.ok(!/\|\|\s*true/.test(command), "never swallows a refusal");

  const repo = fileURLToPath(new URL("..", import.meta.url));
  const input = JSON.stringify({ tool_name: "Bash", tool_input: { command: 'today "x"' } });
  const run = (projectDir, env = process.env) => spawnSync("/bin/sh", ["-c", command], { input, encoding: "utf8", env: { ...env, CLAUDE_PROJECT_DIR: projectDir } });
  const refused = run(repo);
  assert.equal(refused.status, 2);
  assert.equal(refused.stderr.trim(), MESSAGE);
  assert.equal(run(mkdtempSync(join(tmpdir(), "no-guard-"))).status, 0, "no guard in the project: fail open");
  assert.equal(run(repo, { PATH: "/nonexistent" }).status, 2, "no node: refuse");
});
