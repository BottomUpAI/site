// The wall's lettering table (src/wall/glyphs.js, tools/glyphs.py) and the fit that turns any title into letters the table
// has (src/wall/core.js `fit`): every punctuation mark, accent and symbol a title may hold is drawn from the font, spaces and
// quotes are normalised, and a character the font lacks is lettered as a fallback and REPORTED, never silently as '?'.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { loadPublicThings } from "@bottomuplabs/site-tools/public-things.mjs";
import { readStudies, wallFrom, type Wall } from "../../src/lib/wall-things";
import { renderWall } from "../../src/wall/render.js";
import { FONTS } from "../../src/wall/render.js";
import { fit, useGlyphs } from "../../src/wall/core.js";
import { WIDTHS } from "../../src/wall/glyphs-live.js";

const PICS = {
  frame: { src: "/f-640.webp", srcset: "/f-640.webp 640w", sizes: "94vw", w: 960, h: 640 },
  sign: { src: "/s-600.webp", srcset: "/s-600.webp 600w", sizes: "86vw", w: 900, h: 600 },
};
const NOW = Date.UTC(2026, 11, 25, 20);
type Miss = { about: string; ch: string; cp: string; font: string };
const lettered = (w: Wall) => {
  const fallbacks: Miss[] = [], used: string[] = [];
  const out = renderWall(w, { pics: PICS, now: NOW, onFallback: (f: Miss) => fallbacks.push(f), onChar: (f: string, c: string) => used.push(f + c) });
  return { out, fallbacks, used };
};
const thing = (title: string, over: Partial<Wall["things"][number]> = {}): Wall["things"][number] => ({
  id: "t-" + title.length, kind: "game", title, url: "https://x.example/", date: "2026-12-01", facts: {}, by: "Akmon", machine: true, ...over,
});
const wallOf = (...things: Wall["things"]): Wall => ({ site: { name: "x", url: "https://x.example/" }, drawers: [], things }) as unknown as Wall;

const SETS = {
  quotes: "\"'“”‘’„‚«»‹›",
  dashes: "-‐–—…•·†‡",
  accents: "àáâãäåæçèéêëìíîïñòóôõöøùúûüýÿÀÉÑÖÜßœŒšŠžŽłŁěřůčő",
  math: "×÷±≤≥≈≠→←°%‰#+=<>~^_|\\@$€£¥©®™§¶[]{}*`&/()!?.,:;",
  digits: "0123456789",
};

describe("the table holds every character a title may hold, in both fonts", () => {
  for (const [name, chars] of Object.entries(SETS)) {
    test(name, () => {
      for (const font of ["sign", "ital"] as const) for (const ch of chars) {
        const g = (FONTS as any)[font].g[ch];
        expect(g, `${font} ${ch} (U+${ch.codePointAt(0)!.toString(16)})`).toBeTruthy();
        expect(g[1].length, `${font} ${ch} has an outline`).toBeGreaterThan(10);
      }
    });
  }
  test("the browser's widths carry the same characters, so a live redraw measures what the build lettered", () => {
    for (const font of ["sign", "ital"] as const) expect(Object.keys((WIDTHS as any)[font].g)).toEqual(Object.keys((FONTS as any)[font].g));
  });
});

describe("fit: normalising before lettering", () => {
  useGlyphs(FONTS);
  test("every Unicode space is a plain space; the soft hyphen and zero-width characters are dropped", () => {
    expect(fit("sign", "a\u00a0b\u2009c\u202fd\u3000e")).toBe("a b c d e");
    expect(fit("sign", "co\u00adop\u200bs")).toBe("coops");
  });
  test("straight quotes become the font's curly ones by position; an apostrophe is the closing curly", () => {
    expect(fit("sign", 'a "b" c')).toBe("a “b” c");
    expect(fit("sign", '"b"')).toBe("“b”");
    expect(fit("sign", "it's 'x'")).toBe("it’s ‘x’");
  });
  test("a decomposed accent is composed, so the font's own é is drawn", () => {
    expect(fit("sign", "e\u0301")).toBe("é");
  });
  test("a character the font lacks is the font's square (a letter with an unknown mark, its base letter), and is told", () => {
    const told: string[] = [];
    (useGlyphs as any)(FONTS, null, (_f: string, ch: string) => told.push(ch));
    expect(fit("sign", "a漢b")).toBe("a□b");
    expect(told[0]).toBe("漢");
    useGlyphs(FONTS);
  });
});

describe("a quoted title", () => {
  const title = 'When a summary is summarized again, does the "probably" fall out before the number?';
  test("letters with no '?' glyph for its quotes: the font's curly pair is in the sprite and nothing is reported", () => {
    const { out, fallbacks } = lettered(wallOf(thing(title)));
    expect(fallbacks).toEqual([]);
    expect(out.defs).toContain(`id="_s${"“".codePointAt(0)}"`);
    expect(out.defs).toContain(`id="_s${"”".codePointAt(0)}"`);
    expect(out.html).toContain(title.replace(/"/g, "&quot;"));   // the true text is in the label, untouched
  });
  test("a title with a character outside the font is lettered with the square and reported, naming thing and character", () => {
    const { out, fallbacks } = lettered(wallOf(thing("Hello 漢字 world", { id: "cjk" })));
    expect(fallbacks.length).toBeGreaterThan(0);
    expect(fallbacks.map((f) => f.ch).sort()).toEqual([...new Set(fallbacks.map((f) => f.ch))].sort());   // once each per thing
    expect(fallbacks[0]!).toMatchObject({ ch: "漢", cp: "U+6F22" });
    expect(fallbacks[0]!.about).toContain("cjk");
    expect(out.defs).toContain(`id="_s${"□".codePointAt(0)}"`);
    expect(out.html).toContain("Hello 漢字 world");
  });
  test("without a handler the build warns on the console and does not fail", () => {
    const seen: string[] = [], warn = console.warn;
    console.warn = (...a: unknown[]) => seen.push(a.join(" "));
    try { renderWall(wallOf(thing("emoji \u{1F600}", { id: "emo" })), { pics: PICS, now: NOW }); } finally { console.warn = warn; }
    expect(seen.some((m) => m.includes("emo") && m.includes("U+1F600"))).toBe(true);
  });
});

describe("the site's real titles letter with no fallback", () => {
  const things = loadPublicThings(new URL("../../../../content/public-things.json", import.meta.url).pathname);
  const studies = readStudies(new URL("../../src/content/research/", import.meta.url).pathname);
  const feeds: URL[] = [new URL("../../src/data/learning/feed.json", import.meta.url), new URL("../fixtures/learning/feed.json", import.meta.url)];
  for (const [name, url] of [["the site's feed", feeds[0]!], ["the learning fixtures", feeds[1]!]] as [string, URL][]) {
    test(name, () => {
      const feed = JSON.parse(String(readFileSync(url)));
      const w = wallFrom({ things, studies, feed });
      const { fallbacks } = lettered(w);
      expect(fallbacks).toEqual([]);
    });
  }
  test("every public-things name and every study's title, one by one", () => {
    const w = wallFrom({ things, studies, feed: JSON.parse(String(readFileSync(feeds[0]!))) });
    expect(w.things.length).toBeGreaterThan(40);
    const names = [...things.map((t: { name?: string }) => t.name), ...w.things.map((t) => t.title)].filter(Boolean) as string[];
    expect(names.length).toBeGreaterThan(40);
    useGlyphs(FONTS);
    for (const n of names) for (const font of ["sign", "ital"] as const) expect(fit(font, n).includes("□"), n).toBe(n.includes("□"));
  });
});
