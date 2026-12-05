import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const script = fileURLToPath(new URL("../verify-deploy.sh", import.meta.url));

// Runs verify-deploy.sh with a stub `curl` on PATH that records the URL it was
// asked for and answers 200. The run fails at the first content check; these
// tests are only about which host is asked. (The script's checks are exercised
// end to end against a local server by each site's browser tests.)
function urlsAsked(env: Record<string, string>) {
  const cwd = mkdtempSync(join(tmpdir(), "verify-"));
  mkdirSync(join(cwd, "dist"));
  writeFileSync(join(cwd, "dist", "index.html"), "<!doctype html>");
  const bin = mkdtempSync(join(tmpdir(), "curl-stub-"));
  const log = join(bin, "urls.log");
  writeFileSync(join(bin, "curl"), `#!/bin/sh\nfor a in "$@"; do last=$a; done\necho "$last" >> "${log}"\nprintf 200\n`);
  chmodSync(join(bin, "curl"), 0o755);
  spawnSync("/bin/bash", [script], { cwd, encoding: "utf8", env: { ...process.env, PATH: `${bin}:${process.env["PATH"]}`, ...env } });
  return readFileSync(log, "utf8").trim().split("\n");
}

test("checks bottomuplabs.ai by default", () => {
  expect(urlsAsked({})[0]).toBe("https://bottomuplabs.ai/");
});

test("SITE_URL names another production site", () => {
  expect(urlsAsked({ SITE_URL: "https://blog.bottomuplabs.ai" })[0]).toBe("https://blog.bottomuplabs.ai/");
});

test("ORIGIN still overrides where to ask, for the local server", () => {
  expect(urlsAsked({ SITE_URL: "https://blog.bottomuplabs.ai", ORIGIN: "http://localhost:9" })[0]).toBe("http://localhost:9/");
});
