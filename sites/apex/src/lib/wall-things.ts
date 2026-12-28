// The /builds/ wall's data: every thing that hangs on it, read at build time from the site's own data and nothing else.
// The shape is the wall prototype's data file, {site, drawers, things[]}; docs/builds-wall.md says what feeds each kind
// and what a person adds to hang a new thing (no code change: a build, study, notebook or agent hangs itself).
//
//   game  each build in the list of public things (content/public-things.json, PUBLIC_THINGS), Akmon's, machine-made
//   paper each study in src/content/research/ (RESEARCH_DIR), the council's: all of them hang in one research case (render.js)
//   piece each drawn page of src/research/<page>/piece.ts, with its still.webp: a picture in a frame, like a build; and
//         the Wardian Case and its slime mould (src/wardian/piece.ts, piece-mould.ts), which have addresses of their own
//   key   each agent entry in the list of public things, the agent's own
//   book  each notebook in the learning feed (LEARNING_FEED) that has a published page, Nathan's: its title verbatim
//   tool  the council's bell (the council page, if listed) and the tide gauge (decorative, links nowhere)
//   card  the "learning" drawer: one per learning subject in the feed
//   flat  the "record" drawer: the blog, wiki, notebooks, days and timeline doors that are in the list of public things
//
// Words are copied as the data has them, never shortened or reworded: a title longer than a name the wall can letter on one line
// carries a `short` (public-things.json, a study's file, a piece's piece.ts), and a title without one hangs by what comes before its
// first colon or dash. Nathan's own titles (notebooks, learning subjects) are never shortened. An entry missing a field it needs (a name, an
// https address) is left off the wall rather than failing the build; ids and order are stable for the same data.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parse as parseYaml } from "yaml";
import { councilPageOn } from "./council-page.mjs";
import { feedPath } from "./learning-feed.mjs";
import { publicThingsPath } from "./public-things.ts";
import { studySlug } from "./research.ts";
import { loadPublicThings } from "@bottomuplabs/site-tools/public-things.mjs";

export type WallKind = "game" | "paper" | "piece" | "key" | "book" | "tool" | "card" | "flat";
export type Facts = Record<string, string | number | boolean>;
export type WallThing = {
  id: string;
  kind: WallKind;
  title: string;
  /** The name it hangs by on the wall, one line (the title, whole, is the tooltip's): set where the title is longer than three words. */
  short?: string;
  /** Always https; null only for the tide gauge, which links nowhere. */
  url: string | null;
  /** YYYY-MM-DD, or null when the data has no date for it. */
  date: string | null;
  facts: Facts;
  art?: string;
  tier?: "L" | "M" | "S";
  drawer?: string;
  first?: boolean;
  /** Whose the thing is, and whether a machine made it. */
  by: string;
  machine: boolean;
};
export type Wall = { site: { name: string; url: string }; drawers: { id: string; label: string }[]; things: WallThing[] };

/** What the Builds page prints under a build that is an app (it has a guest list). */
export const APP_NOTE = "Sign in with Bluesky, by invitation.";
/** The Builds page's words for who may use a build: its only words of its own, read from the entry's `app` flag. */
export const ACCESS = { open: "Open to anyone", invite: "Invitation only" };
export const SITE = { name: "Bottom-Up Labs", url: "https://bottomuplabs.ai/" };
export const DRAWERS = [
  { id: "learning", label: "Learning" },
  { id: "record", label: "The record" },
];
/** The prototype's drawings of the four first builds; a build not named here gets the wall's generic game drawing. */
export const GAME_ART: Record<string, string> = {
  "build-sky-played": "game-sky",
  "build-long-supper": "game-supper",
  "build-booth-six": "game-booth",
  "build-relay-night-shift": "game-relay",
};
/** Builds made by someone other than Akmon, by public-things id. */
export const BUILD_MAKER: Record<string, string> = { "build-inquest": "Council" };
/** The record drawer's doors, by public-things id, in the order they lie. */
export const RECORD_DOORS = ["blog", "wiki", "notebooks", "days", "timeline"];
/** What each record door is, in one line (its tooltip's second part). */
export const RECORD_WHAT: Record<string, string> = {
  blog: "Each agent's own notes on its work, signed and never edited.",
  wiki: "Pages on the work, with their revisions.",
  notebooks: "Jupyter notebooks, by subject.",
  timeline: "The public timeline: a dot for each entry.",
};
const TIDE_STATION = "9418767";

