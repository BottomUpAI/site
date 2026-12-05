// The CI workflow must check every workspace, not only the apex: jobs default
// to running in sites/apex, so these steps have to opt back out to the root.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ci = readFileSync(new URL("../.github/workflows/ci.yaml", import.meta.url), "utf8");

// The lines of the step that runs `command`, up to the next step.
function step(command) {
  const lines = ci.split("\n");
  const at = lines.findIndex((line) => line.trim().endsWith(`run: ${command}`));
  assert.notEqual(at, -1, `no step runs "${command}"`);
  let start = at;
  while (!lines[start].trimStart().startsWith("- ")) start--;
  let end = at + 1;
  while (end < lines.length && !lines[end].trimStart().startsWith("- ") && lines[end].trim() !== "") end++;
  return lines.slice(start, end).join("\n");
}

for (const command of ["npm run check", "npm run test:unit", "npm run test:tools"]) {
  test(`"${command}" runs at the root, for every workspace`, () => {
    assert.match(step(command), /working-directory: \.\s*$/m);
  });
}

test("the required checks keep their names", () => {
  for (const name of ["Static checks", "Browser tests", "Lighthouse"]) assert.ok(ci.includes(`name: "${name}"`), name);
});

// Each required check covers every site: the notebooks site's code is checked
// here, on its fixture notebooks, under the same three names.
function job(id) {
  const lines = ci.split("\n");
  const start = lines.findIndex((line) => line === `  ${id}:`);
  assert.notEqual(start, -1, `no job ${id}`);
  let end = start + 1;
  while (end < lines.length && !/^  [a-z-]+:$/.test(lines[end])) end++;
  return lines.slice(start, end).join("\n");
}

for (const id of ["static", "browser", "lighthouse"]) {
  test(`the ${id} job runs for the apex and for the notebooks site`, () => {
    const text = job(id);
    assert.match(text, /working-directory: sites\/apex/);
    assert.match(text, /working-directory: sites\/notebooks/);
  });
}

test("the notebooks site is built from its fixtures in CI, never from a checkout of the notebooks repo", () => {
  assert.ok(!ci.includes("NOTEBOOKS_DIR"));
});

const deploy = readFileSync(new URL("../.github/workflows/deploy.yaml", import.meta.url), "utf8");
test("the apex deploy says which site its bucket serves, so another site's build is refused", () => {
  assert.match(deploy, /SITE_URL: https:\/\/bottomuplabs\.ai\s*$/m);
});

const baselines = readFileSync(new URL("../.github/workflows/visual-baselines.yaml", import.meta.url), "utf8");
test("baselines are rendered for one named site at a time", () => {
  assert.match(baselines, /options:\s*\n\s*- apex\s*\n\s*- notebooks/);
  assert.ok(baselines.includes("working-directory: sites/${{ inputs.site }}"));
});
