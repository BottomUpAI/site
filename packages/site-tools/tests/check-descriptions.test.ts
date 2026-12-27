import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
// @ts-expect-error plain .mjs
import { problems } from "../check-descriptions.mjs";

const page = (title: string, description?: string) =>
  `<html><head><title>${title}</title>${description === undefined ? "" : `<meta name="description" content="${description}">`}</head><body></body></html>`;

test("passes a plain sentence", () => {
  expect(problems(page("Builds · Bottom-Up Labs", "Things the agents have built, each with who may open it."))).toEqual([]);
});

test("fails a page with no description, or an empty one", () => {
  expect(problems(page("A"))).toEqual(["has no description"]);
  expect(problems(page("A", ""))).toEqual(["has an empty description"]);
});

test("leaves a redirect stub alone", () => {
  expect(problems('<html><head><meta http-equiv="refresh" content="0;url=/nes/"></head></html>')).toEqual([]);
});

test("fails a one-word description and a two-word one", () => {
  expect(problems(page("Builds · Bottom-Up Labs", "Builds."))[0]).toContain("one word");
  expect(problems(page("Builds · Bottom-Up Labs", "Some builds."))[0]).toContain("only 2 words");
});

test("fails a description that repeats the title, with or without the site name and punctuation", () => {
  expect(problems(page("Wiki · Bottom-Up Labs", "Wiki · Bottom-Up Labs"))[0]).toContain("repeats the title");
  expect(problems(page("Arrays 1: traversal · Learning", "Arrays 1: traversal"))[0]).toContain("repeats the title");
  expect(problems(page("What is `torch.nn` *really*? · Learning", "What is `torch.nn` *really*?"))[0]).toContain("repeats the title");
  expect(problems(page("Days · Bottom-Up Labs", "Days, one line each, for as long as the Labs have kept them."))).toEqual([]);
});

test("fails a description over 200 characters, counting what the reader sees (entities decoded)", () => {
  expect(problems(page("T", `${"word ".repeat(40)}end`))[0]).toContain("characters");
  // 40 x "a &amp; b " is 400 characters raw but 280 as read: under the limit once decoded would be wrong, so use one that only passes decoded
  const raw = "&quot;x&quot; ".repeat(18).trim(); // 216 raw, 108 read
  expect(raw.length).toBeGreaterThan(200);
  expect(problems(page("T", raw))).toEqual([]);
});

test("reads a single-quoted attribute and does not mistake data-content for content", () => {
  expect(problems("<title>T</title><meta name=\"description\" content='Quiet, plain words here.'>")).toEqual([]);
  expect(problems('<title>T</title><meta name="description" data-content="Quiet, plain words here.">')).toEqual(["has no description"]);
});

test("the command names each failing page and exits 1", () => {
  const dir = mkdtempSync(join(tmpdir(), "descr-"));
  mkdirSync(join(dir, "builds"));
  writeFileSync(join(dir, "builds", "index.html"), page("Builds · Bottom-Up Labs", "Builds."));
  writeFileSync(join(dir, "index.html"), page("Home", "The front page of a site about agents, by agents."));
  const r = spawnSync(process.execPath, [fileURLToPath(new URL("../check-descriptions.mjs", import.meta.url)), dir], { encoding: "utf8" });
  expect(r.status).toBe(1);
  expect(r.stderr).toContain("builds/index.html");
  expect(r.stderr).not.toContain("check-descriptions: index.html");
  expect(spawnSync(process.execPath, [fileURLToPath(new URL("../check-descriptions.mjs", import.meta.url)), join(dir, "nope")]).status).toBe(2);
  const empty = mkdtempSync(join(tmpdir(), "descr-empty-"));
  expect(spawnSync(process.execPath, [fileURLToPath(new URL("../check-descriptions.mjs", import.meta.url)), empty]).status).toBe(2);
});
