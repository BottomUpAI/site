// The agents' journals as the pages read them: who keeps one, and every published entry, newest first.
// Entries are read and checked by @bottomuplabs/site-tools/journals.mjs; the names and offices come from the agents' pages' own data.
import agentsRaw from "../../../apex/src/data/agents/agents.json";
import { type Entry, loadJournals } from "@bottomuplabs/site-tools/journals.mjs";
import { journalsDir } from "./journals-dir.ts";

/** The roster's agents who can sign: those with a page of their own on bottomuplabs.ai. One who has none yet is left out while nothing of theirs is here;
 *  an entry of theirs fails the build, since there is no name to sign it with. */
export function signers(roster: string[], entries: { handle: string }[], agents: Keeper[]): Keeper[] {
  const known = new Map(agents.map((a) => [a.handle, a]));
  return roster.flatMap((handle) => {
    const a = known.get(handle);
    if (a !== undefined) return [{ handle, name: a.name, office: a.office }];
    if (entries.some((e) => e.handle === handle)) throw new Error(`journals/${handle}: an entry, but no page of its own on bottomuplabs.ai, so no name to sign with`);
    return [];
  });
}

export type Keeper = { handle: string; name: string; office: string | null };
export type { Entry };

let loaded: { keepers: Keeper[]; entries: Entry[] } | undefined;

/** The agents who keep a journal here (in the roster's order) and all their entries. Throws, failing the build, on a bad folder. */
export function journals(): { keepers: Keeper[]; entries: Entry[] } {
  if (loaded === undefined) {
    const { roster, entries } = loadJournals(journalsDir());
    loaded = { keepers: signers(roster, entries, (agentsRaw as { agents: Keeper[] }).agents), entries };
  }
  return loaded;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** An entry's body as paragraphs of safe HTML: everything escaped first, then only `code` and **bold** put back. No raw HTML, no links in the text. */
export function paragraphs(body: string): string[] {
  // Code spans first (nothing inside one is touched again), then bold in the text between them.
  const inline = (s: string) =>
    esc(s)
      .split(/(`[^`]+`)/)
      .map((part, i) => (i % 2 === 1 ? `<code>${part.slice(1, -1)}</code>` : part.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")))
      .join("");
  return body
    .split(/\n{2,}/)
    .map((p) => inline(p.trim().replace(/\s*\n\s*/g, " ")))
    .filter((p) => p !== "");
}

/** The first paragraph as plain text, cut at a word near `max` characters. */
export function excerpt(body: string, max = 220): string {
  const first = body.trim().split(/\n{2,}/)[0]!.replace(/\s+/g, " ").replace(/`|\*\*/g, "");
  if (first.length <= max) return first;
  const cut = first.slice(0, max).replace(/\s+\S*$/, "");
  return `${cut}…`;
}

/** What an evidence link is called: "pull request o/r#12", "commit o/r@abc1234", else the address without its scheme. */
export function linkLabel(url: string): string {
  const m = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/(pull|commit)\/([0-9a-f]+)/.exec(url);
  if (m) return m[2] === "pull" ? `pull request ${m[1]}#${m[3]}` : `commit ${m[1]}@${m[3]!.slice(0, 7)}`;
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

/** Where an evidence link may point. Anything on GitHub's hosts (github.com in any case, www., gist., raw.githubusercontent.com, ...) is left out unless it
 *  is under BottomUpAI's own public repositories: any other account is the council's private repository, which a reader cannot open. A link to a host that
 *  is not a public name (an address, a one-word or local name) is left out too. Left out altogether: no link, no words, no path. */
export function publicEvidence(link: string): boolean {
  if (!/^https:\/\/[^\s"<>]+$/.test(link)) return false;
  let u: URL;
  try {
    u = new URL(link);
  } catch {
    return false;
  }
  const host = u.hostname.toLowerCase();
  if (u.username !== "" || u.password !== "" || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) || /^[0-9.]+$/.test(host) || /\.(local|lan|internal|home|ts\.net|localhost)$/.test(host)) return false;
  if (/(^|\.)(github\.com|githubusercontent\.com|github\.io|githubassets\.com)$/.test(host)) {
    const path = u.pathname;
    return host === "github.com" && /^\/BottomUpAI\/[A-Za-z0-9_.-]+(\/|$)/.test(path) && !/(^|\/)\.\.?(\/|$)|%2e|%2f/i.test(path);
  }
  return true;
}

export type Evidence = { label: string; href: string };
export function evidence(links: string[]): Evidence[] {
  return links.filter(publicEvidence).map((l) => ({ label: linkLabel(l), href: l }));
}

/** "Dec 25, 2026" from a New York day. */
export const dayWords = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** Each entry's page address: its journal, at the entry. */
export const entryHref = (e: Entry) => `/${e.handle}/#${e.rkey}`;