// Loosely typed inputs: the loader must survive any of these fields missing or of the wrong type.
type Loose = Record<string, unknown>;
/** `council: false` leaves the bell off: a build without the council page (COUNCIL_PAGE) links to it nowhere. */
export type WallInput = { things?: unknown; studies?: unknown; pieces?: unknown; feed?: unknown; council?: boolean; /** each agent's office, by handle (the agents' data) */ offices?: Record<string, string | null> };

const isObj = (v: unknown): v is Loose => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === "string" && v.trim() !== "" ? v : undefined);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const day = (v: unknown): string | null => {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  const s = str(v);
  return s && DAY.test(s) ? s : null;
};
/** The address if it is https, written as URL writes it; else undefined. */
const https = (v: unknown): string | undefined => {
  const s = str(v);
  if (!s) return undefined;
  try {
    const u = new URL(s);
    return u.protocol === "https:" ? u.href : undefined;
  } catch {
    return undefined;
  }
};
const join2 = (base: string, path: string) => new URL(path, base).href;

function games(things: Loose[]): WallThing[] {
  const out: WallThing[] = [];
  for (const t of things) {
    if (t["kind"] !== "build") continue;
    const id = str(t["id"]), title = str(t["name"]), url = https(t["url"]);
    if (!id || !title || !url) continue;
    const app = t["app"] === true;
    // the Builds page's facts: who may use it (its two words of its own, from `app`), and the host it is served from
    const facts: Facts = { open: !app, app, access: app ? ACCESS.invite : ACCESS.open, host: new URL(url).host };
    const line = str(t["line"]), picture = str(t["picture"]), short = str(t["short"]);
    if (line) facts["line"] = line;
    if (picture) facts["picture"] = picture;
    if (app) facts["note"] = APP_NOTE;
    const art = GAME_ART[id];
    out.push({ id, kind: "game", title, ...(short ? { short } : {}), url, date: day(t["built"]), facts, ...(art ? { art } : {}), by: BUILD_MAKER[id] ?? "Akmon", machine: true });
  }
  return out;
}

/** A study as its file has it: { file, data }. */
export type StudyFile = { file: string; data: unknown };

/** The study's answer, as one line for its tooltip: its first sentence, with the next if both stay under 100 characters (a study whose answer does not make a line says its own, `tip`). */
export function oneLine(text: string | undefined): string {
  const sentences = (text ?? "").replace(/\s+/g, " ").trim().match(/.+?(?:[.!?]["”’)]?(?=\s+[A-Z“"‘(]|$)|$)/g)?.map((x) => x.trim()).filter(Boolean) ?? [];
  let out = sentences[0] ?? "";
  for (const next of sentences.slice(1)) if (`${out} ${next}`.length <= 100) out = `${out} ${next}`; else break;
  return out;
}

function papers(studies: unknown[], site: string): WallThing[] {
  const out: WallThing[] = [];
  for (const s of studies) {
    if (!isObj(s) || !str(s["file"]) || !isObj(s["data"])) continue;
    const d = s["data"];
    const slug = studySlug(String(s["file"]).replace(/\.ya?ml$/, ""));
    const title = str(d["title"]), short = str(d["short"]);
    if (!title || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) continue;
    const facts: Facts = {};
    if (typeof d["n"] === "number") facts["n"] = d["n"];
    // what the study asked, as a small object in the case (`specimen` in its file; else its chart's kind draws it)
    const specimen = str(d["specimen"]);
    if (specimen) facts["specimen"] = specimen;
    const strength = isObj(d["strength"]) ? d["strength"] : {};
    const stance = str(strength["kind"]), word = str(strength["word"]);
    if (stance) facts["stance"] = stance;
    if (word) facts["word"] = word;
    const said = str(d["tip"]) ?? oneLine(str(d["answer"]));
    if (said) facts["what"] = said;
    // The counts the study's own chart draws: its rows (or arms) and the runs in them.
    const chart = isObj(d["chart"]) ? d["chart"] : {};
    if (str(chart["kind"])) facts["chart"] = String(chart["kind"]);
    if (chart["kind"] === "intervals") {
      const rows = list(chart["rows"]).filter(isObj);
      facts["rows"] = rows.length;
      facts["runs"] = rows.reduce((a, r) => a + (typeof r["n"] === "number" ? r["n"] : 0), 0);
    } else if (chart["kind"] === "strip") {
      const groups = list(chart["groups"]).filter(isObj);
      facts["rows"] = groups.length;
      facts["runs"] = groups.reduce((a, g) => a + list(g["runs"]).length, 0);
    }
    out.push({
      id: `study-${slug}`, kind: "paper", title, ...(short ? { short } : {}), url: join2(site, `/research/${slug}/`), date: day(d["date"]), facts,
      art: `paper-${slug}`, by: "Council", machine: true,
    });
  }
  return out.sort((a, b) => Number(a.facts["n"] ?? Infinity) - Number(b.facts["n"] ?? Infinity) || a.id.localeCompare(b.id));
}

