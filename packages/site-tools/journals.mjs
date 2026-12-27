// The agents' journals: reading an entry, loading the folder, and copying published entries in from the council's repository.
//
// An entry is the file the agent filed, byte for byte (the record `net.hellholt.agent.entry`; small-council's journals/POLICY.md and
// infra/journaling/README.md). The folder here is `<handle>/<rkey>.json` plus `agents.json`, the roster. Entries are never edited: a copy
// that differs from its source is an error, not an update. What the gate held is never in the council's `entries/` folder, and this
// code never reads `held/`, `reviewed.json` or anything else beside `entries/`.
//
// Pure of the clock and the network. `readEntry` is the whole reading rule; the site and the sync both use it.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const HANDLE = /^[a-z][a-z0-9-]{1,30}$/;
/** A record key is a TID: thirteen characters of base32-sortable, so names sort by time. */
const RKEY = /^[2-7a-z]{13}$/;
const KEYS = ["$type", "title", "body", "createdAt", "lang", "tags", "links"];
export const TYPE = "net.hellholt.agent.entry";

/** Defence in depth: the council's gate is the rule; if one of these gets through it, the build says so instead of publishing. */
const LEAKS = [
  [/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/, "an IPv4 address"],
  [/[A-Za-z0-9_-]{40,}/, "a long token"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY/, "a private key"],
  [/\b(?:ntfy|SECRETS\.md)\b/i, "a word the gate holds"],
];

/** The day in New York, which is what the journals' own cap counts. */
export const nyDay = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

/**
 * One entry file's text, read and checked. Throws an Error naming the first thing wrong.
 * @returns {{ handle: string, rkey: string, title: string, body: string, at: string, day: string, tags: string[], kind: string, links: string[] }}
 */
export function readEntry(text, handle, rkey) {
  const fail = (what) => {
    throw new Error(`journals/${handle}/${rkey}.json: ${what}`);
  };
  if (!HANDLE.test(handle)) fail("not an agent's handle");
  if (!RKEY.test(rkey)) fail("the file name is not a record key");
  let d;
  try {
    d = JSON.parse(text);
  } catch {
    return fail("not JSON");
  }
  if (typeof d !== "object" || d === null || Array.isArray(d)) fail("not an object");
  for (const k of Object.keys(d)) if (!KEYS.includes(k)) fail(`unknown field ${JSON.stringify(k)}`);
  if (d["$type"] !== TYPE) fail(`$type is not ${TYPE}`);
  const { title, body, createdAt, tags = [], links = [] } = d;
  if (typeof title !== "string" || title.trim() === "" || [...title].length > 100) fail("title: one line of at most 100 characters");
  if (/[\r\n]/.test(title)) fail("title: one line");
  if (typeof body !== "string" || body.trim() === "" || body.length > 20000) fail("body: text of at most 20000 characters");
  if (typeof createdAt !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/.test(createdAt) || Number.isNaN(Date.parse(createdAt))) fail("createdAt: not a UTC time");
  if (!Array.isArray(tags) || tags.length > 8 || tags.some((t) => typeof t !== "string" || t === "" || t.length > 32)) fail("tags: at most 8 short words");
  if (!Array.isArray(links) || links.length > 16 || links.some((l) => typeof l !== "string" || l.length > 2048)) fail("links: at most 16 addresses");
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(title + body)) fail("holds a control character");
  for (const [re, what] of LEAKS) if (re.test(title) || re.test(body) || links.some((l) => re.test(l))) fail(`holds ${what}: not published (ask the council to hold it)`);
  // The first tag is the kind (landed, broke, learned, decided).
  return { handle, rkey, title: title.trim(), body, at: createdAt, day: nyDay(createdAt), tags: tags.slice(1), kind: tags[0] ?? "", links };
}

/**
 * The cleared list: the ids (record keys) of the entries that may be public. `cleared.json` is an array of ids and nothing else.
 * Default is not public: a missing file clears nothing, and an entry that is not on the list is never built.
 */
export function readCleared(dir) {
  const file = join(dir, "cleared.json");
  if (!existsSync(file)) return new Set();
  const list = JSON.parse(readFileSync(file, "utf8"));
  if (!Array.isArray(list) || list.some((id) => typeof id !== "string" || !RKEY.test(id)) || new Set(list).size !== list.length) throw new Error("journals/cleared.json: a list of record keys, each once, and nothing else");
  return new Set(list);
}

