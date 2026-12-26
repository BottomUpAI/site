// A piece's script.json is the one source of its words: the lines let down on cards and the text on the page. This holds the first piece's script and its scene.js to each other.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import scene from "../../src/opera/pieces/put-out-by-his-own-hand/scene.js";
import { readFor } from "../../src/opera/pieces/put-out-by-his-own-hand/snuffer.js";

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

test("the Doubter's nod closes Act II, as in the entry's play (PIECE-B-snuffer.md), and the Tag opens on the cabins folding", () => {
  const act2 = script.acts.find((a) => (a as { title?: string }).title === "Act II")!, tag = script.acts.find((a) => (a as { title?: string }).title === "The Tag")!;
  expect(act2.items.at(-1)!.d).toBe("The Doubter nods, once, as at a bad fish.");
  expect(tag.items[0]!.d).toMatch(/^The cabins fold flat/);
});

describe("the cards and the script", () => {
  test("a card for every line of the script, a line of the script for every card, in the same order", () => {
    expect(cards.map((c) => c.id)).toEqual(lines.map((l) => l.id));
  });
  test("cards come down one at a time, in order, the next after the last is up, each on show as long as the scene's own rule (readFor) asks for its words", () => {
    const by = new Map(lines.map((l) => [l.id, l]));
    cards.forEach((c, i) => {
      expect(c.out, c.id).toBeGreaterThan(c.in);
      if (i) expect(c.in, `${c.id} waits for the last card to go up`).toBeGreaterThanOrEqual(cards[i - 1]!.out + 0.45 - 1e-9);
      expect(c.out - c.in, `${c.id} is on show long enough`).toBeGreaterThanOrEqual(readFor(by.get(c.id)!.text!) - 1e-9);
    });
    expect(readFor("Oh.")).toBe(2.4);
    expect(readFor("x".repeat(48))).toBeCloseTo(5.2, 9);
    expect(cards.at(-1)!.id).toBe("fin");
    expect(cards.at(-1)!.out, "Finis stays on the curtain").toBe(scene.end);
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
