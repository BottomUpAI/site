#!/usr/bin/env node
// Checks that everything public of ours (content/public-things.json) can be
// found from the home page by links, and, with --live, that each address
// answers.
//
//   node check-public-things.mjs <things.json> [--start https://bottomuplabs.ai/] [--today YYYY-MM-DD] [--paths] [--live [--skip-own-site]] [--held-expiry warn|fail] [--expiry-only] <host>=<dist> …
//   node check-public-things.mjs content/public-things.json bottomuplabs.ai=sites/apex/dist blog.bottomuplabs.ai=sites/blog/dist …
//   node check-public-things.mjs content/public-things.json --live         (the live check alone: no builds needed)
//
// Offline: walks the links (<a href> only, and only those a visitor could
// follow) from --start through the given builds, as CloudFront would serve
// them; a link to a host with no build is a leaf, reached if it is exactly an
// entry's address. Every entry must be reached. An entry with `held` is let off
// until its date, and fails once the date has passed or once it is reached.
//
// Exit 0 with "ok N entries reached from <start> (H held)"; 1 with a line per
// failure; 2 if misused, or if a build is not there.
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadPublicThings, MAX_HELD_DAYS } from "./public-things.mjs";

const ENTITIES = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">" };
const decodeEntities = (text) =>
  text.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (whole, dec, hex, name) => {
    try {
      return dec !== undefined ? String.fromCodePoint(Number(dec)) : hex !== undefined ? String.fromCodePoint(Number.parseInt(hex, 16)) : (ENTITIES[name] ?? whole);
    } catch {
      return whole;
    }
  });

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
// Elements whose end tag may be left out: a new one of the same name ends the last.
const OPTIONAL_END = new Set(["p", "li", "dt", "dd", "option", "tr", "td", "th"]);
// Elements whose content is not shown to a visitor who follows links.
const SUPPRESSING = new Set(["template", "noscript"]);
const RAW = new Set(["script", "style", "textarea", "title"]);
const isSpace = (c) => c === " " || c === "\t" || c === "\n" || c === "\r" || c === "\f";

/**
 * The href of every `<a>` a visitor could follow, in order. A single pass over
 * the text (every character is looked at a bounded number of times), so
 * hostile markup cannot make it slow. Skips comments, script, style, template,
 * noscript, and anything under an element that is `hidden` or `aria-hidden="true"`.
 * @param {string} html
 * @returns {string[]}
 */
