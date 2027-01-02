// One private temp folder per test run, removed when the run ends.
//
// Many tests make scratch folders with `mkdtempSync(join(tmpdir(), ...))` and
// never remove them; on a machine that runs the tests all day they piled up
// by the hundred thousand in /tmp. Instead of making each test clean up, a run
// points TMPDIR at one folder of its own (`os.tmpdir()` reads it on every call,
// and workers and child processes inherit it) and deletes that folder at the end.
//
// vitest: `globalSetup: [".../packages/site-tools/test-tmp.mjs"]` (setup, teardown).
// node --test: `node packages/site-tools/test-tmp.mjs node --test ...` runs the
// command with the same folder and exits with its status.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

let folder;
let before;

export function setup() {
  before = process.env.TMPDIR;
  folder = mkdtempSync(join(tmpdir(), "site-test-run-"));
  process.env.TMPDIR = folder;
}

export function teardown() {
  if (before === undefined) delete process.env.TMPDIR;
  else process.env.TMPDIR = before;
  if (folder) rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
  folder = undefined;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, ...args] = process.argv.slice(2);
  if (!command) {
    console.error("usage: node test-tmp.mjs <command> [args...]");
    process.exit(2);
  }
  setup();
  let run;
  try {
    run = spawnSync(command, args, { stdio: "inherit" });
  } finally {
    teardown();
  }
  if (run.error) console.error(run.error.message);
  process.exit(run.status ?? (run.signal ? 128 : 1));
}
