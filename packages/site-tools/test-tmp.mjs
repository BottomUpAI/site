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
import { spawn } from "node:child_process";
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
  const child = spawn(command, args, { stdio: "inherit" });
  // Ctrl-C reaches the child too (same process group); this process waits for it
  // so the folder is removed after it stops. A plain kill is passed on.
  process.on("SIGINT", () => {});
  process.on("SIGTERM", () => child.kill("SIGTERM"));
  child.on("error", (error) => {
    console.error(error.message);
    teardown();
    process.exit(1);
  });
  child.on("close", (status, signal) => {
    teardown();
    process.exit(status ?? (signal ? 128 : 1));
  });
}
