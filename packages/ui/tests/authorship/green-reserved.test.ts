// Signal green is only ever Nathan. Every green his voice tokens use may appear
// in tokens.css and nowhere else in the sites' styles and components, so no
// agent's or anyone else's text can be colored as his.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const ROOT = fileURLToPath(new URL("../../../..", import.meta.url));
const TOKENS = join(ROOT, "packages/ui/src/styles/tokens.css");

/** Every .css and .astro file under `dir`, skipping dependencies and build output. */
const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return ["node_modules", "dist", ".astro"].includes(entry.name) ? [] : sources(path);
    return /\.(css|astro)$/.test(entry.name) ? [path] : [];
  });

const tokens = readFileSync(TOKENS, "utf8");
const greens = [...new Set([...tokens.matchAll(/--color-voice-me[\w-]*:\s*(#[0-9a-f]{6})/gi)].map((m) => m[1]!.toLowerCase()))];

test("the me tokens hold the plan's signal greens", () => {
  expect(greens).toEqual(expect.arrayContaining(["#12895a", "#3ddc97"]));
});

test("green is used only by voice tokens", () => {
  const sites = join(ROOT, "sites");
  const files = [
    ...sources(join(ROOT, "packages")),
    ...readdirSync(sites).flatMap((site) => {
      try {
        return sources(join(sites, site, "src"));
      } catch {
        return [];
      }
    }),
  ];
  expect(files.length).toBeGreaterThan(10);
  const pattern = new RegExp(greens.join("|"), "i");
  const offenders = files.filter((file) => file !== TOKENS && pattern.test(readFileSync(file, "utf8"))).map((file) => relative(ROOT, file));
  expect(offenders).toEqual([]);
  // In tokens.css itself, only the me tokens' own lines.
  const lines = tokens.split("\n").filter((line) => pattern.test(line));
  expect(lines.every((line) => /^\s*--color-voice-me[\w-]*:/.test(line))).toBe(true);
});
