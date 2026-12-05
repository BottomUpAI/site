#!/usr/bin/env node
// Says whether two builds of a site are the same site. Used when code moves
// between packages and the built pages must not change.
//
//   node scripts/compare-dist.mjs <reference dir> <candidate dir>
//
// Two kinds of name are allowed to differ, because Astro derives them from
// things a move changes:
//   - the content hash in an asset's file name (/_astro/<name>.<hash>.<ext>);
//   - a component's scoped-style id (data-astro-cid-<8 chars>), a hash of the
//     component's file path.
// Everything else must be identical. The renames must also be consistent
// across the whole site: one name in the reference always corresponds to the
// same name in the candidate, and no two names collapse into one. So a page
// that links a different stylesheet, or whose elements carry an id its
// stylesheet doesn't use, is a difference.
//
// - Outside _astro/: the same files. Text files are identical apart from those
//   names; other files are byte-identical.
// - Inside _astro/: every asset a page or stylesheet refers to must exist and
//   match its counterpart (stylesheets like text files, anything else byte for
//   byte), and the assets nothing refers to must match one for one.
// Prints "equivalent" and exits 0, or lists each difference and exits 1.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, relative } from "node:path";

const [reference, candidate] = process.argv.slice(2);
if (!reference || !candidate) {
  console.error("usage: compare-dist.mjs <reference dir> <candidate dir>");
  process.exit(2);
}

const TEXT = new Set([".html", ".css", ".md", ".txt", ".xml", ".json", ".svg"]);
// A name that may differ: an asset's path, or a scoped-style id.
const NAME = /\/_astro\/[^"'\s()?#<>]+|data-astro-cid-[a-z0-9]{8}/g;
const isAssetName = (name) => name.startsWith("/_astro/");
const unhashed = (path) => path.replace(/\.[A-Za-z0-9_-]{8}(\.[a-z0-9]+)$/, "$1");

function files(root) {
  const found = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else found.push(relative(root, path).split("\\").join("/"));
    }
  };
  walk(root);
  return found.sort();
}

const differences = [];
const differ = (message) => differences.push(message);

// reference name -> candidate name, and back: the renames seen so far.
const forward = new Map();
const backward = new Map();
// Asset pairs still to compare, and those already queued.
const queue = [];
const queued = new Set();

/** Records that `a` in the reference corresponds to `b` in the candidate;
 *  false if that contradicts an earlier pairing. */
function pair(a, b, where) {
  if (isAssetName(a) !== isAssetName(b) || (isAssetName(a) && unhashed(a) !== unhashed(b))) {
    differ(`differs: ${where} (${a} vs ${b})`);
    return false;
  }
  const [known, knownBack] = [forward.get(a), backward.get(b)];
  if ((known !== undefined && known !== b) || (knownBack !== undefined && knownBack !== a)) {
    differ(`inconsistent names: ${where} has ${a} -> ${b}, but elsewhere ${known ?? knownBack} is paired with ${known ? a : b}`);
    return false;
  }
  forward.set(a, b);
  backward.set(b, a);
  if (isAssetName(a) && !queued.has(a)) {
    queued.add(a);
    queue.push([a.slice(1), b.slice(1)]);
  }
  return true;
}

/** Compares two text files: identical apart from names, which are paired. */
function compareText(refPath, candPath) {
  const [a, b] = [readFileSync(join(reference, refPath), "utf8"), readFileSync(join(candidate, candPath), "utf8")];
  const [namesA, namesB] = [a.match(NAME) ?? [], b.match(NAME) ?? []];
  // split() with the same pattern leaves the text between the names.
  const [restA, restB] = [a.split(NAME), b.split(NAME)];
  if (namesA.length !== namesB.length || restA.some((text, i) => text !== restB[i])) {
    differ(`differs: ${refPath}`);
    return;
  }
  namesA.every((name, i) => pair(name, namesB[i], refPath));
}

const compareBytes = (refPath, candPath) => {
  if (!readFileSync(join(reference, refPath)).equals(readFileSync(join(candidate, candPath)))) differ(`differs: ${refPath}`);
};

const compareFiles = (refPath, candPath) =>
  TEXT.has(extname(refPath)) ? compareText(refPath, candPath) : compareBytes(refPath, candPath);

const inAssets = (path) => path.startsWith("_astro/");
const [refFiles, candFiles] = [files(reference), files(candidate)];
if (refFiles.length === 0) differ(`no files in ${reference}`);

// Pages and everything else outside _astro/.
const [refPages, candPages] = [refFiles.filter((p) => !inAssets(p)), candFiles.filter((p) => !inAssets(p))];
for (const path of refPages) if (!candPages.includes(path)) differ(`missing: ${path}`);
for (const path of candPages) if (!refPages.includes(path)) differ(`added: ${path}`);
for (const path of refPages.filter((p) => candPages.includes(p))) compareFiles(path, path);

// Assets something refers to, including those a stylesheet refers to.
while (queue.length > 0) {
  const [refPath, candPath] = queue.shift();
  const [hasRef, hasCand] = [existsSync(join(reference, refPath)), existsSync(join(candidate, candPath))];
  if (!hasRef) differ(`referenced but missing from the reference: ${refPath}`);
  if (!hasCand) differ(`referenced but missing from the candidate: ${candPath}`);
  if (hasRef && hasCand) compareFiles(refPath, candPath);
}

// Assets nothing refers to: the same ones on both sides, by name and content.
const fingerprint = (root) => (path) => {
  const bytes = readFileSync(join(root, path));
  const content = TEXT.has(extname(path)) ? bytes.toString().replace(NAME, "\u0000") : bytes;
  return `${unhashed(path)} ${createHash("sha256").update(content).digest("hex").slice(0, 16)}`;
};
const loose = (all, paired, root) =>
  all
    .filter(inAssets)
    .filter((path) => !paired.has(`/${path}`))
    .map(fingerprint(root))
    .sort();
const [refLoose, candLoose] = [loose(refFiles, forward, reference), loose(candFiles, backward, candidate)];
for (const entry of refLoose) if (!candLoose.includes(entry)) differ(`unreferenced asset only in reference: ${entry}`);
for (const entry of candLoose) if (!refLoose.includes(entry)) differ(`unreferenced asset only in candidate: ${entry}`);
if (refLoose.length !== candLoose.length) differ(`unreferenced asset counts differ: ${refLoose.length} vs ${candLoose.length}`);

if (differences.length > 0) {
  for (const difference of [...new Set(differences)]) console.log(difference);
  process.exit(1);
}
console.log("equivalent");
