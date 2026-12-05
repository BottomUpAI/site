import { join } from "node:path";
import { expect, test } from "vitest";
import { resolve } from "../serve.mjs";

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