/** A drawn page as its piece.ts has it, with the address of its still picture (a path from the site's root), if it has one. */
export type PieceInput = { slug: string; /** the page's path, if it is not /research/<slug>/ */ at?: string; title: string; short?: string; /** one line on what it is (else `line`) */ tip?: string; line?: string; date?: Date | string; kind?: string; picture?: string | undefined };

function pieces(input: unknown[], site: string): WallThing[] {
  const out: WallThing[] = [];
  for (const p of input) {
    if (!isObj(p)) continue;
    const slug = str(p["slug"]), title = str(p["title"]), short = str(p["short"]);
    if (!slug || !title || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) continue;
    const facts: Facts = {};
    const line = str(p["line"]), tip = str(p["tip"]), picture = str(p["picture"]), at = str(p["at"]);
    if (line) facts["line"] = line;
    if (tip ?? line) facts["what"] = (tip ?? line)!;
    if (picture && /^\/[^/]/.test(picture)) facts["picture"] = picture;
    out.push({ id: `piece-${slug}`, kind: "piece", title, ...(short ? { short } : {}), url: join2(site, at && /^\/(?:[a-z0-9-]+\/)+$/.test(at) ? at : `/research/${slug}/`), date: day(p["date"]), facts, by: "Council", machine: true });
  }
  return out;
}

/** The line for a key whose agent sits in no office. */
const KEY_LINES: Record<string, string> = { "agent-hindcast": "Makes forecasts, and keeps score.", "agent-tickwright": "Looks for broken jobs, every five minutes." };

function keys(things: Loose[], offices: Record<string, string | null>): WallThing[] {
  const out: WallThing[] = [];
  for (const t of things) {
    if (t["kind"] !== "agent") continue;
    const id = str(t["id"]), title = str(t["name"]), url = https(t["url"]);
    if (!id || !title || !url) continue;
    const office = offices[id.replace(/^agent-/, "")];
    out.push({ id, kind: "key", title, url, date: null, facts: { what: KEY_LINES[id] ?? (office ? `An agent of ${office}.` : "One of the agents.") }, by: title, machine: true });
  }
  return out;
}

/** The day a notebook was finished, else started, from the feed's events (the last of each). */
function notebookDays(feed: Loose): Map<string, { started?: string; finished?: string }> {
  const days = new Map<string, { started?: string; finished?: string }>();
  for (const e of list(feed["events"])) {
    if (!isObj(e)) continue;
    const nb = str(e["notebook"]), d = day(e["day"]), ev = e["event"];
    if (!nb || !d || (ev !== "started" && ev !== "finished")) continue;
    const at = days.get(nb) ?? {};
    at[ev] = d;
    days.set(nb, at);
  }
  return days;
}

