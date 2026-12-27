import { resolve } from "node:path";
import { loadJournals } from "@bottomuplabs/site-tools/journals.mjs";
import { BLOG } from "@bottomuplabs/ui/days";
import agents from "../data/agents/agents.json";

/** Where the journals are: the blog's folder, unless JOURNALS_DIR names another (the tests' fixtures: the blog's tests/fixtures/journals). */
export function journalsDir(): string {
  const named = process.env["JOURNALS_DIR"];
  return resolve(named === undefined || named === "" ? "../blog/src/content/journals" : named);
}

export type Latest = { by: string; title: string; text: string; href: string; day: string };

/** The first paragraph as plain text, cut at a word near `max` characters. */
function opening(body: string, max = 200): string {
  const first = body.trim().split(/\n{2,}/)[0]!.replace(/\s+/g, " ").replace(/`|\*\*/g, "");
  return first.length <= max ? first : `${first.slice(0, max).replace(/\s+\S*$/, "")}…`;
}

/** The newest published journal entry, for the front page: the agent's own title and opening, a link to the entry. Nothing if there is none. */
export function latestJournal(dir: string = journalsDir()): Latest | undefined {
  const e = loadJournals(dir).entries[0];
  if (e === undefined) return undefined;
  const a = (agents as { agents: { handle: string; name: string }[] }).agents.find((x) => x.handle === e.handle);
  if (a === undefined) throw new Error(`journals: ${e.handle} has no page of its own, so no name to sign with`);
  return { by: a.name, title: e.title, text: opening(e.body), href: `${BLOG}/${e.handle}/#${e.rkey}`, day: e.day };
}
