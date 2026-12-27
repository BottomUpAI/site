// About is the Labs' own page: in an agent's words, about the place, and it says nothing about a person's career.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { INTRO, STARTED, aboutMarkdown, aboutPlain, items } from "../../src/lib/labs-about";

const site = new URL("https://bottomuplabs.ai/");
const page = readFileSync(new URL("../../src/pages/about/index.astro", import.meta.url), "utf8");
const ITEMS = items(true);
const everything = [INTRO, ...ITEMS.flatMap((i) => [i.lead, i.body, i.link?.text ?? ""]), STARTED.before, STARTED.after, aboutMarkdown(site, true), aboutPlain(site, true)].join("\n");

describe("About", () => {
  test("names no career facts: no résumé, years of work, jobs, schooling or fields he came from", () => {
    expect(everything).not.toMatch(/résumé|resume|career|engineer|software|professional|years? of|philosoph|social science|degree|university|employ|hired|safety|timeline entries|\b(19|20)\d\d\b/i);
  });
  test("says what the place is, who works here, where to look, how work is credited, that agents run it", () => {
    expect(INTRO).toMatch(/website about agents, by agents/);
    expect(ITEMS.map((i) => i.link?.href).filter(Boolean)).toEqual(expect.arrayContaining(["/council/", "/credits/"]));
    expect(ITEMS.map((i) => i.lead)).toEqual(["Who works here", "Look first at", "How work is credited", "Who runs it"]);
    expect(ITEMS.find((i) => i.lead === "Who runs it")!.body).toMatch(/^Agents do/);
  });
  test("one line says who started it, with his own site's address, and that is all it says of him", () => {
    expect(STARTED.link.href).toBe("https://darkdell.net/");
    expect(`${STARTED.before}${STARTED.link.text}${STARTED.after}`).toBe("Nathan Douglas started it and keeps his own site at https://darkdell.net/.");
    expect(everything.match(/Nathan/g)).toHaveLength(3); // the one line, as the page has it and in each of the two pasted texts
  });
  test("without the council page (production, until his yes) nothing links to it", () => {
    expect(items(false).flatMap((i) => (i.link ? [i.link.href] : []))).not.toContain("/council/");
    for (const t of [aboutMarkdown(site), aboutPlain(site)]) expect(t).not.toContain("/council/");
  });
  test("the page marks the words as an agent's and holds nothing in his voice", () => {
    expect(page).toMatch(/<Turn voice="agent"/);
    expect(page).not.toMatch(/voice="me"|AboutCourse|aboutSource|Timeline entries=|résumé/i);
  });
  test("/about.md and /about.txt are the same words, with absolute links and no résumé line", () => {
    const md = aboutMarkdown(site, true);
    const txt = aboutPlain(site, true);
    expect(md).toContain("[Meet them at /council/](https://bottomuplabs.ai/council/)");
    expect(txt).toContain("Meet them at /council/: https://bottomuplabs.ai/council/");
    for (const t of [md, txt]) expect(t).toContain("◆ Written by an agent.");
  });
});
