import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const script = fileURLToPath(new URL("../deploy.sh", import.meta.url));

// Runs deploy.sh with a stub `aws` on PATH that records its arguments,
// under /bin/bash (3.2 on macOS, 5.x on CI runners), in a scratch directory
// holding a minimal dist/.
const PAGE = (host: string) => `<!doctype html><title>x</title><link rel="canonical" href="https://${host}/">`;

function deploy(...args: string[]) {
  return deployWith({}, ...args);
}

function deployWith(options: { index?: string; notFound?: boolean; env?: Record<string, string> }, ...args: string[]) {
  const cwd = mkdtempSync(join(tmpdir(), "deploy-"));
  mkdirSync(join(cwd, "dist"));
  writeFileSync(join(cwd, "dist", "index.html"), options.index ?? PAGE("x.example"));
  if (options.notFound !== false) writeFileSync(join(cwd, "dist", "404.html"), "<!doctype html>");
  const bin = mkdtempSync(join(tmpdir(), "aws-stub-"));
  const log = join(bin, "calls.log");
  writeFileSync(
    join(bin, "aws"),
    `#!/bin/sh\necho "$*" >> "${log}"\ncase "$*" in *create-invalidation*) echo I123;; esac\n`,
  );
  chmodSync(join(bin, "aws"), 0o755);
  const r = spawnSync("/bin/bash", [script, ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, PATH: `${bin}:${process.env["PATH"]}`, SITE_BUCKET: "b", SITE_DISTRIBUTION_ID: "D", SITE_URL: "https://x.example", ...options.env },
  });
  let calls: string[] = [];
  try {
    calls = readFileSync(log, "utf8").trim().split("\n");
  } catch {}
  return { status: r.status, out: r.stdout + r.stderr, calls };
}

test("--dryrun syncs with --dryrun and never invalidates", () => {
  const r = deploy("--dryrun");
  expect(r.out).not.toContain("unbound variable");
  expect(r.status).toBe(0);
  expect(r.calls).toHaveLength(3);
  expect(r.calls.every((c) => c.startsWith("s3 sync dist s3://b --dryrun"))).toBe(true);
});

test("a real deploy syncs assets, then the rest with --delete, then text exports as UTF-8, then invalidates and waits", () => {
  const r = deploy();
  expect(r.out).not.toContain("unbound variable");
  expect(r.status).toBe(0);
  expect(r.calls[0]).toContain('--include _astro/*');
  expect(r.calls[0]).toContain("immutable");
  expect(r.calls[1]).toContain("--delete");
  expect(r.calls[1]).toContain("max-age=0");
  expect(r.calls[1]).toContain("--exclude *.txt --exclude *.md");
  expect(r.calls[2]).toContain("--include *.txt --include *.md");
  expect(r.calls[2]).toContain("--content-type text/plain; charset=utf-8");
  expect(r.calls[3]).toContain("create-invalidation --distribution-id D --paths /*");
  expect(r.calls[4]).toContain("wait invalidation-completed --distribution-id D --id I123");
});

test("a build of another site is refused before anything is uploaded", () => {
  const r = deployWith({ index: PAGE("blog.bottomuplabs.ai"), env: { SITE_URL: "https://notebooks.bottomuplabs.ai" } });
  expect(r.status).toBe(1);
  expect(r.out).toContain("deploy: dist/ is a build of blog.bottomuplabs.ai, not notebooks.bottomuplabs.ai");
  expect(r.calls).toEqual([]);
});

test("the same site is recognised whatever SITE_URL's trailing slash, and whichever way the page orders its attributes", () => {
  const index = '<!doctype html><link href="https://x.example/" rel="canonical">';
  expect(deployWith({ index, env: { SITE_URL: "https://x.example/" } }, "--dryrun").status).toBe(0);
});

test("a build with no canonical address, or no SITE_URL to compare it with, is refused", () => {
  const none = deployWith({ index: "<!doctype html>" });
  expect(none.status).toBe(1);
  expect(none.out).toContain("deploy: dist/index.html has no canonical address");
  const unset = deployWith({ env: { SITE_URL: "" } });
  expect(unset.status).not.toBe(0);
  expect(unset.out).toContain("SITE_URL is required");
  expect([...none.calls, ...unset.calls]).toEqual([]);
});

test("an incomplete build is still refused", () => {
  const r = deployWith({ notFound: false });
  expect(r.status).toBe(1);
  expect(r.out).toContain("deploy: dist/ is not a complete build");
  expect(r.calls).toEqual([]);
});

test("every deleting sync excludes live/ (the house's snapshots)", () => {
  const syncs = readFileSync(script, "utf8").replace(/\\\n\s*/g, " ").split("\n").filter((l) => l.startsWith("aws s3 sync"));
  const deleting = syncs.filter((l) => l.includes("--delete"));
  expect(deleting.length).toBeGreaterThan(0);
  for (const l of deleting) expect(l, l).toContain('--exclude "live/*"');
  // No other filter names live/: one exclude, the same everywhere.
  const filters = syncs.flatMap((l) => [...l.matchAll(/--(?:in|ex)clude "([^"]*)"/g)].map((m) => m[0]));
  expect(filters.filter((f) => f.includes("live")).every((f) => f === '--exclude "live/*"')).toBe(true);
});

test("dry run with a stub aws lists no delete under live/", () => {
  const r = deploy("--dryrun");
  expect(r.status).toBe(0);
  const deleting = r.calls.filter((c) => c.includes("--delete"));
  expect(deleting.length).toBeGreaterThan(0);
  for (const c of deleting) expect(c, c).toContain("--exclude live/*");
});
