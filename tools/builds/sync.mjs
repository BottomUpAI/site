#!/usr/bin/env node
// Keeps the entries of kind "build" in content/public-things.json (the ones with
// "source": "builds") in step with a clone of the builds repo (where Akmon's builds are kept).
//
//   node tools/builds/sync.mjs --builds <clone> [--file content/public-things.json]
//        [--pictures sites/apex/public/builds] [--domain build.bitterbridge.net] [--check]
//
// Exit codes: 0 fine (changes or not), 1 --check found changes, or a build was
// refused (its name or line looks like it names someone or links somewhere), or
// the result would be invalid, 2 misuse.
//
// What is taken from a build, and only this: its folder name, the date in the
// "- Built YYYY-MM-DD" line of BUILD.md, whether app.json exists, the page's own
// og:title / og:description tags (fallback <title> / meta description) and
// site/share.jpg. The request text in BUILD.md is untrusted and may name
// people: it is never read beyond the header lines, and never copied.
//
// Placement: the build entries stay together, newest `built` first and then by
// name. They sit where the first existing build entry was; with none yet, right
// after the last entry of kind "agent" (else at the end). Entries whose source
// is not "builds" are never touched, nor moved relative to each other.
import { closeSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { problems } from "../../packages/site-tools/public-things.mjs";

const READ_LIMIT = 256 * 1024; // of index.html
const MAX_TAGS = 4000;
const MAX_IMAGE = 25 * 1024 * 1024;
const NAME_MAX = 80;
const LINE_MAX = 160;
const PICTURE_WIDTH = 640;
const PICTURE_BYTES = 60 * 1024;
const FOLDER = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Machine-made text that goes on a public page must not carry a handle, an address or markup.
const REFUSED = /@|:\/\/|www\.|bsky|[<>]/i;

// --- reading a page, bounded and without backtracking -----------------------

function readHead(path, limit, label) {
  const st = lstatSync(path);
  if (st.isSymbolicLink() || !st.isFile()) throw new Error(`${label} is not a regular file`);
  const fd = openSync(path, "r");
  try {
    const buf = Buffer.alloc(Math.min(st.size, limit));
    const n = readSync(fd, buf, 0, buf.length, 0);
    return buf.subarray(0, n);
  } finally {
    closeSync(fd);
  }
}

const isSpace = (c) => c === " " || c === "\t" || c === "\n" || c === "\r" || c === "\f";

/** The attributes of the tag starting at html[at] ("<meta ..."), and where it ends; null if it never closes. */
function readTag(html, at) {
  let i = at + 5;
  const attrs = {};
  while (i < html.length) {
    while (i < html.length && (isSpace(html[i]) || html[i] === "/")) i++;
    if (i >= html.length) return null;
    if (html[i] === ">") return { attrs, end: i + 1 };
    let s = i;
    while (i < html.length && !isSpace(html[i]) && html[i] !== "=" && html[i] !== ">" && html[i] !== "/") i++;
    const key = html.slice(s, i).toLowerCase();
    while (i < html.length && isSpace(html[i])) i++;
    let value = "";
    if (html[i] === "=") {
      i++;
      while (i < html.length && isSpace(html[i])) i++;
      const q = html[i];
      if (q === '"' || q === "'") {
        const close = html.indexOf(q, i + 1);
        if (close < 0) return null;
        value = html.slice(i + 1, close);
        i = close + 1;
      } else {
        s = i;
        while (i < html.length && !isSpace(html[i]) && html[i] !== ">") i++;
        value = html.slice(s, i);
      }
    }
    if (key && !(key in attrs)) attrs[key] = value;
  }
  return null;
}

const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", middot: "·", times: "×" };
function decode(text) {
  return text.replace(/&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z]{2,8});/gi, (m, e) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : "";
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

/** Entity-decoded, whitespace collapsed, control and format characters removed. */
export function clean(text) {
  return decode(text).replace(/\s+/g, " ").replace(/[\p{Cc}\p{Cf}]/gu, "").replace(/ {2,}/g, " ").trim();
}

/** The first sentence: up to the first . ! or ? that ends a word and is followed by a space or the end. */
export function firstSentence(text) {
  for (let i = 0; i < text.length; i++) {
    if ((text[i] === "." || text[i] === "!" || text[i] === "?") && (i + 1 === text.length || text[i + 1] === " ")) return text.slice(0, i + 1);
  }
  return text;
}

const asciiLower = (s) => s.replace(/[A-Z]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 32)); // keeps every index

