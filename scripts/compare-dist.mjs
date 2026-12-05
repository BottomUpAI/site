#!/usr/bin/env node
// Says whether two builds of a site are the same site, ignoring only the
// content hashes Astro puts in asset file names. Used when code moves between
// packages and the built pages must not change.
//
//   node scripts/compare-dist.mjs <reference dir> <candidate dir>
//
// - Outside _astro/: the same files, each byte-identical once every
//   /_astro/<name>.<hash>.<ext> reference in a text file is read as
//   /_astro/<name>.<ext>.
//   Scoped-style ids (data-astro-cid-…), which hash a component's file path,
//   are compared by where they appear, not by name.
// - Inside _astro/: the same number of files of each type; stylesheets with the
//   same rules (same name once the hash is dropped, same text ignoring
//   whitespace); fonts and images of the same sizes.
// Prints "equivalent" and exits 0, or lists each difference and exits 1.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative } from "node:path";

const [reference, candidate] = process.argv.slice(2);
if (!reference || !candidate) {
  console.error("usage: compare-dist.mjs <reference dir> <candidate dir>");
  process.exit(2);
}

const TEXT = new Set([".html", ".css", ".md", ".txt", ".xml", ".json", ".svg"]);
const HASHED = /(_astro\/[^"'\s()?#]*?)\.[A-Za-z0-9_-]{8}(\.[a-z0-9]+)/g;
// Astro names a component's scoped styles after a hash of its file path
// (data-astro-cid-<8 chars>), so moving a component renames them. Within one
// file, number them by first appearance: the same structure gives the same
// numbers, while an id landing on a different element does not.
const SCOPE = /data-astro-cid-[a-z0-9]{8}/g;
function renumberScopes(text) {
  const numbers = new Map();
  return text.replace(SCOPE, (id) => {
    if (!numbers.has(id)) numbers.set(id, numbers.size + 1);
    return `data-astro-cid-#${numbers.get(id)}`;
  });
}
const unhash = (text) => renumberScopes(text.replace(HASHED, "$1$2"));
const unhashName = (name) => name.replace(/\.[A-Za-z0-9_-]{8}(\.[a-z0-9]+)$/, "$1");

function files(root) {
  const found = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else found.push(relative(root, path));
    }
  };
  walk(root);
  return found.sort();
}

const isAsset = (path) => path.startsWith("_astro/");
const differences = [];

// Pages and everything else outside _astro/.
const pages = (root) => files(root).filter((path) => !isAsset(path));
const [refPages, candPages] = [pages(reference), pages(candidate)];
for (const path of refPages) if (!candPages.includes(path)) differences.push(`missing: ${path}`);
for (const path of candPages) if (!refPages.includes(path)) differences.push(`added: ${path}`);
for (const path of refPages.filter((p) => candPages.includes(p))) {
  const [a, b] = [readFileSync(join(reference, path)), readFileSync(join(candidate, path))];
  const same = TEXT.has(extname(path)) ? unhash(a.toString()) === unhash(b.toString()) : a.equals(b);
  if (!same) differences.push(`differs: ${path}`);
}

// Hashed assets.
const assets = (root) => files(root).filter(isAsset);
const [refAssets, candAssets] = [assets(reference), assets(candidate)];
const tally = (list, key) => {
  const counts = new Map();
  for (const item of list) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
  return JSON.stringify([...counts].sort());
};
if (tally(refAssets, extname) !== tally(candAssets, extname)) {
  differences.push(`_astro/ file counts differ: ${tally(refAssets, extname)} vs ${tally(candAssets, extname)}`);
}
const squash = (text) => unhash(text).replace(/\s+/g, "");
const describe = (root) => (path) =>
  extname(path) === ".css"
    ? `${unhashName(path)} ${squash(readFileSync(join(root, path), "utf8"))}`
    : `${extname(path)} ${statSync(join(root, path)).size} bytes`;
const [refSet, candSet] = [refAssets.map(describe(reference)).sort(), candAssets.map(describe(candidate)).sort()];
const label = (entry) => (entry.length > 80 ? `${entry.slice(0, 80)}…` : entry);
for (const entry of refSet) if (!candSet.includes(entry)) differences.push(`asset only in reference: ${label(entry)}`);
for (const entry of candSet) if (!refSet.includes(entry)) differences.push(`asset only in candidate: ${label(entry)}`);

if (differences.length > 0) {
  for (const difference of differences) console.log(difference);
  process.exit(1);
}
console.log("equivalent");
