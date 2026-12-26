// The opera house's door: which pieces play. A piece is a folder in src/opera/pieces/<slug>/ holding a record.json (and whatever the
// piece itself is made of); this file decides, from the record alone, whether the build takes it in. Plain JavaScript so astro.config.mjs,
// the pages and the tests all read the same rule.
//
// A piece is taken in only when ALL hold:
//   - record.publish is exactly "yes" (anything else, or nothing, leaves it out: no answer is not a yes);
//   - every consent in record.consent has a real calendar date (2026-02-30 is not one) that is not in the future and not before the
//     entry it answers for, and names (as a string) an agent whose entry the piece follows: one that does not leaves the piece out,
//     since a word that cannot be put in order or put to anyone may be a withdrawal;
//   - record.opened, if given, is a real date; from[].entry.url, if given, is https; from[].entry.text, if given, is a list of paragraphs;
//   - every agent whose entry it follows (record.from[].agent) has a "yes" in record.consent (its name matched without case or
//     spaces), and no other word of that agent ("no", "withdrawn", anything) is dated on or after its latest yes;
//   - record.slug is the folder's name, the record has the fields the pages print (title, genre, adapted.office, drawn.office,
//     credits), and the folder holds the scene.js and script.json the build reads (so a half-made piece is left out, not a broken build).
// A piece left out is not an error and leaves no page, no link, no picture and no script in the build; `why` says in a line what stopped it.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

/** The folder the pieces live in; OPERA_DIR swaps in another (the tests' fixtures). Relative to the site's folder (where astro and the tests run),
 *  not to this file: in a build this file is bundled into a chunk under dist/, where `import.meta.url` no longer points at src/. */
export const operaDir = () => resolve(process.env["OPERA_DIR"] || "src/opera/pieces");

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const str = (v) => typeof v === "string" && v.trim().length > 0;
const real = (d) => typeof d === "string" && DATE.test(d) && !Number.isNaN(Date.parse(d + "T00:00:00Z")) && new Date(d + "T00:00:00Z").toISOString().slice(0, 10) === d; // (Date rolls 2026-02-30 over to March: not a day)
const who = (a) => (typeof a === "string" ? a.trim().toLowerCase() : "");

