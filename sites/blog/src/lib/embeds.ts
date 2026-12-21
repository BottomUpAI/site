// Embeds: a component placed in a post's prose by a marker on a line of its own.
//
//   <!-- timeline: learning-before-boot-camp -->
//
// puts the timeline view content/timeline/views/learning-before-boot-camp.json
// (at the repository root) at that point. The marker is an HTML comment, so
// the post stays plain Markdown: anywhere else (GitHub, an editor's preview)
// it shows nothing. The post page splits the post's rendered HTML at each
// marker and renders the component between the pieces. A post without a
// marker renders as before.
//
// Only a marker that is a block of its own counts: one inside a paragraph, or
// a misspelled one, fails the build rather than vanishing silently.

export type Part = { html: string } | { timeline: string };

const MARKER = /<!--\s*timeline:\s*([a-z0-9][a-z0-9-]*)\s*-->/g;
const ANY = /<!--\s*timeline\b[\s\S]*?-->/g;

export class EmbedError extends Error {}

/** The post's HTML in pieces, with an embed between each. One piece of HTML
 *  when the post has no marker. */
export function splitEmbeds(html: string, file = "the post"): Part[] {
  const good = [...html.matchAll(MARKER)];
  const all = [...html.matchAll(ANY)];
  if (all.length !== good.length) throw new EmbedError(`${file}: a timeline marker must read <!-- timeline: name -->`);
  const parts: Part[] = [];
  let last = 0;
  for (const match of good) {
    const before = html.slice(last, match.index);
    const after = html.slice(match.index + match[0].length);
    // A block: nothing but whitespace between it and the tags around it.
    if (!/(^|>)\s*$/.test(before) || !/^\s*(<|$)/.test(after) || /<p>\s*$/.test(before))
      throw new EmbedError(`${file}: ${match[0]} must be on a line of its own, with a blank line before and after it`);
    parts.push({ html: before });
    parts.push({ timeline: match[1]! });
    last = match.index + match[0].length;
  }
  parts.push({ html: html.slice(last) });
  return parts.filter((part) => !("html" in part) || part.html.trim() !== "");
}
