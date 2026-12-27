#!/usr/bin/env node
// Which of the apex's spec files one CI shard runs, balanced by how long they take.
//
//   node shard.mjs 2 4              the spec files of shard 2 of 4, one per line (run in sites/apex)
//   node shard.mjs --update FILE    rewrite tests/e2e/timings.json from a Playwright JSON report of a whole run
//
// Playwright's own --shard counts tests (or files), and a test here takes anywhere from 0.1 s to 30 s. This
// spreads the files by seconds instead, longest first onto the lightest shard, from the last measured run
// (tests/e2e/timings.json). A file not in it yet is weighed by its test count at the mean seconds a test takes,
// so a new spec file lands somewhere sensible until the next `--update`. The tools test (tests/workflows.test.mjs)
// fails when the shards drift apart, and when the shards together are not the whole list.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const TIMINGS = "tests/e2e/timings.json";

/** Tests per spec file, from `playwright test --list`. Every project's copy of a test counts. */
export function listFiles(run = () => execFileSync("npx", ["playwright", "test", "--list", "--reporter=json"], { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "inherit"] })) {
  const counts = new Map();
  const count = (suite, file) => {
    for (const spec of suite.specs ?? []) counts.set(file, (counts.get(file) ?? 0) + spec.tests.length);
    for (const child of suite.suites ?? []) count(child, file);
  };
  for (const top of JSON.parse(run()).suites) count(top, top.file);
  return counts;
}

/** Seconds of test time per spec file, from a Playwright JSON report. A test that ran out of time says nothing of how long
 *  it takes (the limit is all it shows), so it counts as the mean of its file's tests that finished. */
export function timingsFrom(report) {
  const seconds = {}, late = {}, done = {};
  const walk = (suite, file) => {
    for (const spec of suite.specs ?? []) for (const t of spec.tests) for (const r of t.results) {
      if (r.status === "timedOut") late[file] = (late[file] ?? 0) + 1;
      else { seconds[file] = (seconds[file] ?? 0) + r.duration / 1000; done[file] = (done[file] ?? 0) + 1; }
    }
    for (const child of suite.suites ?? []) walk(child, file);
  };
  for (const top of report.suites) walk(top, top.file);
  for (const [file, n] of Object.entries(late)) seconds[file] = (seconds[file] ?? 0) + n * (seconds[file] ?? 0) / (done[file] || 1);
  return Object.fromEntries(Object.entries(seconds).sort().map(([f, s]) => [f, Math.round(s * 10) / 10]));
}

/** What each file is expected to take: measured, else its test count at the mean seconds a test takes. */
export function weigh(counts, timings) {
  let seconds = 0, tests = 0;
  for (const [file, s] of Object.entries(timings)) if (counts.has(file)) { seconds += s; tests += counts.get(file); }
  const mean = tests ? seconds / tests : 1;
  return new Map([...counts].map(([file, n]) => [file, timings[file] ?? n * mean]));
}

/** Files to each of n shards, longest first onto the lightest. Deterministic. */
export function split(weights, n) {
  const shards = Array.from({ length: n }, () => ({ files: [], seconds: 0 }));
  const order = [...weights].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  for (const [file, s] of order) {
    const lightest = shards.reduce((a, b) => (b.seconds < a.seconds ? b : a));
    lightest.files.push(file);
    lightest.seconds += s;
  }
  return shards;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [a, b] = process.argv.slice(2);
  if (a === "--update") {
    writeFileSync(TIMINGS, `${JSON.stringify(timingsFrom(JSON.parse(readFileSync(b, "utf8"))), null, 1)}\n`);
  } else {
    const [i, n] = [Number(a), Number(b)];
    if (!Number.isInteger(i) || !Number.isInteger(n) || i < 1 || i > n) throw new Error("usage: shard.mjs <shard> <of>  |  shard.mjs --update <report.json>");
    const files = split(weigh(listFiles(), JSON.parse(readFileSync(TIMINGS, "utf8"))), n)[i - 1].files.sort();
    if (!files.length) throw new Error(`shard ${i} of ${n} has no spec file`);
    for (const file of files) console.log(`tests/e2e/${file}`);
  }
}