/** What the page says about itself: { title, description } raw (not yet cleaned), either may be undefined. */
export function readPage(html) {
  const lower = asciiLower(html);
  const found = {};
  let pos = 0;
  for (let n = 0; n < MAX_TAGS; n++) {
    let at = lower.indexOf("<meta", pos);
    while (at >= 0 && !(isSpace(html[at + 5] ?? "") || html[at + 5] === "/")) at = lower.indexOf("<meta", at + 5);
    if (at < 0) break;
    const tag = readTag(html, at);
    if (!tag) break;
    pos = tag.end;
    const key = (tag.attrs.property ?? tag.attrs.name ?? "").trim().toLowerCase();
    const content = tag.attrs.content;
    if (content === undefined) continue;
    if (key === "og:title") found.ogTitle ??= content;
    else if (key === "og:description") found.ogDescription ??= content;
    else if (key === "description") found.description ??= content;
  }
  let title;
  const t = lower.indexOf("<title");
  if (t >= 0) {
    const open = html.indexOf(">", t);
    const close = open < 0 ? -1 : lower.indexOf("</title", open);
    if (close >= 0) title = html.slice(open + 1, close);
  }
  return { title: found.ogTitle ?? title, description: found.ogDescription ?? found.description };
}

// --- one build folder -------------------------------------------------------

/** @returns {{ status: "skip"|"refuse", reason: string } | { status: "ok", entry: object, source: Buffer }} */
export function inspectBuild(dir, name, domain) {
  const bad = (status, reason) => ({ status, reason });
  let head;
  try {
    head = readHead(join(dir, "BUILD.md"), 4096, "BUILD.md").toString("utf8");
  } catch {
    return bad("skip", "no BUILD.md");
  }
  // Only the header: the "- Built ..." line. Nothing below it (the request) is looked at.
  const built = head.split("\n").slice(0, 12).find((l) => l.startsWith("- Built "));
  const m = built && /^- Built (\d{4}-\d{2}-\d{2}) /.exec(built + " ");
  if (!m || Number.isNaN(Date.parse(m[1]))) return bad("skip", "no 'Built YYYY-MM-DD' line in BUILD.md");
  if (/request `[^`]*` \(test\)/.test(built)) return bad("skip", "a test build");
  try {
    const siteDir = lstatSync(join(dir, "site"));
    if (siteDir.isSymbolicLink() || !siteDir.isDirectory()) return bad("skip", "site/ is not a plain folder");
  } catch {
    return bad("skip", "no site/ folder");
  }
  let html;
  try {
    html = readHead(join(dir, "site", "index.html"), READ_LIMIT, "site/index.html").toString("utf8");
  } catch {
    return bad("skip", "no site/index.html");
  }
  const page = readPage(html);
  const name_ = page.title === undefined ? "" : clean(page.title);
  if (!name_) return bad("skip", "no title tag");
  const desc = page.description === undefined ? "" : clean(page.description);
  if (!desc) return bad("skip", "no description tag");
  const line = firstSentence(desc);
  if (name_.length > NAME_MAX) return bad("skip", `title longer than ${NAME_MAX} characters`);
  if (line.length > LINE_MAX) return bad("skip", "first sentence too long");
  for (const [what, text] of [["title", name_], ["description", line]]) {
    const hit = REFUSED.exec(text);
    if (hit) return bad("refuse", `the ${what} contains "${hit[0]}" (a handle, an address or markup): not listed, fix the page`);
  }
  let source;
  try {
    source = readHead(join(dir, "site", "share.jpg"), MAX_IMAGE, "site/share.jpg");
  } catch {
    return bad("skip", "no site/share.jpg");
  }
  const entry = { id: `build-${name}`, kind: "build", name: name_, url: `https://${name}.${domain}/`, by: "agent", line, picture: `/builds/${name}.jpg` };
  if (existsSync(join(dir, "app.json"))) entry.app = true;
  entry.built = m[1];
  entry.source = "builds";
  return { status: "ok", entry, source };
}

// --- pictures ---------------------------------------------------------------

async function loadSharp() {
  try {
    return (await import("sharp")).default;
  } catch {
    throw new Error("sharp is not installed: run npm ci in the site repo first");
  }
}

/** The listing picture: 640 px wide JPEG, quality 72 (lowered, then narrower, until under 60 KB), no metadata. */
export async function makePicture(sharp, source) {
  let out;
  for (const [width, quality] of [[PICTURE_WIDTH, 72], [PICTURE_WIDTH, 64], [PICTURE_WIDTH, 56], [560, 56], [480, 52], [400, 48]]) {
    out = await sharp(source).rotate().resize({ width, withoutEnlargement: true }).jpeg({ quality, progressive: false, mozjpeg: false }).toBuffer();
    if (out.length <= PICTURE_BYTES) break;
  }
  return out;
}

