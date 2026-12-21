// Parses the authorship HTML comments that mark quoted text in Markdown:
//   <!-- quote:<uuid> -->
//   <!-- begin-quote by="…" from="…" --> … <!-- end-quote -->
//   <!-- quote by="…" from="…": text -->
//   <!-- timeline: name -->  (existing marker, recognized so callers can skip it)
// `by` is required and `from` is optional. Attribute values are double-quoted;
// a literal double quote inside a value is written &quot;.

export type Tag =
  | { kind: "ref"; id: string }
  | { kind: "begin"; by: string; from?: string }
  | { kind: "end" }
  | { kind: "line"; by: string; from?: string; text: string }
  | { kind: "timeline"; name: string };

/** A comment that looks like ours but is malformed. The message omits file and line. */
export class TagError extends Error {}

const COMMENT = /^\s*<!--([\s\S]*)-->\s*$/;
// A keyword counts only as a whole word: the grammar follows it with `:`,
// whitespace or the comment's end. `quote-of-the-day` is an ordinary comment.
const OURS = /^(begin-quote|end-quote|quote|timeline)(?=[:\s]|$)/;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TIMELINE_NAME = /^[a-z0-9][a-z0-9-]*$/;
const ATTRIBUTE = /^\s+([A-Za-z][A-Za-z-]*)=(?:"([^"]*)")?/;

/** Reads `name="value"` pairs from the front of `rest`; returns them and what is left. */
const readAttributes = (form: string, rest: string): { by: string; from?: string; rest: string } => {
  const found: Record<string, string> = {};
  for (;;) {
    const match = ATTRIBUTE.exec(rest);
    if (!match) break;
    const [whole, name, value] = match as unknown as [string, string, string | undefined];
    if (name !== "by" && name !== "from") throw new TagError(`<!-- ${form} --> has an unknown attribute \`${name}\`; use by and from`);
    if (value === undefined) throw new TagError(`<!-- ${form} --> attribute \`${name}\` must be in double quotes`);
    if (name in found) throw new TagError(`<!-- ${form} --> repeats the attribute \`${name}\``);
    found[name] = value.replaceAll("&quot;", '"');
    rest = rest.slice(whole.length);
  }
  const by = found.by;
  if (by === undefined || by.trim() === "") throw new TagError(`<!-- ${form} --> needs by="…" naming who said it`);
  if (found.from !== undefined && found.from.trim() === "") throw new TagError(`<!-- ${form} --> has an empty from="…"`);
  return found.from === undefined ? { by, rest } : { by, from: found.from, rest };
};

export const parseTag = (comment: string): Tag | null => {
  const wrapped = COMMENT.exec(comment);
  if (!wrapped) return null;
  const inner = wrapped[1]!.trim();
  const keyword = OURS.exec(inner)?.[1];
  if (!keyword) return null;
  if (inner.includes("--")) throw new TagError("an HTML comment can't contain `--`; write the quote's text without it");

  const afterKeyword = inner.slice(keyword.length);
  switch (keyword) {
    case "timeline": {
      const name = /^:\s*(.*)$/.exec(afterKeyword)?.[1];
      if (name === undefined || !TIMELINE_NAME.test(name)) throw new TagError("a timeline marker must read <!-- timeline: name -->");
      return { kind: "timeline", name };
    }
    case "end-quote":
      if (afterKeyword.trim() !== "") throw new TagError("an end marker must read <!-- end-quote -->");
      return { kind: "end" };
    case "begin-quote": {
      const { by, from, rest } = readAttributes("begin-quote", afterKeyword);
      if (rest.trim() !== "") throw new TagError(`<!-- begin-quote --> has unexpected text \`${rest.trim()}\`; it takes only by and from`);
      return from === undefined ? { kind: "begin", by } : { kind: "begin", by, from };
    }
    default: {
      // `quote`: a reference when a colon follows directly, a one-liner otherwise.
      if (afterKeyword.startsWith(":")) {
        const id = afterKeyword.slice(1).trim();
        if (!ID.test(id)) throw new TagError(`<!-- quote:… --> needs a lowercase UUID, got \`${id}\``);
        return { kind: "ref", id };
      }
      const { by, from, rest } = readAttributes("quote", afterKeyword);
      const text = /^\s*:([\s\S]*)$/.exec(rest)?.[1]?.trim();
      if (text === undefined) throw new TagError('a one-liner must read <!-- quote by="…": text -->');
      if (text === "") throw new TagError("a one-liner quote needs text after the colon");
      return from === undefined ? { kind: "line", by, text } : { kind: "line", by, from, text };
    }
  }
};
