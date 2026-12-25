import { join } from "node:path";
import { expect, test } from "vitest";
import { headersFor, PRODUCTION_CSP, resolve } from "../serve.mjs";

// The server serves ./dist of the directory it is run in, so each site in the
// workspace can use the one copy.
const dist = join(process.cwd(), "dist");

test("paths resolve under the current directory's dist/", () => {
  expect(resolve("/")).toBe(join(dist, "index.html"));
  expect(resolve("/about")).toBe(join(dist, "about", "index.html"));
  expect(resolve("/about/")).toBe(join(dist, "about", "index.html"));
  expect(resolve("/favicon.svg")).toBe(join(dist, "favicon.svg"));
});

test("paths that climb out of dist/ resolve to nothing", () => {
  expect(resolve("/../package.json")).toBeNull();
  expect(resolve("/%2e%2e/%2e%2e/etc/passwd")).toBeNull();
});

test("only WebKit is served the policy without upgrade-insecure-requests", () => {
  const csp = (ua: string) => headersFor(ua)["content-security-policy"];
  const safari = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
  const chrome = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
  expect(csp(chrome)).toBe(PRODUCTION_CSP);
  expect(csp("")).toBe(PRODUCTION_CSP);
  expect(`${csp(safari)}; upgrade-insecure-requests`).toBe(PRODUCTION_CSP);
});
