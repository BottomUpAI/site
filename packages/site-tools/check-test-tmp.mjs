// Fails when a test run leaves anything in the system temp folder.
//
// Runs two small suites with TMPDIR pointed at a fresh, empty folder, as the
// test scripts are run (`vitest run` in this package, and `node --test` through
// test-tmp.mjs as `npm run test:tools` does), and lists what is left there.
// Node's own `node-compile-cache` folder is not counted.
// `npm run test:tmp-clean` from the repo root.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const root = join(here, "..", "..");
const wrapper = join(here, "test-tmp.mjs");
const fail = [];

// The root script must use the wrapper, or the `node --test` files leak again.
const toolsScript = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts["test:tools"];
if (!toolsScript.includes("packages/site-tools/test-tmp.mjs")) fail.push(`package.json test:tools does not run through test-tmp.mjs: ${toolsScript}`);

const runs = [
  // These two make folders with mkdtempSync and never remove them.
  { name: "vitest", cwd: here, cmd: ["npx", "vitest", "run", "tests/count-posts.test.ts", "tests/check-budgets.test.ts"] },
  { name: "node --test", cwd: root, cmd: ["node", wrapper, "node", "--test", "tests/preview-origins.test.mjs", "tests/compare-dist.test.mjs"] },
];

const base = mkdtempSync(join(tmpdir(), "check-test-tmp-"));
try {
  for (const { name, cwd, cmd } of runs) {
    const fresh = mkdtempSync(join(base, "run-"));
    const run = spawnSync(cmd[0], cmd.slice(1), { cwd, env: { ...process.env, TMPDIR: fresh }, encoding: "utf8" });
    if (run.status !== 0) {
      fail.push(`${name}: the suite itself failed (status ${run.status})\n${(run.stdout + run.stderr).slice(-2000)}`);
      continue;
    }
    // Node's own module compile cache: one shared folder that Node makes at start-up, not a test's
    const left = readdirSync(fresh).filter((name) => name !== "node-compile-cache");
    console.log(`${name}: ${left.length} left in the temp folder`);
    if (left.length) fail.push(`${name}: left ${left.length} in the temp folder: ${left.slice(0, 5).join(", ")}${left.length > 5 ? ", ..." : ""}`);
  }
} finally {
  rmSync(base, { recursive: true, force: true });
}

if (fail.length) {
  console.error(fail.join("\n"));
  process.exit(1);
}
console.log("ok: nothing left behind");
