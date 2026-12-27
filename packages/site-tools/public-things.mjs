// The list of public things: `content/public-things.json`, read and checked here.
//
// One file lists everything of ours that is public and meant to be found: the
// pages of bottomuplabs.ai, its other sites, each agent's page, Akmon's
// finished builds, our other public sites and our public code. Two things read
// it: the /builds/ page (the entries of kind "build") and the link check
// (check-public-things.mjs), which fails when an entry cannot be reached from
// home by links, or an address is dead.
//
// Entries of kind "build" with `"source": "builds"` belong to the sync tool
// (tools/builds/sync.mjs): it adds a finished build's entry, refreshes it, and
// removes it when the build is gone. Everything else is edited by hand.
//
// Plain JavaScript so a Node script and Astro can both import it.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { editions } from "../../sites/apex/src/paper/gate.mjs";

export const KINDS = ["page", "site", "agent", "build", "code"];
export const BY = ["nathan", "agent"];
/** The longest a held entry may stay held, in days from `since`. */
export const MAX_HELD_DAYS = 14;
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** A real calendar day written YYYY-MM-DD (2026-02-31 is not one). */
const isDay = (v) => DATE.test(String(v)) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

/** @typedef {{ reason: string, since: string, until: string }} Held
 *  @typedef {{ id: string, kind: string, name: string, url: string, by: "nathan"|"agent", line?: string, short?: string, picture?: string, app?: boolean, built?: string, source?: "builds", held?: Held }} Thing */

const isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v) => typeof v === "string" && v.trim() !== "";

/** The problems with a parsed file, one sentence each; an empty list means it is sound. */
export function problems(data) {
  const out = [];
  if (!isObj(data) || data.version !== 1 || !Array.isArray(data.things)) return ["the file must be {\"version\": 1, \"things\": [...]}"];
  const ids = new Set();
  const urls = new Set();
  data.things.forEach((t, i) => {
    const at = isObj(t) && isStr(t.id) ? `entry "${t.id}"` : `entry ${i}`;
    if (!isObj(t)) return void out.push(`${at}: not an object`);
    const known = ["id", "kind", "name", "url", "by", "line", "short", "picture", "app", "built", "source", "held"];
    for (const key of Object.keys(t)) if (!known.includes(key)) out.push(`${at}: unknown field "${key}"`);
    if (!isStr(t.id) || !ID.test(t.id)) out.push(`${at}: id must be lowercase words joined by hyphens`);
    else if (ids.has(t.id)) out.push(`${at}: id used twice`);
    else ids.add(t.id);
    if (!KINDS.includes(t.kind)) out.push(`${at}: kind must be one of ${KINDS.join(", ")}`);
    if (!isStr(t.name)) out.push(`${at}: name is missing`);
    if (!BY.includes(t.by)) out.push(`${at}: by must be "nathan" or "agent"`);
    let url;
    try {
      url = new URL(String(t.url));
    } catch {
      out.push(`${at}: url is not an address`);
    }
    if (url) {
      if (url.protocol !== "https:") out.push(`${at}: url must be https`);
      if (url.hash || url.search || url.username || url.password) out.push(`${at}: url has a fragment, query or login: list the page itself`);
      if (url.href !== t.url) out.push(`${at}: url must be written as ${url.href}`);
      if (urls.has(url.href)) out.push(`${at}: url listed twice`);
      urls.add(url.href);
    }
    if (t.line !== undefined && (!isStr(t.line) || t.line.length > 200 || /[\r\n]/.test(t.line))) out.push(`${at}: line must be one line of at most 200 characters`);
    // the name the /builds/ wall hangs it by, one line of at most three words where the name is longer (the name stays whole in the tooltip)
    if (t.short !== undefined && (!isStr(t.short) || t.short.trim().length > 24 || t.short.trim().split(/\s+/).length > 3 || /[\r\n]/.test(t.short))) out.push(`${at}: short must be one line of at most 24 characters and three words`);
    if (t.kind === "build") {
      if (!isStr(t.line)) out.push(`${at}: a build needs its one line`);
      if (!isStr(t.picture) || !/^\/builds\/[a-z0-9-]+\.jpg$/.test(t.picture)) out.push(`${at}: a build's picture must be /builds/<name>.jpg`);
      if (t.by !== "agent") out.push(`${at}: a build is agent work (by "agent")`);
      if (!isDay(t.built)) out.push(`${at}: a build needs "built": YYYY-MM-DD`);
    } else {
      for (const k of ["picture", "app", "built"]) if (t[k] !== undefined) out.push(`${at}: "${k}" is for builds`);
    }
    if (t.source !== undefined && (t.source !== "builds" || t.kind !== "build")) out.push(`${at}: source is only "builds", on a build`);
    if (t.app !== undefined && typeof t.app !== "boolean") out.push(`${at}: app must be true or false`);
    if (t.held !== undefined) {
      const h = t.held;
      if (!isObj(h) || !isStr(h.reason) || !isDay(h.since) || !isDay(h.until)) out.push(`${at}: held needs reason, since and until (YYYY-MM-DD)`);
      else {
        const days = (Date.parse(h.until) - Date.parse(h.since)) / 86_400_000;
        if (!(days >= 0 && days <= MAX_HELD_DAYS)) out.push(`${at}: held may last at most ${MAX_HELD_DAYS} days from since`);
      }
    }
  });
  return out;
}

/** Reads and checks the file; throws, listing every problem, if it is not sound. @returns {Thing[]} */
export function loadPublicThings(path) {
  let data;
  try {
    data = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(`${path}: ${error instanceof Error ? error.message : error}`);
  }
  const found = problems(data);
  if (found.length > 0) throw new Error(`${path}:\n  ${found.join("\n  ")}`);
  const all = [...data.things, ...paperThings(path)];
  const clash = problems({ ...data, things: all });
  if (clash.length > 0) throw new Error(`${path} with the paper's pages:\n  ${clash.join("\n  ")}`);
  return all;
}

/** The Fog Bell's entries come from the pressed editions in the apex's src/paper/editions, not from the file: with none pressed the paper is not in the
 *  build, so a fixed entry would point at nothing. The editions are looked for beside the file (../sites/apex/src/paper from content/), or in PAPER_DIR. */
export function paperThings(path) {
  const all = editions(process.env["PAPER_DIR"] || join(dirname(path), "..", "sites", "apex", "src", "paper"));
  if (all.length === 0) return [];
  const page = (id, name, url) => ({ id, kind: "page", name, url: `https://bottomuplabs.ai${url}`, by: "agent" });
  // the dated addresses are linked from the back numbers' page, which exists from the second edition
  return [page("paper", "The Fog Bell", "/paper/"), ...(all.length > 1 ? [page("paper-back", "The Fog Bell, back numbers", "/paper/back/"), ...all.map(({ ed, date }) => page(`paper-${date}`, `The Fog Bell, No. ${ed.no}`, `/paper/${date}/`))] : [])];
}

/** The entries of kind "build", in the order the file has them. */
export const builds = (things) => things.filter((t) => t.kind === "build");
