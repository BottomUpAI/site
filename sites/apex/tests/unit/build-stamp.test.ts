import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "vitest";
import { buildStamp, buildStampIntegration } from "../../src/lib/build-stamp.mjs";

const SHA = "0123456789abcdef0123456789abcdef01234567";

test("build.json has a commit and an ISO time", () => {
  const s = buildStamp({ GITHUB_SHA: SHA }, new Date("2026-12-21T10:00:00.123Z"));
  expect(s).toEqual({ commit: SHA, built: "2026-12-21T10:00:00.123Z" });
  expect(s.built).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z$/);
});

test("the commit falls back to git, then to unknown", () => {
  expect(buildStamp({}, new Date(), () => SHA).commit).toBe(SHA);
  expect(buildStamp({}, new Date(), () => "unknown").commit).toBe("unknown");
  expect(buildStamp({ GITHUB_SHA: "not a hash" }, new Date(), () => "unknown").commit).toBe("unknown");
});

test("the real git fallback gives 40 hex or unknown", () => {
  expect(buildStamp({}).commit).toMatch(/^([0-9a-f]{40}|unknown)$/);
});

test("the integration writes only commit and built to dist/build.json", () => {
  const dir = mkdtempSync(join(tmpdir(), "stamp-"));
  (buildStampIntegration().hooks["astro:build:done"] as (o: unknown) => void)({ dir: pathToFileURL(`${dir}/`) });
  const written = JSON.parse(readFileSync(join(dir, "build.json"), "utf8"));
  expect(Object.keys(written).sort()).toEqual(["built", "commit"]);
});
