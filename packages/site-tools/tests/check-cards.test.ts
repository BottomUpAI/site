import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const script = fileURLToPath(new URL("../check-cards.mjs", import.meta.url));
const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));

function gate(dir: string) {
  const r = spawnSync(process.execPath, [script, dir], { encoding: "utf8" });
  return { status: r.status, out: r.stdout + r.stderr };
}

test("passes a page with a card and the cards script", () => {
  expect(gate(fixture("dist-cards-ok")).status).toBe(0);
});

test("passes a page with no card and no script", () => {
  expect(gate(fixture("dist-cards-none")).status).toBe(0);
});

test("fails a page with an inline quote or a day's square and no cards script, naming it", () => {
  const r = gate(fixture("dist-cards-missing"));
  expect(r.status).toBe(1);
  expect(r.out).toContain("index.html has a card");
  expect(r.out).toContain("grid/index.html has a card");
});

test("fails a page whose marks are named by aria-describedby and followed by a card (the timeline, home's rows), with no cards script", () => {
  const r = gate(fixture("dist-cards-generic"));
  expect(r.status).toBe(1);
  expect(r.out).toContain("index.html has a card");
});

test("does not mistake the unlinked day glyph for a card", () => {
  expect(gate(fixture("dist-cards-glyph")).status).toBe(0);
});

test("exits 2 for a missing directory", () => {
  expect(gate(fixture("nope")).status).toBe(2);
});
