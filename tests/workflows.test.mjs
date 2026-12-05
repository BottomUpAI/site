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
