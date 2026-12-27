// The Fog Bell's door: which editions are public. An edition is a file in src/paper/editions/<YYYY-MM-DD>.json (the small-council newsroom's edition,
// copied as it is). Plain JavaScript so astro.config.mjs, the three hosts' footers, the credits, the public-things list and the tests read one rule.
//
// An edition is public only when its file says `"pressed": true`. A file that does not say so is not public: no page, no link in any footer,
// no line in the credits or the list of public things. With no pressed edition the paper does not exist in the build, as the opera house
// does not with no piece. A file that says it is pressed and is not sound is an error, listing every fault: a paper going out wrong is worse than a build that stops.
//
// His block (`him`) on an article has three states, and the page prints no others:
//   { answer, parts: [..], question, date }   his words, exactly: the runs the newsroom's proof passed, set between ellipses;
//   { unreached }                            the paper's own line, "Could not be reached before press.";
//   (no `him`)                               nothing.
// `awaited` (the place left empty in a proof) and `preview` are refused in a pressed edition. Nothing here, or in the page, writes a word for him.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

/** The folder holding editions/ and cuts/. PAPER_DIR swaps in another (the tests). Runs from a site's folder: the apex's, or another host's, which reads the apex's. */
export const paperDir = () => resolve(process.env["PAPER_DIR"] || (existsSync("src/paper/gate.mjs") ? "src/paper" : "../apex/src/paper"));

/** Where his engraved picture goes. A build without the file has no picture; nothing else changes. */
export const PORTRAIT = "cuts/sailor.webp";
export const PORTRAIT_ALT = "Nathan Douglas, called Squint, engraved: a fair-haired man in a waistcoat and neckerchief, tipping a bowler hat, one eye shut.";