export function links(html) {
  const lower = html.toLowerCase();
  const found = [];
  /** @type {{ name: string, hides: boolean }[]} */
  const stack = [];
  const open = new Map(); // name -> how many are open
  let hiding = 0;
  const pop = () => {
    const top = stack.pop();
    if (!top) return;
    open.set(top.name, (open.get(top.name) ?? 1) - 1);
    if (top.hides) hiding -= 1;
  };
  const n = html.length;
  let i = 0;
  while (i < n) {
    const lt = html.indexOf("<", i);
    if (lt === -1) break;
    i = lt + 1;
    const c = html[i] ?? "";
    if (html.startsWith("!--", i)) {
      const end = html.indexOf("-->", i + 3);
      i = end === -1 ? n : end + 3;
      continue;
    }
    if (c === "!" || c === "?") {
      const end = html.indexOf(">", i);
      i = end === -1 ? n : end + 1;
      continue;
    }
    if (c === "/") {
      let j = i + 1;
      while (j < n && /[a-z0-9:-]/i.test(html[j])) j += 1;
      const name = lower.slice(i + 1, j);
      const end = html.indexOf(">", j);
      i = end === -1 ? n : end + 1;
      if (name !== "" && (open.get(name) ?? 0) > 0) {
        while (stack.length > 0 && stack[stack.length - 1].name !== name) pop();
        pop();
      }
      continue;
    }
    if (!/[a-z]/i.test(c)) continue;
    // A start tag: its name, then attributes up to ">" (or a "<", which a browser would also treat as the start of something else).
    let j = i;
    while (j < n && !isSpace(html[j]) && html[j] !== ">" && html[j] !== "/" && html[j] !== "<") j += 1;
    const name = lower.slice(i, j);
    const attrs = new Map();
    let selfClosing = false;
    let closed = false;
    while (j < n) {
      const ch = html[j];
      if (isSpace(ch)) {
        j += 1;
      } else if (ch === ">") {
        j += 1;
        closed = true;
        break;
      } else if (ch === "<") {
        break;
      } else if (ch === "/") {
        selfClosing = html[j + 1] === ">";
        j += 1;
      } else {
        const start = j;
        while (j < n && !isSpace(html[j]) && !">/=<".includes(html[j])) j += 1;
        if (j === start) {
          j += 1;
          continue;
        }
        const key = lower.slice(start, j);
        let k = j;
        while (k < n && isSpace(html[k])) k += 1;
        let value = "";
        if (html[k] === "=") {
          k += 1;
          while (k < n && isSpace(html[k])) k += 1;
          const q = html[k];
          if (q === '"' || q === "'") {
            const end = html.indexOf(q, k + 1);
            value = html.slice(k + 1, end === -1 ? n : end);
            j = end === -1 ? n : end + 1;
          } else {
            const vs = k;
            while (k < n && !isSpace(html[k]) && html[k] !== ">") k += 1;
            value = html.slice(vs, k);
            j = k;
          }
        }
        if (!attrs.has(key)) attrs.set(key, value);
      }
    }
    i = j;
    if (!closed && j >= n) break;
    if (RAW.has(name) || name === "script" || name === "style") {
      if (selfClosing && !closed) continue;
      const end = lower.indexOf(`</${name}`, i);
      if (end === -1) break;
      const gt = html.indexOf(">", end);
      i = gt === -1 ? n : gt + 1;
      continue;
    }
    const hidden = attrs.has("hidden") || (attrs.get("aria-hidden") ?? "").trim().toLowerCase() === "true";
    if (name === "a" && hiding === 0 && !hidden && attrs.has("href")) found.push(decodeEntities(attrs.get("href")));
    if (VOID.has(name) || selfClosing) continue;
    if (OPTIONAL_END.has(name) && stack.length > 0 && stack[stack.length - 1].name === name) pop();
    const hides = hidden || SUPPRESSING.has(name);
    stack.push({ name, hides });
    open.set(name, (open.get(name) ?? 0) + 1);
    if (hides) hiding += 1;
  }
  return found;
}

const isFile = (path) => existsSync(path) && statSync(path).isFile();
/** The file a site serves at a path, as CloudFront resolves it; undefined if none. */
function served(dir, pathname) {
  let path;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    return undefined;
  }
  if (path.includes("\0") || path.split(/[\\/]/).includes("..")) return undefined;
  if (path.endsWith("/")) return isFile(join(dir, path, "index.html")) ? join(dir, path, "index.html") : undefined;
  if (isFile(join(dir, path))) return join(dir, path);
  return isFile(join(dir, path, "index.html")) ? join(dir, path, "index.html") : undefined;
}

/**
 * The one name of an address: https, no fragment or query, and for a host we
 * have a build of, /x, /x/ and /x/index.html are one page. Undefined for
 * anything that is not a web address.
 * @param {string} href @param {string} base @param {Map<string, string>} sites host -> dist folder
 * @returns {{ key: string, host: string, file?: string, own: boolean } | undefined}
 */
