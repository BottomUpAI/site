// The timeline the blog embeds (a view of content/timeline/, loaded by
// @bottomuplabs/ui/timeline/load) and the embed marker. The schema, loaders
// and date formats are tested in packages/ui/tests/timeline/.
import { describe, expect, test } from "vitest";
import { EmbedError, splitEmbeds } from "../../src/lib/embeds.ts";
import { halfYearGrid, loadView } from "@bottomuplabs/ui/timeline/load";
import { KINDS } from "@bottomuplabs/ui/timeline/schema";

describe("the real view", () => {
  const t = loadView("learning-before-boot-camp");

  test("loads, and every entry names a source and says it in plain text: no links, no first person", () => {
    expect(t.entries.length).toBeGreaterThan(0);
    for (const e of t.entries) {
      const words = [e.title, e.description, ...e.source.flatMap((s) => [s.name, s.detail ?? ""])].join(" ");
      expect(words, e.title).not.toMatch(/https?:\/\/|\]\(/);
      // The entries are the AI's words about him, never written as his.
      // ("Foundations I, II and III" is a course's name, not a pronoun.)
      expect(`${e.title} ${e.description}`, e.title).not.toMatch(/\bI(?:'m|'ve|'d)?\s+(?!and\b)[a-z]|\b(my|me|we|our)\b/i);
      expect(words, e.title).not.toMatch(/—|\bdelve|\bjourney/i);
    }
  });

  test("the note says an AI compiled it and from what", () => {
    expect(t.note).toMatch(/AI agents \(Claude models\)/);
    expect(t.note).toMatch(/repositories/);
  });

  test("the summary counts every entry once: by half-year, or across the year when dated only to a year", () => {
    const { years, rows, totals } = halfYearGrid(t);
    expect(years[0]).toBe(t.eras[0]!.from);
    expect(years.at(-1)).toBe(t.eras.at(-1)!.to);
    expect(totals.reduce((a, b) => a + b, 0)).toBe(t.entries.length);
    let counted = 0;
    for (const row of rows) {
      expect(row.cells).toHaveLength(2 * years.length);
      // yearOnly repeats on both halves of a year; count it once.
      counted += row.cells.reduce((sum, cell, i) => sum + cell.count + (i % 2 === 0 ? cell.yearOnly : 0), 0);
    }
    expect(counted).toBe(t.entries.length);
    expect(rows.map((row) => row.kind)).toEqual(KINDS.filter((kind) => t.entries.some((e) => e.kind === kind)));
  });

  test("starts in 2019", () => {
    expect(t.eras[0]!.from).toBe(2019);
    expect(t.entries.every((e) => e.date.year >= 2019)).toBe(true);
  });
});

describe("embed markers", () => {
  test("a post without one is one piece", () => {
    expect(splitEmbeds("<p>a</p>")).toEqual([{ html: "<p>a</p>" }]);
  });

  test("a marker on its own line splits the post around the timeline", () => {
    expect(splitEmbeds("<p>a</p>\n<!-- timeline: my-name -->\n<p>b</p>")).toEqual([{ html: "<p>a</p>\n" }, { timeline: "my-name" }, { html: "\n<p>b</p>" }]);
    expect(splitEmbeds("<!--timeline:x-->")).toEqual([{ timeline: "x" }]);
  });

  test("other comments are left alone", () => {
    expect(splitEmbeds("<p>a</p><!-- a note -->")).toEqual([{ html: "<p>a</p><!-- a note -->" }]);
  });

  test("a misspelled marker, or one inside a paragraph, fails", () => {
    expect(() => splitEmbeds("<!-- timeline learning -->")).toThrow(EmbedError);
    expect(() => splitEmbeds("<!-- timeline: Bad Name -->")).toThrow(EmbedError);
    expect(() => splitEmbeds("<p>text <!-- timeline: x --> more</p>")).toThrow(/line of its own/);
    expect(() => splitEmbeds("<p><!-- timeline: x --></p>")).toThrow(/line of its own/);
  });
});
