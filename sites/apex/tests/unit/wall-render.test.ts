// The /builds/ wall's renderer (src/wall/render.js): every link of the wall's data is a real <a href> in the HTML, the page
// needs no script to reach or read any of it, hostile words are escaped, a thing of a new kind (or a build with no drawing)
// still hangs, Nathan's notebook titles are his verbatim and stand outside the machine-made half, and the generated files
// (the layout rules, the browser's glyph widths) are current.
import { readFileSync } from "node:fs";
import { Window } from "happy-dom";
import { describe, expect, test } from "vitest";
import { loadPublicThings } from "@bottomuplabs/site-tools/public-things.mjs";
import { readStudies, wallFrom, type Wall } from "../../src/lib/wall-things";
import { renderWall } from "../../src/wall/render.js";
import { layoutCss } from "../../src/wall/layout-css.mjs";
import { widthsModule } from "../../src/wall/glyphs-live.mjs";

const realThings = loadPublicThings(new URL("../../../../content/public-things.json", import.meta.url).pathname);
const realFeed = JSON.parse(readFileSync(new URL("../../src/data/learning/feed.json", import.meta.url), "utf8"));
const realStudies = readStudies(new URL("../../src/content/research/", import.meta.url).pathname);
const real = wallFrom({ things: realThings, studies: realStudies, feed: realFeed });

const PICS = {
  frame: { src: "/f-640.webp", srcset: "/f-640.webp 640w, /f-1200.webp 1200w", sizes: "94vw", w: 1200, h: 800 },
  sign: { src: "/s-600.webp", srcset: "/s-600.webp 600w", sizes: "86vw", w: 900, h: 600 },
};
const NOW = Date.UTC(2026, 11, 25, 20);
const render = (w: Wall) => renderWall(w, { pics: PICS, now: NOW });
const dom = (html: string) => {
  const window = new Window();
  window.document.body.innerHTML = `<main>${html}</main>`;
  return window.document as unknown as Document;
};
const thing = (over: Partial<Wall["things"][number]>): Wall["things"][number] => ({
  id: "x", kind: "game", title: "X", url: "https://x.example/", date: "2026-12-01", facts: {}, by: "Akmon", machine: true, ...over,
});