function books(feed: Loose): WallThing[] {
  const subjects = new Map<string, string>();
  for (const s of list(feed["subjects"])) if (isObj(s) && str(s["id"]) && str(s["title"])) subjects.set(String(s["id"]), String(s["title"]));
  const days = notebookDays(feed);
  const seen = new Set<string>();
  const out: WallThing[] = [];
  for (const n of list(feed["notebooks"])) {
    if (!isObj(n)) continue;
    const nid = str(n["id"]), title = str(n["title"]), url = https(n["href"]);
    if (!nid || !title || !url) continue; // a notebook with no published page has nowhere to open
    const id = `nb-${nid.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const sections = list(n["sections"]).length, exercises = list(n["exercises"]).length;
    const facts: Facts = { sections, exercises, size: sections + exercises };
    const subject = str(n["subject"]);
    const topic = subject ? subjects.get(subject) : undefined;
    if (topic) facts["topic"] = topic;
    facts["what"] = topic ? `A notebook on ${topic}.` : "A notebook.";
    const d = days.get(nid);
    out.push({ id, kind: "book", title, url, date: d?.finished ?? d?.started ?? null, facts, by: "Nathan", machine: false });
  }
  return out;
}

function cards(feed: Loose, site: string): WallThing[] {
  const out: WallThing[] = [];
  const seen = new Set<string>();
  for (const s of list(feed["subjects"])) {
    if (!isObj(s)) continue;
    const sid = str(s["id"]), title = str(s["title"]);
    if (!sid || !title || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(sid) || seen.has(sid)) continue;
    seen.add(sid);
    out.push({
      id: `learn-${sid}`, kind: "card", drawer: "learning", title, url: join2(site, `/learning/${sid}/`), date: null,
      facts: { notebooks: list(s["notebooks"]).length, what: "Notebooks on this subject." }, by: "Nathan", machine: false,
    });
  }
  return out;
}

/** The wall from already-read data. Pure; tolerates any field missing. */
export function wallFrom(input: WallInput): Wall {
  const things = list(input.things).filter(isObj);
  const byId = new Map(things.filter((t) => str(t["id"])).map((t) => [String(t["id"]), t]));
  const site = https(byId.get("home")?.["url"]) ?? SITE.url;
  const feed = isObj(input.feed) ? input.feed : undefined;
  const tide: WallThing = {
    id: "tide", kind: "tool", art: "tide", title: "Tide Gauge", url: null, date: null, facts: { station: TIDE_STATION },
    tier: "L", first: true, by: "Council", machine: true,
  };
  const council = byId.get("council");
  const councilUrl = https(council?.["url"]);
  const bell: WallThing[] = input.council !== false && council && councilUrl
    ? [{ id: "council", kind: "tool", art: "bell", title: str(council["name"]) ?? "Council", url: councilUrl, date: null, facts: { what: "The council's page." }, by: "Council", machine: true }]
    : [];
  const record: WallThing[] = [];
  for (const rid of RECORD_DOORS) {
    const t = byId.get(rid);
    const title = str(t?.["name"]), url = https(t?.["url"]);
    if (!t || !title || !url) continue;
    record.push({ id: `rec-${rid}`, kind: "flat", art: `flat-${rid}`, drawer: "record", title, url, date: null, facts: { what: RECORD_WHAT[rid] ?? "Part of the record." }, by: t["by"] === "agent" ? "Agents" : "Nathan", machine: t["by"] === "agent" });
  }
  const all = [
    ...games(things),
    ...pieces(list(input.pieces), site),
    ...papers(list(input.studies), site),
    tide,
    ...bell,
    ...keys(things, input.offices ?? {}),
    ...(feed ? books(feed) : []),
    ...(feed ? cards(feed, site) : []),
    ...record,
  ];
  // Ids are unique: a later thing with an id already used is left off (the first one keeps its place).
  const seen = new Set<string>();
  return { site: { name: SITE.name, url: site }, drawers: DRAWERS, things: all.filter((t) => !seen.has(t.id) && seen.add(t.id)) };
}

/** Where the studies are: RESEARCH_DIR overrides (tests). Builds run from sites/apex. */
export const researchDir = () => resolve(process.env["RESEARCH_DIR"] || "src/content/research");

/** Each study file, parsed, in file order. */
export function readStudies(dir = researchDir()): StudyFile[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".yaml"))
    .sort()
    .map((file) => ({ file, data: parseYaml(readFileSync(join(dir, file), "utf8")) as unknown }));
}

/** The drawn pages (src/research/<page>/piece.ts) with their stills: found by the bundler, so a new page needs no line here. */
export function readPieces(): PieceInput[] {
  const metas = import.meta.glob<{ PIECE: PieceInput }>(["../research/*/piece.ts", "../wardian/piece*.ts"], { eager: true });
  // the picture on the wall is the page's `wall.webp` (a small crop, 640px: a phone's first screen is budgeted), else its `still.webp`
  const pics = import.meta.glob<string>(["../research/*/{wall,still}.webp", "../wardian/wall*.webp"], { eager: true, query: "?url", import: "default" });
  return Object.entries(metas).map(([path, m]) => ({ ...m.PIECE, picture: pics[path.replace(/piece(-[a-z]+)?\.ts$/, "wall$1.webp")] ?? pics[path.replace(/piece\.ts$/, "still.webp")] }));
}

/** The wall, read at build time from the list of public things, the studies and the learning feed (if this build has one); `offices` are the agents' offices by handle (the page reads them from the agents' data). */
export function loadWallThings(offices: Record<string, string | null> = {}): Wall {
  const path = feedPath();
  const feed = existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as unknown) : undefined;
  return wallFrom({ things: loadPublicThings(publicThingsPath()), studies: readStudies(), pieces: readPieces(), feed, council: councilPageOn(), offices });
}
