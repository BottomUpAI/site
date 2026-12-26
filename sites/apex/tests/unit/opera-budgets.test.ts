// Both budget files hold an override for the play page and one for the house, each its own object: two overrides once ran together into
// one object (a missing `},{`), and JSON.parse keeps only the last of two equal keys, so one rule silently vanished. Read as raw text too.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const PLAY = "^opera/[a-z0-9-]+/index\\.html$";
const HOUSE = "^opera/index\\.html$";

/** The keys of every object in a JSON text, object by object, as written (so a duplicate is seen before JSON.parse drops it). */
function objectKeys(text: string): string[][] {
  const out: string[][] = [], stack: string[][] = [];
  const re = /"(?:[^"\\]|\\.)*"\s*:|[{}]|"(?:[^"\\]|\\.)*"/g;
  for (let m; (m = re.exec(text)); ) {
    const s = m[0];
    if (s === "{") stack.push([]);
    else if (s === "}") out.push(stack.pop()!);
    else if (s.endsWith(":")) stack.at(-1)?.push(JSON.parse(s.slice(0, -1).trim()));
  }
  return out;
}

for (const file of ["budgets.json", "budgets.chart.json"]) {
  test(`${file}: an override for the play page and one for the house, and no object with a key twice`, () => {
    const text = readFileSync(fileURLToPath(new URL(`../../${file}`, import.meta.url)), "utf8");
    for (const keys of objectKeys(text)) expect(keys.filter((k, i) => keys.indexOf(k) !== i), `${file}: ${keys.join(", ")}`).toEqual([]);
    const { overrides } = JSON.parse(text) as { overrides: { match: string; budgets: Record<string, number> }[] };
    for (const m of [PLAY, HOUSE]) expect(overrides.filter((o) => o.match === m), `${file}: ${m}`).toHaveLength(1);
    expect(new RegExp(PLAY).test("opera/a-piece/index.html")).toBe(true);
    expect(new RegExp(HOUSE).test("opera/index.html")).toBe(true);
  });
}
