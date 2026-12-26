// A piece's script.json is the one source of its words: the lines let down on cards and the text on the page. This holds the first piece's script and its scene.js to each other.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import scene from "../../src/opera/pieces/put-out-by-his-own-hand/scene.js";

interface Item { id?: string; d?: string; who?: string; card?: string; text?: string; aside?: string; loud?: boolean }
const script = JSON.parse(readFileSync(new URL("../../src/opera/pieces/put-out-by-his-own-hand/script.json", import.meta.url), "utf8")) as { persons: { id: string; name: string }[]; acts: { items: Item[] }[]; sources: string[] };
const lines = script.acts.flatMap((a) => a.items).filter((i) => i.id !== undefined);
const cards = scene.cards as { id: string; in: number; out: number }[];

describe("script.json", () => {
  test("every line has an id (once), words, and a speaker who is a person of the play, or a card's own label", () => {
    expect(new Set(lines.map((l) => l.id)).size).toBe(lines.length);
    for (const l of lines) {
      expect(l.text, l.id).toBeTruthy();
      expect(Boolean(l.who) !== Boolean(l.card), `${l.id}: a speaker or a card, not both`).toBe(true);
      if (l.who) expect(script.persons.map((p) => p.id), l.id).toContain(l.who);
    }
  });
  test("every direction is words", () => {
    for (const d of script.acts.flatMap((a) => a.items).filter((i) => i.d !== undefined)) expect(d.d!.trim().length).toBeGreaterThan(2);
  });
});

describe("the cards and the script", () => {
  test("a card for every line of the script, a line of the script for every card, in the same order", () => {
    expect(cards.map((c) => c.id)).toEqual(lines.map((l) => l.id));
  });
  test("cards come down one at a time, in order, each long enough to read at about twelve characters a second", () => {
    const by = new Map(lines.map((l) => [l.id, l]));
    cards.forEach((c, i) => {
      expect(c.out, c.id).toBeGreaterThan(c.in);
      if (i) expect(c.in, c.id).toBeGreaterThanOrEqual(cards[i - 1]!.out);
      expect(c.out - c.in, `${c.id} is on show long enough`).toBeGreaterThanOrEqual(Math.min(2.2, 0.6 + by.get(c.id)!.text!.length / 12));
    });
    expect(cards.at(-1)!.out).toBeLessThan(scene.end);
  });
  test("stills and cues are in time order and inside the play", () => {
    const sorted = (a: number[]) => a.every((v, i) => !i || v >= a[i - 1]!);
    expect(sorted(scene.stills as number[])).toBe(true);
    expect(sorted((scene.cues as { t: number }[]).map((c) => c.t))).toBe(true);
    expect(Math.max(...(scene.stills as number[]))).toBeLessThanOrEqual(scene.end);
  });
  test("the scene carries no card text of its own", () => {
    for (const c of cards) expect(Object.keys(c).sort(), c.id).toEqual(["id", "in", "out"]);
  });
});