/** True when two JPEGs show the same picture (another libvips may encode the same pixels to other bytes). */
async function sameLook(sharp, a, b) {
  if (a.equals(b)) return true;
  try {
    const grab = (buf) => sharp(buf).resize(48, 26, { fit: "fill" }).removeAlpha().raw().toBuffer();
    const [x, y] = await Promise.all([grab(a), grab(b)]);
    if (x.length !== y.length) return false;
    let sum = 0;
    for (let i = 0; i < x.length; i++) sum += Math.abs(x[i] - y[i]);
    const [ma, mb] = await Promise.all([sharp(a).metadata(), sharp(b).metadata()]);
    return ma.width === mb.width && ma.height === mb.height && sum / x.length < 1.5;
  } catch {
    return false;
  }
}

// --- the sync ---------------------------------------------------------------

const byNewest = (a, b) => (a.built < b.built ? 1 : a.built > b.built ? -1 : a.name < b.name ? -1 : a.name > b.name ? 1 : a.id < b.id ? -1 : 1);

/**
 * Works out the new file text and the picture changes; writes nothing.
 * @returns {Promise<{ text: string, added: string[], updated: string[], removed: string[], skipped: [string,string][], refused: [string,string][], writes: Map<string, Buffer>, deletes: string[], errors: string[] }>}
 */
export async function plan({ builds, file, pictures, domain, approveApps = [] }) {
  const sharp = await loadSharp();
  for (const a of approveApps) if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(a) || !existsSync(join(builds, a, "app.json"))) throw new Error(`--approve-app ${a}: no such app folder (a folder with app.json) in the builds clone`);
  const raw = readFileSync(file, "utf8");
  const data = JSON.parse(raw);
  const before = problems(data);
  if (before.length) throw new Error(`${file} is not valid before the sync:\n  ${before.join("\n  ")}`);
  const old = new Map(data.things.filter((t) => t.source === "builds").map((t) => [t.id, t]));
  const result = { added: [], updated: [], removed: [], skipped: [], refused: [], needsApproval: [], writes: new Map(), deletes: [], errors: [] };
  const fresh = [];
  const kept = new Set();
  for (const d of readdirSync(builds, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const name = d.name;
    if (name.startsWith(".") || !d.isDirectory()) continue; // links and files are not build folders
    const dir = join(builds, name);
    if (!FOLDER.test(name)) {
      if (existsSync(join(dir, "BUILD.md"))) result.skipped.push([name, "folder name is not lowercase letters, digits and hyphens"]);
      continue;
    }
    if (!existsSync(join(dir, "BUILD.md")) && !existsSync(join(dir, "site"))) continue; // not a build (e.g. tests/)
    const r = inspectBuild(dir, name, domain);
    if (r.status === "refuse") {
      result.refused.push([name, r.reason]);
      kept.add(`build-${name}`); // an existing entry is left exactly as it is
      continue;
    }
    if (r.status === "skip") {
      result.skipped.push([name, r.reason]);
      continue;
    }
    // An app has a guest list: a new one is listed only when someone says so (--approve-app), never by itself.
    if (r.entry.app === true && old.get(r.entry.id)?.app !== true && !approveApps.includes(name)) {
      result.needsApproval.push(name);
      kept.add(`build-${name}`); // an entry already there stays as it was until the app is approved
      continue;
    }
    let jpeg;
    try {
      jpeg = await makePicture(sharp, r.source);
    } catch {
      result.skipped.push([name, "share.jpg is not an image sharp can read"]);
      kept.add(`build-${name}`); // a fault in the image is not a reason to take the entry down
      continue;
    }
    if (jpeg.length > PICTURE_BYTES) {
      result.skipped.push([name, "the picture is still over 60 KB at the smallest size"]);
      kept.add(`build-${name}`);
      continue;
    }
    const file_ = join(pictures, `${name}.jpg`);
    let current = null;
    try {
      current = readFileSync(file_);
    } catch {}
    if (current && (await sameLook(sharp, current, jpeg))) jpeg = current;
    else result.writes.set(file_, jpeg);
    const was = old.get(r.entry.id);
    // a short name for the wall (public-things.mjs `short`) is set by hand and survives a refresh, kept next to the line
    const entry = was?.short ? Object.fromEntries(Object.entries(r.entry).flatMap(([k, v]) => (k === "line" ? [[k, v], ["short", was.short]] : [[k, v]]))) : r.entry;
    fresh.push(entry);
    if (!was) result.added.push(name);
    else if (JSON.stringify(was) !== JSON.stringify(entry) || result.writes.has(file_)) result.updated.push(name);
  }
  // Refused builds keep their existing entry as it was.
  for (const id of kept) if (old.has(id)) fresh.push(old.get(id));
  const freshIds = new Set(fresh.map((e) => e.id));
  for (const [id, e] of old) {
    if (freshIds.has(id)) continue;
    result.removed.push(id.replace(/^build-/, ""));
    const m = /^\/builds\/([a-z0-9-]+\.jpg)$/.exec(e.picture ?? "");
    if (m && existsSync(join(pictures, m[1]))) result.deletes.push(join(pictures, m[1]));
  }
  fresh.sort(byNewest);
  const hand = data.things.filter((t) => t.source !== "builds");
  let at = data.things.findIndex((t) => t.source === "builds");
  if (at < 0) {
    const lastAgent = hand.map((t) => t.kind).lastIndexOf("agent");
    at = lastAgent < 0 ? hand.length : lastAgent + 1;
  } else at = data.things.slice(0, at).filter((t) => t.source !== "builds").length;
  const next = { ...data, things: [...hand.slice(0, at), ...fresh, ...hand.slice(at)] };
  const after = problems(next);
  if (after.length) result.errors.push(...after);
  result.text = JSON.stringify(next, null, 2) + "\n";
  result.changed = result.text !== raw || result.writes.size > 0 || result.deletes.length > 0;
  return result;
}