export function normalise(href, base, sites) {
  let url;
  try {
    url = new URL(href, base);
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
  const dir = sites.get(url.hostname);
  if (dir === undefined) return { key: `${url.protocol}//${url.host}${url.pathname}`, host: url.hostname, own: false };
  // Our own hosts are https; a port other than the default is not our site.
  if (url.port !== "") return { key: `${url.protocol}//${url.host}${url.pathname}`, host: url.hostname, own: false };
  const file = served(dir, url.pathname);
  let path = url.pathname;
  if (file !== undefined && file.endsWith("index.html") && /(^|\/)index\.html$/.test(file.slice(dir.length))) {
    path = path.endsWith("/index.html") ? path.slice(0, -"index.html".length) : path.endsWith("/") ? path : `${path}/`;
  } else if (path.endsWith("/index.html")) {
    path = path.slice(0, -"index.html".length);
  }
  return { key: `https://${url.hostname}${path}`, host: url.hostname, file, own: true };
}

/**
 * Every address reached from `start` by links, through the builds in `sites`.
 * @param {string} start @param {Map<string, string>} sites host -> dist folder
 * @returns {{ start: ReturnType<typeof normalise>, parent: Map<string, string | null>, pages: Set<string> }}
 *   parent: each reached address and the one that linked to it (null for the start); pages: those that are built pages
 */
export function reach(start, sites) {
  const first = normalise(start, start, sites);
  const parent = new Map();
  const pages = new Set();
  if (first === undefined || first.file === undefined) return { start: first, parent, pages };
  parent.set(first.key, null);
  const queue = [first];
  for (let q = 0; q < queue.length; q += 1) {
    const page = queue[q];
    pages.add(page.key);
    if (!page.file.endsWith(".html")) continue;
    let html;
    try {
      html = readFileSync(page.file, "utf8");
    } catch {
      continue;
    }
    for (const href of links(html)) {
      const target = normalise(href.trim(), page.key, sites);
      if (target === undefined || parent.has(target.key)) continue;
      parent.set(target.key, page.key);
      if (target.own && target.file !== undefined) queue.push(target);
    }
  }
  return { start: first, parent, pages };
}

const addressOf = (url, sites) => normalise(url, url, sites);
const day = (date) => date.toISOString().slice(0, 10);

/**
 * The offline check. @returns {{ failures: string[], notes: string[], reached: number, held: number, paths: string[] }}
 * @param {import("./public-things.mjs").Thing[]} things @param {Map<string, string>} sites
 */
export function checkOffline(things, sites, { start = "https://bottomuplabs.ai/", today = day(new Date()), expired = "fail" } = {}) {
  const graph = reach(start, sites);
  const failures = [];
  const notes = [];
  const paths = [];
  let reached = 0;
  let held = 0;
  if (graph.start === undefined || graph.start.file === undefined) {
    failures.push(`start ${start} is not a page in the builds given`);
    return { failures, notes, reached, held, paths };
  }
  const pathTo = (key) => {
    const hops = [];
    for (let at = key; at !== null && at !== undefined; at = graph.parent.get(at)) hops.unshift(at);
    return hops.join(" -> ");
  };
  for (const thing of things) {
    const at = addressOf(thing.url, sites);
    const name = `${thing.id} (${thing.url})`;
    const isReached = at !== undefined && graph.parent.has(at.key);
    // A thing on a host we build must be a page of that build, held or not.
    if (at?.own && at.file === undefined) {
      failures.push(`${name}: no such page in the build of ${at.host}`);
      if (thing.held) held += 1;
      continue;
    }
    if (thing.held) {
      held += 1;
      for (const problem of holdProblems(thing, today, { expired: false })) failures.push(problem);
      if (thing.held.until < today) (expired === "warn" ? notes : failures).push(`${expired === "warn" ? "WARNING " : ""}${name}: held until ${thing.held.until}, which has passed (${thing.held.reason}): link to it, or take it off the list, or ask for the hold to be renewed`);
      else if (isReached) failures.push(`${name}: held (${thing.held.reason}) but now reachable from ${start}: remove "held" from its entry`);
      else notes.push(`held until ${thing.held.until}: ${thing.id}: ${thing.held.reason}`);
      continue;
    }
    if (isReached) {
      reached += 1;
      paths.push(`${thing.id}: ${pathTo(at.key)}`);
    } else {
      failures.push(`${name}: ${at?.own ? `built, but no link reaches it from ${start}` : `no link reaches it from ${start}`}`);
    }
  }
  return { failures, notes, reached, held, paths };
}

/**
 * What is wrong with an entry's hold, apart from reachability: a hold that starts in the future or runs more
 * than MAX_HELD_DAYS from today is a way round the limit; a hold whose date has passed is expired.
 * @param {import("./public-things.mjs").Thing} thing
 */
export function holdProblems(thing, today, { expired = true } = {}) {
  const h = thing.held;
  if (!h) return [];
  const out = [];
  const name = `${thing.id} (${thing.url})`;
  if (h.since > today) out.push(`${name}: held since ${h.since}, which is in the future`);
  const limit = new Date(Date.parse(today) + MAX_HELD_DAYS * 86_400_000).toISOString().slice(0, 10);
  if (h.until > limit) out.push(`${name}: held until ${h.until}, more than ${MAX_HELD_DAYS} days from today (${today})`);
  if (expired && h.until < today) out.push(`${name}: held until ${h.until}, which has passed: link to it, or take it off the list, or renew the hold`);
  return out;
}

const USER_AGENT = "bottomuplabs-public-things-check";
const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** One address, with redirects followed by hand (so no cookie or credential travels), up to 5. Returns the final status. */
async function get(url, fetchImpl) {
  let at = url;
  for (let hops = 0; hops <= 5; hops += 1) {
    const response = await fetchImpl(at, {
      method: "GET",
      redirect: "manual",
      credentials: "omit",
      headers: { "user-agent": USER_AGENT, accept: "text/html,*/*;q=0.8" },
      signal: AbortSignal.timeout(20_000),
    });
    // The body is not wanted.
    try {
      await response.body?.cancel();
    } catch {
      // Nothing to discard.
    }
    const status = response.status;
    const location = response.headers?.get?.("location");
    if ([301, 302, 303, 307, 308].includes(status) && location) {
      at = new URL(location, at).href;
      continue;
    }
    return status;
  }
  return "too many redirects";
}

/**
 * The live check: every address answers 2xx. Network errors, 5xx and 429 are
 * tried 3 times (1 s, then 3 s apart). Held entries are reported, never failed.
 * @param {import("./public-things.mjs").Thing[]} things
 * @returns {Promise<{ dead: { id: string, url: string, outcome: string }[], heldDead: { id: string, url: string, outcome: string }[], alive: number }>}
 */
export async function checkLive(things, { fetch: fetchImpl = globalThis.fetch, sleep = defaultSleep, concurrency = 4 } = {}) {
  const backoff = [1000, 3000];
  const outcomes = new Array(things.length);
  const one = async (thing) => {
    let outcome = "";
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const status = await get(thing.url, fetchImpl);
        if (typeof status === "string") return status;
        if (status >= 200 && status < 300) return "";
        outcome = String(status);
        if (!(status >= 500 || status === 429)) return outcome;
      } catch (error) {
        outcome = error instanceof Error ? (error.cause instanceof Error ? `${error.message}: ${error.cause.message}` : error.message) : String(error);
      }
      if (attempt < 2) await sleep(backoff[attempt]);
    }
    return outcome;
  };
  let next = 0;
  const worker = async () => {
    while (next < things.length) {
      const at = next;
      next += 1;
      outcomes[at] = await one(things[at]);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, things.length)) }, worker));
  const dead = [];
  const heldDead = [];
  things.forEach((thing, i) => {
    if (outcomes[i] === "") return;
    (thing.held ? heldDead : dead).push({ id: thing.id, url: thing.url, outcome: outcomes[i] });
  });
  return { dead, heldDead, alive: things.length - dead.length - heldDead.length };
}