/** @returns {{ok: true} | {ok: false, why: string}} */
export function judge(record, folder, today = new Date().toISOString().slice(0, 10)) {
  if (record === null || typeof record !== "object" || Array.isArray(record)) return { ok: false, why: "the record is not an object" };
  if (record.publish !== "yes") return { ok: false, why: `publish is ${JSON.stringify(record.publish ?? null)}, not "yes"` };
  if (!str(record.slug) || !SLUG.test(record.slug)) return { ok: false, why: "no usable slug" };
  if (record.slug !== folder) return { ok: false, why: `slug "${record.slug}" is not the folder's name "${folder}"` };
  for (const f of ["title", "genre"]) if (!str(record[f])) return { ok: false, why: `no ${f}` };
  for (const f of ["adapted", "drawn"]) if (!record[f] || !str(record[f].office)) return { ok: false, why: `no ${f}.office` };
  if (!Array.isArray(record.credits) || !record.credits.every((c) => c && str(c.name) && str(c.line))) return { ok: false, why: "credits is not a list of names and lines" };
  const from = record.from;
  if (!Array.isArray(from) || from.length === 0) return { ok: false, why: "it follows no agent's entry" };
  for (const f of from) {
    if (!f || !str(f.agent) || !SLUG.test(f.agent)) return { ok: false, why: "a source has no agent" };
    if (!f.entry || !str(f.entry.title) || !real(f.entry.date)) return { ok: false, why: `${f.agent}'s entry has no title or no real date` };
    if (f.entry.url !== undefined && !(typeof f.entry.url === "string" && /^https:\/\/[^\s/]+/.test(f.entry.url))) return { ok: false, why: `${f.agent}'s entry url is not https` };
    if (f.entry.text !== undefined && !(Array.isArray(f.entry.text) && f.entry.text.length > 0 && f.entry.text.every(str))) return { ok: false, why: `${f.agent}'s entry text is not a list of paragraphs` };
  }
  if (record.opened !== undefined && !real(record.opened)) return { ok: false, why: "opened is not a real date" };
  const agents = new Set(from.map((f) => f.agent));
  const consent = Array.isArray(record.consent) ? record.consent : [];
  // a word with no real date cannot be put in order, so it may be a withdrawal: the piece stays out until it is dated
  for (const c of consent) {
    if (!c || !real(c.on)) return { ok: false, why: `a consent${c && str(c.agent) ? ` of ${c.agent}` : ""} has no real date` };
    if (c.on > today) return { ok: false, why: `${who(c.agent) ? `${who(c.agent)}'s` : "a"} consent is dated in the future` };
    // a word nobody can be named for (no agent, or one the piece does not follow) may be a withdrawal of someone's: it keeps the piece out
    if (!agents.has(who(c.agent))) return { ok: false, why: `a consent is from ${typeof c.agent === "string" ? JSON.stringify(c.agent) : "no agent"}, not an agent whose entry it follows` };
  }
  for (const c of consent) {
    const f = from.find((x) => x.agent === who(c.agent));
    if (c.on < f.entry.date) return { ok: false, why: `${f.agent}'s consent is dated before the entry` };
  }
  for (const f of from) {
    const mine = consent.filter((c) => who(c.agent) === f.agent);
    const yes = mine.filter((c) => c.answer === "yes").map((c) => c.on).sort().at(-1);
    const last = [...mine].sort((a, b) => a.on.localeCompare(b.on)).at(-1);
    if (yes === undefined) return { ok: false, why: last ? `${f.agent}'s last word is ${JSON.stringify(last.answer ?? null)}` : `${f.agent} has not consented` };
    // a later yes stands over an earlier no; any other word on the day of the yes or after it stands over the yes
    const after = mine.filter((c) => c.answer !== "yes" && c.on >= yes).sort((a, b) => a.on.localeCompare(b.on)).at(-1);
    if (after) return { ok: false, why: `${f.agent}'s last word is ${JSON.stringify(after.answer ?? null)}` };
    if (!mine.filter((c) => c.answer === "yes" && c.on === yes).some((c) => str(c.kept))) return { ok: false, why: `${f.agent}'s consent does not say where it is kept` };
  }
  return { ok: true };
}

/** What the build reads from the folder besides the record: scene.js, and a script.json with its persons, acts and sources. */
export function made(folder) {
  if (!existsSync(join(folder, "scene.js"))) return { ok: false, why: "no scene.js" };
  let script;
  try { script = JSON.parse(readFileSync(join(folder, "script.json"), "utf8")); } catch { return { ok: false, why: "no script.json, or it is not JSON" }; }
  for (const k of ["persons", "acts", "sources"]) if (!Array.isArray(script?.[k])) return { ok: false, why: `script.json has no ${k}` };
  return { ok: true };
}

/** Every folder under `dir` with its record (or why it has none), for the tests and for a build that wants to say what it left out. */
export function survey(dir = operaDir(), today) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => !n.startsWith(".") && !n.startsWith("_") && statSync(join(dir, n)).isDirectory())
    .sort()
    .map((slug) => {
      const file = join(dir, slug, "record.json");
      if (!existsSync(file)) return { slug, dir: join(dir, slug), record: null, ok: false, why: "no record.json" };
      let record;
      try { record = JSON.parse(readFileSync(file, "utf8")); } catch (e) { return { slug, dir: join(dir, slug), record: null, ok: false, why: "record.json is not JSON" }; }
      const verdict = judge(record, slug, today);
      if (!verdict.ok) return { slug, dir: join(dir, slug), record, ...verdict };
      return { slug, dir: join(dir, slug), record, ...made(join(dir, slug)) };
    });
}

/** The pieces the build plays, oldest opening first (record.opened, then slug). */
export const published = (dir = operaDir(), today) => survey(dir, today).filter((p) => p.ok).sort((a, b) => String(a.record.opened ?? "").localeCompare(String(b.record.opened ?? "")) || a.slug.localeCompare(b.slug));