describe("the wall from the site's own data", () => {
  const out = render(real), doc = dom(out.html);

  test("every thing with a link is a real <a href> to it; the gauge, which links nowhere, a focusable picture", () => {
    const hrefs = new Set([...doc.querySelectorAll("a.thing")].map((a) => a.getAttribute("href")));
    const linked = real.things.filter((t) => t.url);
    expect(linked.length).toBeGreaterThan(40);
    for (const t of linked) expect(hrefs, t.id).toContain(t.url);
    const tide = doc.querySelector('[data-id="tide"] > .thing')!;
    expect(tide.tagName).toBe("DIV");
    expect(tide.getAttribute("tabindex")).toBe("0");
    expect(tide.getAttribute("role")).toBe("img");
  });

  test("no script: nothing in the markup is a script or an inline handler, and the drawers are <details>", () => {
    expect(out.html).not.toMatch(/<script/i);
    expect(out.html).not.toMatch(/\son[a-z]+=/i);
    const drawers = [...doc.querySelectorAll("details.drawer")];
    expect(drawers.length).toBe(2);
    for (const d of drawers) {
      expect(d.querySelector(":scope > summary")).not.toBeNull();
      expect(d.querySelectorAll("a.thing").length).toBeGreaterThan(0);
    }
  });

  test("the headings: the sign is the <h1> Builds, then the prototype's sections in order", () => {
    expect(doc.querySelectorAll("h1")).toHaveLength(1);
    expect(doc.querySelector("h1")!.textContent).toBe("Builds");
    expect([...doc.querySelectorAll("h2")].map((h) => h.textContent)).toEqual(["Large things", "Things on hooks", "Things on the shelf", "The counter, with drawers"]);
  });

  test("each name says the maker, and a build's name carries its one line and, for an app, the note; both are in the text", () => {
    for (const t of real.things.filter((x) => x.url)) {
      const a = doc.querySelector(`[data-id="${t.id}"] > a.thing`)!;
      const label = a.getAttribute("aria-label")!;
      expect(label.startsWith(t.title), t.id).toBe(true);
      expect(label.endsWith(`, made by ${t.by}`), t.id).toBe(true);
      if (typeof t.facts["line"] === "string") {
        expect(label).toContain(t.facts["line"]);
        expect(a.querySelector(".slip .line")!.textContent).toBe(t.facts["line"]);
      }
      if (t.facts["app"] === true) {
        expect(label).toContain("Sign in with Bluesky, by invitation.");
        expect(a.querySelector(".slip .note")!.textContent).toBe("Sign in with Bluesky, by invitation.");
      }
    }
  });

  test("Nathan's notebooks: titles verbatim, his mark, and outside the machine-made half", () => {
    const books = real.things.filter((t) => t.kind === "book");
    expect(books.length).toBeGreaterThan(0);
    for (const b of books) {
      expect(out.lower).toContain(`data-id="${b.id}"`);
      expect(out.upper).not.toContain(`data-id="${b.id}"`);
      expect(doc.querySelector(`[data-id="${b.id}"] > a`)!.getAttribute("aria-label")).toBe(`${b.title}${/[.!?:]$/.test(b.title) ? " " : ". "}A notebook, made by Nathan`);
    }
    for (const t of real.things.filter((x) => x.machine && !x.drawer)) expect(out.upper, t.id).toContain(`data-id="${t.id}"`);
  });

  test("every reference to the sprite resolves; no id twice; no gradient or pattern drawn twice", () => {
    const ids = [...out.html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const [, ref] of out.html.matchAll(/(?:url\(#|href="#)([^)"]+)/g)) expect(ids, ref).toContain(ref);
    const defs = [...out.html.matchAll(/<(linearGradient|radialGradient|pattern) id="[^"]+"([\s\S]*?)<\/\1>/g)].map((m) => m[1]! + m[2]);
    expect(new Set(defs).size).toBe(defs.length);
  });

  test("the same data gives the same markup", () => expect(render(real).html).toBe(out.html));

  test("the pictures: the sign first and eager, frames lazy after the first, each with its size", () => {
    const imgs = [...doc.querySelectorAll("img")];
    expect(imgs[0]!.getAttribute("fetchpriority")).toBe("high");
    for (const img of imgs) {
      expect(img.getAttribute("width")).toMatch(/^\d+$/);
      expect(img.getAttribute("alt")).toBe("");
    }
    expect(imgs.filter((i) => i.getAttribute("loading") === "lazy").length).toBeGreaterThan(3);
  });
});

describe("whatever the data", () => {
  test("hostile words are escaped, never markup", () => {
    const evil = `<script>alert(1)</script>"'&<img src=x onerror=alert(2)>`;
    const w: Wall = {
      site: { name: "S", url: "https://s.example/" }, drawers: [{ id: "record", label: evil }],
      things: [
        thing({ id: `g"><b>`, title: evil, url: `https://x.example/?a="><script>alert(3)</script>`, facts: { line: evil, note: evil, open: false, app: true } }),
        thing({ id: "k", kind: "key", title: evil, by: evil }),
        thing({ id: "b", kind: "book", title: evil, by: "Nathan", machine: false, facts: { topic: evil } }),
        thing({ id: "f", kind: "flat", art: "flat-blog", drawer: "record", title: evil, by: "Nathan", machine: false }),
      ],
    };
    const out = render(w), doc = dom(out.html);
    expect(out.html).not.toMatch(/<script|<img src=x|<b>/i);
    expect(doc.querySelectorAll("script, b")).toHaveLength(0);
    const a = doc.querySelector("a.thing")!;
    expect(a.getAttribute("href")).toBe(`https://x.example/?a="><script>alert(3)</script>`);
    expect(a.getAttribute("aria-label")!.startsWith(evil)).toBe(true);
    expect(a.querySelector(".slip .line")!.textContent).toBe(evil);
  });

  test("a thing of a new kind still hangs, as a lettered tag; a build with no drawing hangs its own picture", () => {
    const w: Wall = {
      site: { name: "S", url: "https://s.example/" }, drawers: [],
      things: [
        thing({ id: "new-kind", kind: "telescope" as never, title: "A new thing", url: "https://n.example/" }),
        thing({ id: "new-build", title: "A new build", url: "https://b.example/", facts: { line: "One line.", picture: "/builds/new.jpg" } }),
      ],
    };
    const doc = dom(render(w).html);
    expect(doc.querySelector('[data-id="new-kind"] a.thing')!.getAttribute("href")).toBe("https://n.example/");
    expect(doc.querySelector('[data-id="new-kind"] svg.art use')).not.toBeNull();
    expect(doc.querySelector('[data-id="new-build"] img.pic')!.getAttribute("src")).toBe("/builds/new.jpg");
  });

  test("empty or broken data renders, with the heading and no sections", () => {
    const out = render({ site: { name: "S", url: "https://s.example/" }, drawers: [], things: [] });
    expect(out.sign).toContain("<h1");
    expect(out.upper + out.lower).toBe("");
  });
});

describe("the generated files are current", () => {
  test("wall-layout.css is layout-css.mjs's output", () => {
    expect(readFileSync(new URL("../../src/wall/wall-layout.css", import.meta.url), "utf8")).toBe(layoutCss());
  });
  test("glyphs-live.js is glyphs-live.mjs's output", () => {
    expect(readFileSync(new URL("../../src/wall/glyphs-live.js", import.meta.url), "utf8")).toBe(widthsModule());
  });
});
