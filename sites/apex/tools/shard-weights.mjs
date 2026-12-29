// node tools/shard-weights.mjs REPORT.json [...]: writes tests/shards/weights.json from vitest JSON reports (`vitest run --reporter=json --outputFile=REPORT.json`),
// made by runs that take their files one after the other (this config does: fileParallelism is off). A file's weight is the wall time from the end of the
// file before it to its own end, in seconds, so what a file does before its first test (a `beforeAll` that builds the site) counts too: the report's own
// start and end times for a file leave that out (opera-house.test.ts: 0.8 s by them, 36 s by the clock). The largest of the reports is kept.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { relative } from "node:path";
const site = fileURLToPath(new URL("..", import.meta.url));      // keys are paths from the site's folder, wherever this is run from
const w = {};
for (const f of process.argv.slice(2)) {
  const rep = JSON.parse(readFileSync(f, "utf8"));
  let last = rep.startTime;
  for (const r of [...rep.testResults].sort((a, b) => a.endTime - b.endTime)) {
    const k = relative(site, r.name), s = Math.max(0.1, Math.round(((r.endTime - last) / 1000) * 10) / 10);
    last = r.endTime; w[k] = Math.max(w[k] ?? 0, s);
  }
}
const sorted = Object.fromEntries(Object.entries(w).sort(([a], [b]) => (a < b ? -1 : 1)));
writeFileSync(new URL("../tests/shards/weights.json", import.meta.url), JSON.stringify(sorted, null, 1) + "\n");
console.log(Object.keys(sorted).length, "files,", Object.values(sorted).reduce((a, b) => a + b, 0).toFixed(0), "s");
