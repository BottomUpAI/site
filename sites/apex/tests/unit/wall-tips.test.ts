// The builds wall's plates and tooltips (docs/builds-wall.md, "Names and tooltips"): every thing hangs by a short name on one line,
// and every thing's tooltip has the same few parts in the same order, in one voice. Read from the site's own data, so a new build,
// study or page that breaks the form fails here, before it is hung.
import { readFileSync } from "node:fs";
import { Window } from "happy-dom";
import { describe, expect, test } from "vitest";
import { loadPublicThings } from "@bottomuplabs/site-tools/public-things.mjs";
import { readStudies, wallFrom, oneLine } from "../../src/lib/wall-things";
import { AGENTS } from "../../src/lib/agent-data";
import { PIECE as WEATHER } from "../../src/research/weather-map/piece";
import { PIECE as WARDIAN } from "../../src/wardian/piece";
import { renderWall } from "../../src/wall/render.js";
import { shortOf } from "../../src/wall/core.js";

const here = (p: string) => new URL(p, import.meta.url).pathname;
const feed = JSON.parse(readFileSync(here("../../src/data/learning/feed.json"), "utf8"));
const offices = Object.fromEntries(AGENTS.map((a) => [a.handle, a.office]));
const pieces = [WEATHER, WARDIAN].map((p) => ({ ...p, date: p.date.toISOString().slice(0, 10), picture: "/x/still.webp" }));
const wall = wallFrom({ things: loadPublicThings(here("../../../../content/public-things.json")), studies: readStudies(here("../../src/content/research/")), pieces, feed, offices });
const PICS = { frame: { src: "/f.webp", srcset: "/f.webp 640w", sizes: "94vw", w: 960, h: 640 }, sign: { src: "/s.webp", srcset: "/s.webp 600w", sizes: "86vw", w: 900, h: 600 } };
const out = renderWall(wall, { pics: PICS, now: Date.UTC(2026, 11, 27, 12) });
const doc = (() => { const w = new Window(); w.document.body.innerHTML = `<main>${out.html}</main>`; return w.document as unknown as Document; })();
const words = (s: string) => s.trim().split(/\s+/).length;
// Nathan's own titles (notebooks, learning subjects) are never shortened: they hang whole, on a spine or a card
const names = wall.things.filter((t) => t.kind !== "book" && t.kind !== "card");

describe("plates: a name, on one line", () => {
  test("every thing's name is two or three words, and short where the title is longer", () => {
    expect(names.length).toBeGreaterThan(30);
    for (const t of names) {
      const n = shortOf(t);
      expect(words(n), `${t.id}: "${n}"`).toBeLessThanOrEqual(3);
      expect(n.length, `${t.id}: "${n}"`).toBeLessThanOrEqual(24);
      if (words(t.title) > 3 || t.title.length > 24) expect(t.short, `${t.id} needs a short name`).toBeDefined();
    }
  });

  test("a plate is one line of lettering, never smaller than the drawn size a phone can read", () => {
    const plates = [...doc.querySelectorAll(".obj svg.plate")];
    expect(plates.length).toBeGreaterThanOrEqual(15);
    for (const p of plates) {
      const id = p.closest(".obj")!.getAttribute("data-id")!, tier = p.closest(".obj")!.className.match(/\bt([LMC])\b/)?.[1];
      expect(p.hasAttribute("data-lines"), id).toBe(false);
      expect(p.querySelectorAll(":scope > g"), id).toHaveLength(1);                  // one run of letters
      const h = Number(p.getAttribute("height")), fs = Number(p.getAttribute("data-fs"));
      expect(h, id).toBe(Math.round(fs + 10));                                        // one line's height, not two
      expect(fs, id).toBeGreaterThanOrEqual(tier === "L" ? 13 : 8.5);
    }
  });

  test("the full title is the card's first line and the link's name; the plate and the tag carry the short one", () => {
    for (const t of wall.things.filter((x) => x.url)) {
      const li = doc.querySelector(`[data-id="${t.id}"]`);
      if (!li) continue;                                                              // a study beyond the case's cap is counted, not hung
      expect(li.querySelector(".tip .tn")!.textContent, t.id).toBe(t.title);
      const label = li.querySelector("a.thing")!.getAttribute("aria-label")!;
      expect(label, t.id).toContain(t.title);
      expect(label.toLowerCase(), `${t.id}: what is read on the plate is in the name`).toContain(shortOf(t).toLowerCase());
    }
  });
});

describe("tooltips: one form", () => {
  const tips = [...doc.querySelectorAll(".obj .tip")];
  test("every thing has one, with the same parts in the same order: title, what it is, who made it and when, and who may come in", () => {
    expect(tips.length).toBeGreaterThan(50);
    for (const tip of tips) {
      const id = tip.closest(".obj")!.getAttribute("data-id")!;
      const kinds = [...tip.children].map((c) => c.className);
      expect(kinds, id).toEqual(["tn", "tw", "tm", "tg"].filter((k) => kinds.includes(k)));
      expect(kinds[0], id).toBe("tn");
      expect(kinds, `${id} says what it is`).toContain("tw");
    }
  });

  test("each part has one job, in one voice: a title, a sentence, 'Made by <maker>, <day>', and a plain sentence for who may enter", () => {
    for (const tip of tips) {
      const id = tip.closest(".obj")!.getAttribute("data-id")!, part = (c: string) => tip.querySelector(`.${c}`)?.textContent ?? "";
      expect(part("tw"), id).toMatch(/[.?"”)]$/);
      expect(part("tw").length, id).toBeLessThanOrEqual(120);
      expect(part("tw"), id).not.toMatch(/!/);
      if (part("tm")) expect(part("tm"), id).toMatch(/^Made by [^,]+(, \d{1,2} [A-Z][a-z]{2} \d{4})?$/);
      if (part("tg")) expect(part("tg"), id).toMatch(/\.$/);
    }
  });

  test("only an app says who may come in; no host, address, count or file fact is on any card", () => {
    for (const tip of tips) {
      const id = tip.closest(".obj")!.getAttribute("data-id")!, text = tip.textContent!;
      expect(text, id).not.toMatch(/https?:|\.net\b|\.com\b|\.ai\b|\.jpg|\.webp|\bKB\b/i);
      expect(text, id).not.toMatch(/\b\d+ (runs|rows|sections|exercises|notebooks|studies|things|verdicts|cells)\b/);
      expect(text, id).not.toMatch(/Open to anyone|Invitation only/);
    }
    for (const t of wall.things) {
      const tip = doc.querySelector(`[data-id="${t.id}"] .tip`);
      if (tip) expect(!!tip.querySelector(".tg"), t.id).toBe(t.facts["app"] === true);
    }
  });

  test("a study's line is its answer's opening, or its own tip; a keyed line is under 120 characters", () => {
    expect(oneLine("Maybe. A reader mostly checks every claim or none, and long prompts got fewer full checks. It is suggestive, n")).toBe("Maybe. A reader mostly checks every claim or none, and long prompts got fewer full checks.");
    expect(oneLine('A. "Quoted." B.')).toBe('A. "Quoted." B.');
    expect(oneLine(undefined)).toBe("");
    for (const t of wall.things.filter((x) => x.kind === "paper")) expect(String(t.facts["what"]).length, t.id).toBeLessThanOrEqual(120);
  });
});