export const FORMS = ["ships", "tides", "weather", "advert", "theatre", "apology", "lost", "letter", "gossip", "notice", "serial", "person"];
export const SLOTS = ["lead", "main", "brief", "correction"];
/** A link in an edition goes where a visitor with no login can follow it: the Labs' public things, written exactly as `new URL` would write them (so no dot segments). */
const HOST_OK = (h) => h === "bottomuplabs.ai" || h.endsWith(".bottomuplabs.ai") || h.endsWith(".build.bitterbridge.net");
export function isUrl(u) {
  if (typeof u !== "string" || /[\s"'<>]/.test(u)) return false;
  let p;
  try { p = new URL(u); } catch { return false; }
  if (p.protocol !== "https:" || p.href !== u || p.username || p.password || p.port) return false;
  return HOST_OK(p.hostname) || (p.hostname === "github.com" && p.pathname.startsWith("/BottomUpAI/") && p.pathname.length > "/BottomUpAI/".length);
}
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const str = (v) => typeof v === "string" && v.trim().length > 0;
const strs = (v) => Array.isArray(v) && v.length > 0 && v.every(str);
export const realDate = (d) => typeof d === "string" && DATE.test(d) && !Number.isNaN(Date.parse(d + "T00:00:00Z")) && new Date(d + "T00:00:00Z").toISOString().slice(0, 10) === d;
// control and bidirectional characters have no place in a printed word
const clean = (s) => !/[\u0000-\u0008\u000b-\u001f\u007f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/.test(s);
/** Every string anywhere in the edition is clean. */
const allClean = (v) => (typeof v === "string" ? clean(v) : Array.isArray(v) ? v.every(allClean) : v && typeof v === "object" ? Object.values(v).every(allClean) : true);
/** Who may be quoted as an agent: a handle, and never a name for him (his words are in his block alone). */
const HANDLE = /^[a-z][a-z0-9-]*$/;
const HIS = new Set(["nathan", "nate", "ndouglas", "him", "he", "squint", "commodore"]);

/** Every fault in an edition that says it is pressed, for the file named `stem` (its date). @returns {string[]} */
export function problems(ed, stem, cutNames) {
  const out = [];
  if (ed === null || typeof ed !== "object" || Array.isArray(ed)) return ["the edition is not an object"];
  if (!allClean(ed)) out.push("a control or direction character is in a printed word");
  if (ed.pressed !== true) out.push("not marked pressed");
  if (ed.preview) out.push("a preview is never pressed");
  if (!realDate(ed.date) || ed.date !== stem) out.push(`date ${JSON.stringify(ed.date ?? null)} is not the file's name ${stem}`);
  if (!Number.isInteger(ed.no) || ed.no < 1) out.push("no is not a number from 1");
  if (ed.price !== undefined && !str(ed.price)) out.push("price is not a line");
  if (!Array.isArray(ed.articles) || ed.articles.length === 0) return [...out, "no articles"];
  const ids = new Set(), cuts = new Set(["lamp", "bell"]);   // the two on the masthead's ears
  let leads = 0;
  const answers = new Set();
  const words = new Set();
  const cut = (at, c) => {
    if (c === undefined) return;
    if (!cutNames.includes(c) || c === "sailor") out.push(`${at}: no cut called ${JSON.stringify(c)}`);
    else if (cuts.has(c)) out.push(`${at}: the cut ${JSON.stringify(c)} is used twice`);
    else cuts.add(c);
  };
  const item = (x, n, kind) => {
    const at = `${kind} ${n + 1}`;
    if (x === null || typeof x !== "object") return void out.push(`${at}: not an object`);
    if (!str(x.id) || ids.has(x.id)) out.push(`${at}: no id, or a repeated one`);
    else ids.add(x.id);
    if (x.kind !== kind) out.push(`${at}: kind is not ${JSON.stringify(kind)}`);
    if (!strs(x.body) || !x.body.every(clean)) out.push(`${at}: body is not a list of clean paragraphs`);
    for (const f of ["kicker", "by", "cut", "size"]) if (x[f] !== undefined && !str(x[f])) out.push(`${at}: ${f} is not a line`);
    cut(at, x.cut);
    return at;
  };
  ed.articles.forEach((a, n) => {
    const at = item(a, n, "news");
    if (!at) return;
    if (!str(a.headline)) out.push(`${at}: no headline`);
    if (a.deck !== undefined && !str(a.deck)) out.push(`${at}: deck is not a line`);
    if (a.decks !== undefined && (!strs(a.decks) || a.decks.length > 5 || a.deck !== undefined)) out.push(`${at}: decks is not a list of one to five lines, or stands beside a deck`);
    if (a.slot !== undefined && !SLOTS.includes(a.slot)) out.push(`${at}: slot ${JSON.stringify(a.slot)} is unknown`);
    if (a.slot === "lead") leads++;
    if (a.fiction) out.push(`${at}: news is marked fiction`);
    for (const l of Array.isArray(a.links) ? a.links : []) if (!l || !str(l.label) || !isUrl(l.url)) out.push(`${at}: a link is not on the Labs' public hosts (https)`);
    if (a.links !== undefined && !Array.isArray(a.links)) out.push(`${at}: links is not a list`);
    if (a.agent_quotes !== undefined && !Array.isArray(a.agent_quotes)) out.push(`${at}: agent_quotes is not a list`);
    for (const q of Array.isArray(a.agent_quotes) ? a.agent_quotes : []) if (!q || !str(q.text) || typeof q.agent !== "string" || !HANDLE.test(q.agent) || HIS.has(q.agent)) out.push(`${at}: an agent's quotation has no words, or no agent handle, or is credited to him`);
    if (a.him !== undefined && a.him !== null) {
      const h = a.him, kinds = typeof h === "object" && !Array.isArray(h) ? ["answer", "unreached", "awaited"].filter((k) => k in h) : [];
      if (h && h.scene !== undefined && (!str(h.scene) || /["\u201c\u201d\u2018\u00ab]/.test(h.scene))) out.push(`${at}: the scene before his answer is not a line, or quotes somebody`);
      if (kinds.length !== 1) out.push(`${at}: his block is none of: an answer, unreached`);
      else if (kinds[0] === "awaited") out.push(`${at}: his block still awaits an answer: a pressed edition does not`);
      else if (kinds[0] === "unreached") { if (!str(h.unreached)) out.push(`${at}: unreached names no question`); }
      else {
        if (!str(h.answer)) out.push(`${at}: his answer names no stored answer`);
        else if (answers.has(h.answer)) out.push(`${at}: the same answer of his is printed twice`);
        else answers.add(h.answer);
        const said = Array.isArray(h.parts) ? h.parts.join(" ").replace(/\s+/g, " ").trim() : "";
        if (said && words.has(said)) out.push(`${at}: the same words of his are printed twice`);
        words.add(said);
        if (!strs(h.parts) || !h.parts.every(clean)) out.push(`${at}: his words are not a list of runs`);
        if (!str(h.question)) out.push(`${at}: his answer has no question beside it`);
        if (!realDate(h.date) || h.date > ed.date) out.push(`${at}: his answer has no real date, or is dated after the paper`);
      }
    }
  });
  if (leads !== 1) out.push("the edition has not exactly one lead");
  (Array.isArray(ed.town) ? ed.town : []).forEach((t, n) => {
    const at = item(t, n, "town");
    if (!at) return;
    if (t.fiction !== true) out.push(`${at}: a town item must say "fiction": true`);
    if (!FORMS.includes(t.form)) out.push(`${at}: form ${JSON.stringify(t.form)} is unknown`);
    if (!str(t.head)) out.push(`${at}: no head`);
    if (t.links || t.him || t.sources || t.agent_quotes) out.push(`${at}: a town item has no links, sources, quotations or word of his`);
  });
  if (!Array.isArray(ed.order) || ed.order.length === 0) out.push("no order");
  else {
    const seen = new Set();
    for (const i of ed.order) { if (!ids.has(i) || seen.has(i)) out.push(`order names ${JSON.stringify(i)}: unknown or twice`); seen.add(i); }
    for (const i of ids) if (!seen.has(i)) out.push(`${JSON.stringify(i)} is in no place in the order`);
  }
  return out;
}

/** The cut names the folder holds (his is a slot: the file need not be there). */
export const cutNames = (dir = paperDir()) => (existsSync(join(dir, "cuts")) ? readdirSync(join(dir, "cuts")).filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -5)) : []);

/** Every edition file the folder holds: `{ date, ed, pressed }`. A file that does not say `"pressed": true` is not read further. Throws, listing every fault, for one that does and is not sound. */
export function survey(dir = paperDir()) {
  const folder = join(dir, "editions");
  if (!existsSync(folder)) return [];
  const names = cutNames(dir);
  const found = [], faults = [];
  for (const f of readdirSync(folder).sort()) {
    if (f.startsWith(".")) continue;
    if (!/^\d{4}-\d{2}-\d{2}\.json$/.test(f)) { faults.push(`${f}: not named <YYYY-MM-DD>.json, so it would be ignored`); continue; }
    const stem = f.slice(0, -5);
    let ed;
    try { ed = JSON.parse(readFileSync(join(folder, f), "utf8")); } catch { faults.push(`${f}: not JSON`); continue; }
    if (ed === null || typeof ed !== "object" || ![undefined, false, true].includes(ed.pressed)) { faults.push(`${f}: "pressed" is neither true nor false`); continue; }
    if (ed.pressed !== true) { found.push({ date: stem, ed, pressed: false }); continue; }
    const bad = problems(ed, stem, names);
    if (bad.length) faults.push(...bad.map((m) => `${f}: ${m}`));
    else found.push({ date: stem, ed, pressed: true });
  }
  const nos = found.filter((e) => e.pressed).map((e) => e.ed.no);
  if (new Set(nos).size !== nos.length) faults.push("two pressed editions have the same number");
  if (faults.length) throw new Error("The Fog Bell: an edition is not fit to go out:\n  " + faults.join("\n  "));
  return found;
}

/** The pressed editions, newest first. With none, the paper is not in the build. */
export const editions = (dir = paperDir()) => survey(dir).filter((e) => e.pressed).sort((a, b) => b.date.localeCompare(a.date));
/** Whether the paper is public at all in this build. */
export const paperOpen = (dir = paperDir()) => editions(dir).length > 0;
