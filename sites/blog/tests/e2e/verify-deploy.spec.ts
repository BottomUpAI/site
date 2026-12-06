import { spawnSync } from "node:child_process";
import { expect, test } from "@playwright/test";

// verify-deploy.sh normally checks the live site after a deploy. Pointed at the
// local server (which mirrors CloudFront) with the settings the deploy
// workflow gives it, every check must pass, and each check must actually run.
test("verify-deploy passes against a faithful copy of production", ({ baseURL }) => {
  const r = spawnSync("bash", ["../../packages/site-tools/verify-deploy.sh"], {
    encoding: "utf8",
    env: {
      ...process.env,
      ORIGIN: baseURL ?? "",
      SITE_URL: "https://blog.bottomuplabs.ai",
      VERIFY_PAGES: "/",
      VERIFY_STYLED_PAGE: "/",
      VERIFY_WWW: "false",
    },
  });
  const out = r.stdout + r.stderr;
  expect(out, out).not.toContain("FAIL");
  expect(r.status, out).toBe(0);
  for (const check of [
    "ok status /",
    "ok home-matches-build",
    "ok home-stylesheets",
    "ok home-fonts",
    "ok not-found",
    "ok header content-security-policy",
    "ok header strict-transport-security",
    "ok header x-content-type-options",
    "ok header x-frame-options",
    "ok header referrer-policy",
    "ok header permissions-policy",
  ]) {
    expect(out).toContain(check);
  }
  expect(out).not.toContain("www-redirect");
});
