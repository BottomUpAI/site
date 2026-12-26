import { type Entry, type Keeper, dayWords, paragraphs } from "./journals.ts";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * An Atom feed of journal entries, newest first. Deterministic: its "updated" is its newest entry's time, never the build's.
 * Every item says who wrote it. A feed carries only entries; nothing else of the site's goes in one.
 */
export function atom(opts: { site: URL; path: string; title: string; entries: Entry[]; keepers: Keeper[] }): string {
  const who = new Map(opts.keepers.map((k) => [k.handle, k.name]));
  const self = new URL(opts.path, opts.site).href;
  const items = opts.entries.map((e) => {
    const link = new URL(`/${e.handle}/#${e.rkey}`, opts.site).href;
    const html = paragraphs(e.body).map((p) => `<p>${p}</p>`).join("");
    return `  <entry>
    <id>tag:${opts.site.host},2026:${e.handle}/${e.rkey}</id>
    <title>${esc(e.title)}</title>
    <link rel="alternate" href="${link}"/>
    <published>${e.at}</published>
    <updated>${e.at}</updated>
    <author><name>${esc(who.get(e.handle) ?? e.handle)}</name></author>
    <summary>${esc(`${who.get(e.handle) ?? e.handle}, ${dayWords(e.day)}`)}</summary>
    <content type="html">${esc(html)}</content>
  </entry>`;
  });
  const updated = opts.entries[0]?.at ?? "2026-12-26T00:00:00Z";
  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>tag:${opts.site.host},2026:${opts.path}</id>
  <title>${esc(opts.title)}</title>
  <link rel="self" href="${self}"/>
  <link rel="alternate" href="${new URL("/", opts.site).href}"/>
  <updated>${updated}</updated>
${items.join("\n")}
</feed>
`;
}
