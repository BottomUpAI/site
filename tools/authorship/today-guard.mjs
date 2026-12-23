// Claude Code PreToolUse hook for Bash: his daily line is his. No agent runs
// his `today` command (tools/today/today.sh) or writes the folder his lines
// live in (sites/apex/src/content/pages/lines). He types it himself, with
// `! today "…"`, which runs in his shell without going through a tool call.
//
// A command is refused when it
//   - runs `today` as a command: at the start, or after ; & | ( $( ` { or a
//     new line, after if/then/do/else/!, after xargs, env, exec, command,
//     sudo, nohup, nice, time or timeout <duration>, after VAR=value, or as
//     sh -c '…' (bash --norc -c too); bare or with a path (~/.local/bin/today,
//     "$HOME"/.local/bin/today, ./today);
//   - names today.sh or tools/today/ anywhere;
//   - names the lines folder: content/pages/lines, pages/lines, or a dated
//     file under lines/ (lines/2026-12-22.md), so `cd …/pages && … lines/…`
//     is caught too;
//   - names lines/ followed by anything while it also names pages or apex/src
//     (`cd …/pages && echo x > lines/whatever.md`);
//   - names lines/ followed by $ or a backquote anywhere, a file name the
//     shell computes (`lines/$(date +%F).md`, "lines/$d.md").
// Paths are read with and without quotes, so "lines"/ is lines/. The tests'
// folder, tests/fixtures/lines/, isn't his.
// `today` as an ordinary word (`grep today`, a commit message) passes. The
// shell has endless ways to hide a command, and this catches the plain ones.
// Known gaps: eval of a built string, aliases, `sudo -u someone today`, a
// relative path after several cd hops (`cd pages; cd lines; echo x >
// 2026-12-22.md`), and a path under the content folder spelled with glob or
// brace characters (`content/pages/li*/…`, `content/pages/{lines,}/…`), which
// the shell expands after this has read it. CI refuses any branch but
// autopublish that touches his files.
//
// Exit 0 lets the tool run; exit 2 blocks it and shows stderr to the model.
// Keep this file free of imports other than Node's builtins (node:*).
import { readFileSync } from "node:fs";

const MESSAGE = 'Refused: the daily line is his; he types it with ! today "…". No agent runs today or writes content/pages/lines.';

/** Where a command can start. */
const START = String.raw`(?:^|[;&|(\x60{\n]|\$\(|(?:^|[\s/;&|(])(?:ba|da|k|z)?sh\s+(?:-[-\w]+\s+)*-\w*c\w*\s+['"]?)`;
/** Words that can stand before a command: keywords, wrappers with their
 *  options, and variable assignments. */
const PREFIX = String.raw`(?:(?:if|then|do|else|elif|while|until|!|xargs|env|exec|command|sudo|nohup|nice|time|eval)\s+(?:-\S+\s+(?:\d\S*\s+)?)*|timeout\s+(?:-\S+\s+(?:\w+\s+)?)*\d\S*\s+|[A-Za-z_]\w*=\S*\s+)*`;
/** `today` itself, bare or with a path, ending the word. */
const Q = String.raw`['"\\]*`;
const TODAY = String.raw`${Q}(?:[^\s;&|()<>\x60]*/)?${Q}${[..."today"].join(Q)}(?=\s|$|[;&|)\x60'"])`;

const RUNS_TODAY = new RegExp(`${START}\\s*${PREFIX}${TODAY}`, "im");
/** The script, and the lines folder by any path that reaches it in one step
 *  (`content/pages/lines`, `pages/lines`, or a dated file under `lines/`).
 *  The tests' own lines (`tests/fixtures/lines/`) aren't his. */
const NAMES = /today\.sh|tools\/today\/|pages\/lines|(?:^|[\s\/'"=<>]|(?<=(?:^|\s)-[A-Za-z0-9]+))(?<!tests\/fixtures\/)lines\/\d{4}-\d{2}-\d{2}/i;
/** `lines/` as the start of a path, and that path computed by the shell. */
const LINES = /(?:^|[\s\/'"=<>(]|(?<=(?:^|\s)-[A-Za-z0-9]+))(?<!tests\/fixtures\/)lines\//i;
// Not the tail of a longer name (deadlines/), unless that is an option (-olines/).
const COMPUTED_LINE = /(?:(?<![\w-])|(?<=(?:^|\s)-[A-Za-z0-9]+))(?<!tests\/fixtures\/)lines\/[$\x60]/i;
/** The folders the lines folder sits in, named anywhere in the command. */
const NEAR_LINES = /\bpages\b|apex\/src/i;

/** Whether `command` names the script or a place his lines live. */
function namesHis(command) {
  return NAMES.test(command) || COMPUTED_LINE.test(command) || (LINES.test(command) && NEAR_LINES.test(command));
}

/** Whether an agent's Bash command must be refused. */
function refused(command) {
  // To the shell, "lines"/x and lines/x are one path.
  const unquoted = command.replace(/['"\\]/g, "");
  return namesHis(command) || namesHis(unquoted) || RUNS_TODAY.test(command);
}

const refuse = (message) => {
  process.stderr.write(`${message}\n`);
  process.exit(2);
};

try {
  let input;
  try {
    input = JSON.parse(readFileSync(0, "utf8"));
  } catch {
    refuse("Refused: the today guard could not read the tool call.");
  }
  if (typeof input !== "object" || input === null || Array.isArray(input)) refuse("Refused: the today guard could not read the tool call.");
  if (typeof input.tool_name !== "string") refuse("Refused: the today guard found no tool name in the call.");
  if (input.tool_name !== "Bash") process.exit(0);
  const command = input?.tool_input?.command;
  if (typeof command !== "string") refuse("Refused: the today guard found no command in the Bash call.");
  if (refused(command)) refuse(MESSAGE);
  process.exit(0);
} catch (error) {
  refuse(`Refused: the today guard failed (${error?.message ?? error}), so the command is not allowed.`);
}