function usage(message) {
  console.error(message ?? "usage: check-public-things.mjs <things.json> [--start <url>] [--today YYYY-MM-DD] [--paths] [--live] <host>=<dist folder> …");
  process.exit(2);
}

async function main(argv) {
  let start = "https://bottomuplabs.ai/";
  let today = day(new Date());
  let live = false;
  let skipOwn = false;
  let expiryOnly = false;
  let heldExpiry = "fail";
  let showPaths = false;
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--start" || arg === "--today") {
      const value = argv[++i];
      if (value === undefined) usage(`${arg} needs a value`);
      if (arg === "--start") start = value;
      else if (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value) today = value;
      else usage("--today must be YYYY-MM-DD");
    } else if (arg === "--live") live = true;
    else if (arg === "--skip-own-site") skipOwn = true;
    else if (arg === "--expiry-only") expiryOnly = true;
    else if (arg === "--held-expiry") {
      const value = argv[++i];
      if (value !== "warn" && value !== "fail") usage("--held-expiry must be warn or fail");
      heldExpiry = value;
    }
    else if (arg === "--paths") showPaths = true;
    else if (arg.startsWith("--")) usage(`unknown option ${arg}`);
    else positional.push(arg);
  }
  if (positional.length < 1) usage();
  const [file, ...builds] = positional;
  const sites = new Map();
  for (const arg of builds) {
    const at = arg.indexOf("=");
    if (at <= 0 || at === arg.length - 1) usage(`${arg}: expected <host>=<dist folder>`);
    sites.set(arg.slice(0, at).toLowerCase(), arg.slice(at + 1));
  }
  if (sites.size === 0 && !live && !expiryOnly) usage("no builds given: pass <host>=<dist folder>, or --live to check the addresses alone");
  for (const dir of sites.values()) {
    if (!existsSync(dir) || !statSync(dir).isDirectory()) {
      console.error(`check-public-things: ${dir}: no such folder (build that site first)`);
      process.exit(2);
    }
  }
  if (!existsSync(file)) usage(`${file}: no such file`);
  let things;
  try {
    things = loadPublicThings(file);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
  let failed = false;
  if (expiryOnly) {
    // Holds alone, no builds needed: the daily run says when one has run out (a deploy is never held back for it).
    const found = things.flatMap((t) => holdProblems(t, today));
    for (const line of found) console.error(line);
    if (found.length > 0) failed = true;
    else console.log(`ok ${things.filter((t) => t.held).length} holds are in date`);
  }
  if (sites.size > 0) {
    const result = checkOffline(things, sites, { start, today, expired: heldExpiry });
    for (const note of result.notes) console.log(note);
    if (showPaths) for (const line of result.paths) console.log(line);
    if (result.failures.length > 0) {
      failed = true;
      for (const line of result.failures) console.error(line);
      console.error(`${result.failures.length} public thing${result.failures.length === 1 ? "" : "s"} not reachable from ${start}`);
    } else console.log(`ok ${result.reached} entries reached from ${start} (${result.held} held)`);
  }
  if (live) {
    // --skip-own-site: a change's own new pages are not live before it merges; the offline check covers them and the daily run checks them live.
    const ours = (t) => /(^|\.)bottomuplabs\.ai$/.test(new URL(t.url).hostname);
    const result = await checkLive(skipOwn ? things.filter((t) => !ours(t)) : things);
    for (const d of result.heldDead) console.log(`held, dead: ${d.id} ${d.url} -> ${d.outcome}`);
    for (const d of result.dead) console.error(`dead: ${d.id} ${d.url} -> ${d.outcome}`);
    if (result.dead.length > 0) {
      failed = true;
      console.error(`${result.dead.length} dead address${result.dead.length === 1 ? "" : "es"}`);
    } else console.log(`ok ${result.alive} addresses answer (${result.heldDead.length} held and dead)`);
  }
  process.exit(failed ? 1 : 0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
