import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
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

// A fuller stub: answers every request the way a faithful copy of the site in
// dist/ would, so the script runs to its end and every URL it asks is recorded.
function fullRun(env: Record<string, string>) {
  const cwd = mkdtempSync(join(tmpdir(), "verify-"));
  mkdirSync(join(cwd, "dist"));
  writeFileSync(join(cwd, "dist", "index.html"), '<!doctype html><link rel="stylesheet" href="/_astro/a.css">');
  writeFileSync(join(cwd, "dist", "404.html"), "<!doctype html>404");
  const bin = mkdtempSync(join(tmpdir(), "curl-stub-"));
  const log = join(bin, "urls.log");
  const headers = join(bin, "headers");
  const listed = spawnSync("node", [fileURLToPath(new URL("../security-headers.mjs", import.meta.url))], { encoding: "utf8" }).stdout;
  writeFileSync(headers, `HTTP/2 200\n${listed.trim().split("\n").map((line) => line.replace("\t", ": ")).join("\n")}\n`);
  writeFileSync(
    join(bin, "curl"),
    `#!/bin/sh
for a in "$@"; do last=$a; done
echo "$last" >> "${log}"
case "$*" in
  *redirect_url*) printf '%s' "$(printf '%s' "$last" | sed 's#://www\\.#://#')";;
  *http_code*) case "$last" in */definitely-missing/) printf 404;; *) printf 200;; esac;;
  *"-D -"*) cat "${headers}";;
  *) case "$last" in
       *.css) printf 'x{src:url(/_astro/f.woff2)}';;
       */definitely-missing/) cat dist/404.html;;
       *) cat dist/index.html;;
     esac;;
esac
`,
  );
  chmodSync(join(bin, "curl"), 0o755);
  const r = spawnSync("/bin/bash", [script], { cwd, encoding: "utf8", env: { ...process.env, PATH: `${bin}:${process.env["PATH"]}`, ...env } });
  return { status: r.status, out: r.stdout + r.stderr, urls: existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [] };
}

test("by default: the apex's pages, its /about stylesheets, and the www redirect", () => {
  const r = fullRun({});
  expect(r.status, r.out).toBe(0);
  expect(r.urls.slice(0, 3)).toEqual(["https://bottomuplabs.ai/", "https://bottomuplabs.ai/about/", "https://bottomuplabs.ai/about"]);
  expect(r.out).toContain("ok about-stylesheets");
  expect(r.out).toContain("ok about-fonts");
  expect(r.urls.at(-1)).toBe("https://www.bottomuplabs.ai/about/?x=1");
  expect(r.out).toContain("ok www-redirect");
});

test("VERIFY_PAGES, VERIFY_STYLED_PAGE and VERIFY_WWW describe a site with other pages and no www", () => {
  const r = fullRun({ SITE_URL: "https://notebooks.bottomuplabs.ai", VERIFY_PAGES: "/ /all/", VERIFY_STYLED_PAGE: "/all/", VERIFY_WWW: "false" });
  expect(r.status, r.out).toBe(0);
  expect(r.urls.slice(0, 2)).toEqual(["https://notebooks.bottomuplabs.ai/", "https://notebooks.bottomuplabs.ai/all/"]);
  expect(r.urls).not.toContain("https://notebooks.bottomuplabs.ai/about");
  expect(r.out).toContain("ok status /all/");
  expect(r.out).toContain("ok all-stylesheets");
  expect(r.urls.some((url) => url.includes("www."))).toBe(false);
  expect(r.out).not.toContain("www-redirect");
});

test("a trailing slash on SITE_URL doesn't double up", () => {
  const r = fullRun({ SITE_URL: "https://notebooks.bottomuplabs.ai/", VERIFY_PAGES: "/", VERIFY_STYLED_PAGE: "/", VERIFY_WWW: "false" });
  expect(r.status, r.out).toBe(0);
  expect(r.urls.every((url) => !/[^:]\/\//.test(url)), r.urls.join(" ")).toBe(true);
});

test("VERIFY_WWW must be true or false", () => {
  const r = fullRun({ VERIFY_WWW: "no" });
  expect(r.status).not.toBe(0);
  expect(r.out).toContain("VERIFY_WWW must be true or false");
});