function usage(msg) {
  if (msg) console.error(msg);
  console.error("usage: sync.mjs --builds <clone> [--file content/public-things.json] [--pictures sites/apex/public/builds] [--domain build.bitterbridge.net] [--approve-app <name>]... [--check]");
  return 2;
}

export async function main(argv) {
  const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
  const o = { file: join(root, "content/public-things.json"), pictures: join(root, "sites/apex/public/builds"), domain: "build.bitterbridge.net", check: false, approve: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--check") o.check = true;
    else if (a === "--approve-app") {
      if (i + 1 >= argv.length) return usage(`${a} needs a value`);
      o.approve.push(argv[++i]);
    }
    else if (["--builds", "--file", "--pictures", "--domain"].includes(a)) {
      if (i + 1 >= argv.length) return usage(`${a} needs a value`);
      o[a.slice(2)] = argv[++i];
    } else return usage(`unknown argument ${a}`);
  }
  if (!o.builds) return usage("--builds is required");
  if (!/^[a-z0-9.-]+$/.test(o.domain)) return usage("--domain is not a domain");
  if (!existsSync(o.builds) || !lstatSync(o.builds).isDirectory()) return usage(`not a folder: ${o.builds}`);
  if (!existsSync(o.file)) return usage(`no such file: ${o.file}`);
  let p;
  try {
    p = await plan({ builds: resolve(o.builds), file: resolve(o.file), pictures: resolve(o.pictures), domain: o.domain, approveApps: o.approve });
  } catch (e) {
    console.error(`builds sync: ${e.message}`);
    return 1;
  }
  for (const [n, why] of p.skipped) console.error(`skipped ${n}: ${why}`);
  for (const [n, why] of p.refused) console.error(`REFUSED ${n}: ${why}`);
  for (const n of p.needsApproval) console.log(`needs approval: ${n} is an app (guest list); list it with --approve-app ${n}`);
  if (p.errors.length) {
    console.error(`builds sync: the result would be invalid, nothing written:\n  ${p.errors.join("\n  ")}`);
    return 1;
  }
  const say = (w, l) => l.length && console.log(`${o.check ? "would " : ""}${w}: ${l.join(", ")}`);
  say("add", p.added);
  say("update", p.updated);
  say("remove", p.removed);
  if (!p.changed) console.log("builds listing is up to date");
  else if (o.check) console.log("out of date: run tools/builds/sync.mjs without --check");
  else {
    mkdirSync(resolve(o.pictures), { recursive: true });
    for (const [f, buf] of p.writes) writeFileSync(f, buf);
    for (const f of p.deletes) rmSync(f);
    writeFileSync(resolve(o.file), p.text);
    for (const [f, buf] of p.writes) console.log(`picture ${f}: ${buf.length} bytes`);
  }
  return p.refused.length > 0 || (o.check && p.changed) ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