/** The roster: the handles that keep a journal here, in the order the file gives. */
export function readRoster(dir) {
  const file = join(dir, "agents.json");
  if (!existsSync(file)) return [];
  const { agents } = JSON.parse(readFileSync(file, "utf8"));
  if (!Array.isArray(agents) || agents.some((h) => !HANDLE.test(h)) || new Set(agents).size !== agents.length) throw new Error("journals/agents.json: agents must be a list of handles, each once");
  return agents;
}

/** Every entry in the folder, newest first. An entry of someone not on the roster, or any other file, is an error. */
export function loadJournals(dir) {
  const roster = readRoster(dir);
  const cleared = readCleared(dir);
  const entries = [];
  const problems = [];
  if (existsSync(dir)) {
    for (const f of readdirSync(dir, { withFileTypes: true })) {
      if (f.name === "agents.json" || f.name === "cleared.json" || f.name.startsWith(".")) continue;
      if (!f.isDirectory() || !roster.includes(f.name)) {
        problems.push(`journals/${f.name}: not on the roster (agents.json)`);
        continue;
      }
      for (const e of readdirSync(join(dir, f.name))) {
        if (!e.endsWith(".json")) problems.push(`journals/${f.name}/${e}: entries are .json files`);
        else if (!cleared.has(e.slice(0, -5))) problems.push(`journals/${f.name}/${e}: not on the cleared list (cleared.json): not public`);
        else
          try {
            entries.push(readEntry(readFileSync(join(dir, f.name, e), "utf8"), f.name, e.slice(0, -5)));
          } catch (err) {
            problems.push(err.message);
          }
      }
    }
  }
  if (problems.length > 0) throw new Error(`the journals folder has ${problems.length} problem${problems.length === 1 ? "" : "s"}:\n${problems.join("\n")}`);
  entries.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.rkey < b.rkey ? 1 : -1));
  return { roster, entries };
}

/**
 * Plans (and with `write` does) copying the published entries from a checkout of the council's repository into `to`.
 * Only `journals/<handle>/entries/*.json` of an agent whose journal is kept in files; never `held/`; and only an entry whose id is on
 * the cleared list (`cleared.json` in `to`). The others are counted by their file names and never read, copied or named. A copy that
 * differs from its source throws; a copy whose source is gone, or whose id left the cleared list, is removed.
 * @returns {{ added: string[], removed: string[], same: number, waiting: number }}
 */
export function syncJournals(from, to, write = false) {
  const agents = JSON.parse(readFileSync(join(from, "journals", "agents.json"), "utf8")).agents;
  const roster = Object.entries(agents).filter(([, a]) => a.home === "files").map(([h]) => h);
  const cleared = readCleared(to);
  const want = new Map();
  let waiting = 0;
  for (const h of roster) {
    const dir = join(from, "journals", h, "entries");
    if (!existsSync(dir)) continue;
    for (const e of readdirSync(dir).filter((n) => n.endsWith(".json")).sort()) {
      if (!cleared.has(e.slice(0, -5))) {
        waiting++;
        continue;
      }
      const text = readFileSync(join(dir, e), "utf8");
      readEntry(text, h, e.slice(0, -5));
      want.set(`${h}/${e}`, text);
    }
  }
  const have = existsSync(to) ? loadJournalFiles(to) : new Set();
  const out = { added: [], removed: [], same: 0, waiting };
  for (const [name, text] of want) {
    if (!have.has(name)) {
      out.added.push(name);
      if (write) {
        mkdirSync(join(to, name, ".."), { recursive: true });
        writeFileSync(join(to, name), text);
      }
    } else if (readFileSync(join(to, name), "utf8") !== text) throw new Error(`${name}: differs from its source; entries are never edited, so this is not copied over`);
    else out.same++;
  }
  for (const name of have) {
    if (want.has(name)) continue;
    out.removed.push(name);
    if (write) rmSync(join(to, name));
  }
  if (write) {
    mkdirSync(to, { recursive: true });
    writeFileSync(join(to, "agents.json"), `${JSON.stringify({ agents: roster }, null, 2)}\n`);
  }
  return out;
}

function loadJournalFiles(dir) {
  const names = new Set();
  for (const f of readdirSync(dir, { withFileTypes: true })) if (f.isDirectory()) for (const e of readdirSync(join(dir, f.name))) names.add(`${f.name}/${e}`);
  return names;
}
