import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const TOOL = fileURLToPath(new URL("../lighthouse-why.mjs", import.meta.url));
const run = (score: number, weight: number): string => {
  const dir = mkdtempSync(join(tmpdir(), "lh-"));
  writeFileSync(join(dir, "lhr-1.json"), JSON.stringify({
    finalDisplayedUrl: "http://localhost/a/", categories: { "best-practices": { auditRefs: [{ id: "errors-in-console", weight }] } },
    audits: { "errors-in-console": { id: "errors-in-console", score, details: { items: [{ description: "a missing picture" }] } } },
  }));
  return execFileSync("node", [TOOL, dir, join(dir, "absent")], { encoding: "utf8" });
};

describe("lighthouse-why", () => {
  it("names the page, the audit and what it found", () => expect(run(0, 1)).toMatch(/localhost\/a\/: errors-in-console \(0\).*a missing picture/));
  it("says so when nothing failed", () => expect(run(1, 1)).toContain("no failed audit"));
  it("leaves out an audit that counts for nothing", () => expect(run(0, 0)).toContain("no failed audit"));
});
