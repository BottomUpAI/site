// Lighthouse CI names the score that fell, not the reason. Run after a failed audit: names every audit below 1 in the four categories
// we hold to a limit, page by page, with what it found.  node lighthouse-why.mjs DIR...   (DIR holds lhci's lhr-*.json)
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** The failed audits of one report, one line each. */
export function why(report) {
  const ids = new Set(Object.values(report.categories).flatMap((c) => c.auditRefs.filter((r) => r.weight > 0).map((r) => r.id)));
  return [...ids]
    .map((id) => report.audits[id])
    .filter((a) => a && a.score !== null && a.score < 1)
    .map((a) => `${report.finalDisplayedUrl}: ${a.id} (${a.score}): ${JSON.stringify(a.details?.items ?? []).slice(0, 600)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const lines = new Set();
  for (const dir of process.argv.slice(2).filter((d) => existsSync(d)))
    for (const f of readdirSync(dir).filter((n) => /^lhr-.*\.json$/.test(n))) for (const l of why(JSON.parse(readFileSync(join(dir, f), "utf8")))) lines.add(l);
  console.log([...lines].join("\n") || "no failed audit in the reports");
}
