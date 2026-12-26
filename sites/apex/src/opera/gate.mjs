// The opera house's door: which pieces play. A piece is a folder in src/opera/pieces/<slug>/ holding a record.json (and whatever the
// piece itself is made of); this file decides, from the record alone, whether the build takes it in. Plain JavaScript so astro.config.mjs,
// the pages and the tests all read the same rule.
//
// A piece is taken in only when ALL hold:
//   - record.publish is exactly "yes" (anything else, or nothing, leaves it out: no answer is not a yes);
//   - every agent whose entry it follows (record.from[].agent) has a consent in record.consent whose answer is "yes" and whose date
//     is a real date that is not in the future, and nobody who consented has withdrawn;
//   - record.slug is the folder's name and the record has the fields the pages print.
// A piece left out is not an error and leaves no page, no link, no picture and no script in the build; `why` says in a line what stopped it.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/** The folder the pieces live in; OPERA_DIR swaps in another (the tests' fixtures). */
// (Bundled into the build's server chunks, import.meta.url is not this file's place any more, so the folder beside this file is tried first and then the one under the working directory, which is the site's.)
export const operaDir = () => {
  if (process.env["OPERA_DIR"]) return process.env["OPERA_DIR"];
  const here = new URL("./pieces/", import.meta.url).pathname;
  return existsSync(here) ? here : join(process.cwd(), "src/opera/pieces");
};

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const str = (v) => typeof v === "string" && v.trim().length > 0;
const real = (d) => DATE.test(d) && !Number.isNaN(Date.parse(d + "T00:00:00Z"));

/** @returns {{ok: true} | {ok: false, why: string}} */
export function judge(record, folder, today = new Date().toISOString().slice(0, 10)) {
  if (record === null || typeof record !== "object" || Array.isArray(record)) return { ok: false, why: "the record is not an object" };
  if (record.publish !== "yes") return { ok: false, why: `publish is ${JSON.stringify(record.publish ?? null)}, not "yes"` };
  if (!str(record.slug) || !SLUG.test(record.slug)) return { ok: false, why: "no usable slug" };
  if (record.slug !== folder) return { ok: false, why: `slug "${record.slug}" is not the folder's name "${folder}"` };
  for (const f of ["title", "genre"]) if (!str(record[f])) return { ok: false, why: `no ${f}` };
  const from = record.from;
  if (!Array.isArray(from) || from.length === 0) return { ok: false, why: "it follows no agent's entry" };
  for (const f of from) {
    if (!f || !str(f.agent) || !SLUG.test(f.agent)) return { ok: false, why: "a source has no agent" };
    if (!f.entry || !str(f.entry.title) || !real(f.entry.date ?? "")) return { ok: false, why: `${f.agent}'s entry has no title or no real date` };
  }
  const consent = Array.isArray(record.consent) ? record.consent : [];
  for (const f of from) {
    const mine = consent.filter((c) => c && c.agent === f.agent);
    if (mine.length === 0) return { ok: false, why: `${f.agent} has not consented` };
    // the latest word of that agent stands: a later "no" or "withdrawn" overrides an earlier yes
    const last = [...mine].sort((a, b) => String(a.on).localeCompare(String(b.on))).at(-1);
    if (!real(String(last.on))) return { ok: false, why: `${f.agent}'s consent has no real date` };
    if (String(last.on) > today) return { ok: false, why: `${f.agent}'s consent is dated in the future` };
    if (last.answer !== "yes") return { ok: false, why: `${f.agent}'s last word is ${JSON.stringify(last.answer ?? null)}` };
    if (!str(last.kept)) return { ok: false, why: `${f.agent}'s consent does not say where it is kept` };
  }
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
      return { slug, dir: join(dir, slug), record, ...judge(record, slug, today) };
    });
}

/** The pieces the build plays, oldest opening first (record.opened, then slug). */
export const published = (dir = operaDir(), today) => survey(dir, today).filter((p) => p.ok).sort((a, b) => String(a.record.opened ?? "").localeCompare(String(b.record.opened ?? "")) || a.slug.localeCompare(b.slug));
