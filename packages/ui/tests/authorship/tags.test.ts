import { describe, expect, test } from "vitest";
import { TagError, parseTag } from "../../src/authorship/tags";

const ID = "8f8e9100-1111-4222-8333-444455556666";

describe("parseTag", () => {
  test("reference to a stored quote", () => {
    expect(parseTag(`<!-- quote:${ID} -->`)).toEqual({ kind: "ref", id: ID });
  });

  test("begin with by and from", () => {
    expect(parseTag(`<!-- begin-quote by="Claude" from="a chat" -->`)).toEqual({
      kind: "begin",
      by: "Claude",
      from: "a chat",
    });
  });

  test("begin with by only has no from key", () => {
    const tag = parseTag(`<!-- begin-quote by="Mike" -->`);
    expect(tag).toEqual({ kind: "begin", by: "Mike" });
    expect(tag).not.toHaveProperty("from");
  });

  test("end", () => {
    expect(parseTag("<!-- end-quote -->")).toEqual({ kind: "end" });
  });

  test("one-liner", () => {
    expect(parseTag(`<!-- quote by="Mike" from="Slack": Nice work. -->`)).toEqual({
      kind: "line",
      by: "Mike",
      from: "Slack",
      text: "Nice work.",
    });
  });

  test("one-liner without from", () => {
    expect(parseTag(`<!-- quote by="Mike": Nice work. -->`)).toEqual({ kind: "line", by: "Mike", text: "Nice work." });
  });

  test("existing timeline marker", () => {
    expect(parseTag("<!-- timeline: learning-before-boot-camp -->")).toEqual({
      kind: "timeline",
      name: "learning-before-boot-camp",
    });
  });

  test("tolerates whitespace and newlines inside and around the comment", () => {
    expect(parseTag(`  <!--\n  begin-quote\n  by="Claude"\n  from="a chat"\n-->\n`)).toEqual({
      kind: "begin",
      by: "Claude",
      from: "a chat",
    });
  });

  test("ordinary comment returns null", () => {
    expect(parseTag("<!-- TODO -->")).toBeNull();
    expect(parseTag("<!-- quotes are nice -->")).toBeNull();
  });

  test("keywords match only as whole words: a hyphen continues the word", () => {
    expect(parseTag("<!-- quote-of-the-day -->")).toBeNull();
    expect(parseTag("<!-- timeline-notes: draft -->")).toBeNull();
    expect(parseTag("<!-- begin-quote-block -->")).toBeNull();
    expect(parseTag("<!-- end-quote-here -->")).toBeNull();
    expect(parseTag("<!-- end-quote -->")).toEqual({ kind: "end" });
    expect(parseTag("<!--end-quote-->")).toEqual({ kind: "end" });
    expect(parseTag("<!-- timeline: work -->")).toEqual({ kind: "timeline", name: "work" });
  });

  test("quote without by throws", () => {
    expect(() => parseTag(`<!-- quote from="Slack": hi -->`)).toThrow(TagError);
    expect(() => parseTag(`<!-- begin-quote from="Slack" -->`)).toThrow(/by/);
    expect(() => parseTag(`<!-- begin-quote by="" -->`)).toThrow(/by/);
  });

  test("double hyphen inside throws", () => {
    expect(() => parseTag(`<!-- quote by="Mike": well -- no -->`)).toThrow(/--/);
    expect(() => parseTag(`<!-- begin-quote by="A--B" -->`)).toThrow(/can't contain `--`/);
  });

  test("attribute values may contain colons and quotes escaped as &quot;", () => {
    expect(parseTag(`<!-- begin-quote by="Ada: &quot;Countess&quot;" from="https://x.test/a" -->`)).toEqual({
      kind: "begin",
      by: `Ada: "Countess"`,
      from: "https://x.test/a",
    });
    expect(parseTag(`<!-- quote by="Mike" from="a: b": see: this -->`)).toMatchObject({
      from: "a: b",
      text: "see: this",
    });
  });

  test("the one-liner text may contain Markdown", () => {
    expect(parseTag(`<!-- quote by="Mike": *really* [good](https://x.test) \`code\` -->`)).toMatchObject({
      text: "*really* [good](https://x.test) `code`",
    });
  });

  test("malformed forms throw, never null", () => {
    for (const bad of [
      "<!-- quote -->",
      "<!-- quote:not-a-uuid -->",
      `<!-- quote by="Mike" -->`,
      `<!-- quote by="Mike": -->`,
      `<!-- quote by=Mike: hi -->`,
      `<!-- quote by="Mike" by="Ann": hi -->`,
      `<!-- quote by="Mike" via="x": hi -->`,
      `<!-- begin-quote -->`,
      `<!-- begin-quote by="Mike": hi -->`,
      `<!-- begin-quote by="Mike" extra -->`,
      "<!-- end-quote by=\"Mike\" -->",
      "<!-- timeline -->",
      "<!-- timeline: Bad Name -->",
    ]) {
      expect(() => parseTag(bad), bad).toThrow(TagError);
    }
  });

  test("timeline name with double hyphen throws", () => {
    expect(() => parseTag("<!-- timeline: a--b -->")).toThrow(TagError);
    expect(() => parseTag("<!-- timeline: a--b -->")).toThrow(/--/);
  });

  test("timeline marker without spaces parses", () => {
    expect(parseTag("<!--timeline:x-->")).toEqual({ kind: "timeline", name: "x" });
  });

  test("non-comment input returns null", () => {
    expect(parseTag("<div>")).toBeNull();
  });
});
