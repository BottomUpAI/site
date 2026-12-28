// The /builds/ wall's renderer (src/wall/render.js): every link of the wall's data is a real <a href> in the HTML, the page
// needs no script to reach or read any of it, hostile words are escaped, a thing of a new kind (or a build with no drawing)
// still hangs, Nathan's notebook titles are his verbatim and stand outside the machine-made half, and the generated files
// (the layout rules, the browser's glyph widths) are current.
import { readFileSync } from "node:fs";
import { Window } from "happy-dom";
import { describe, expect, test, vi } from "vitest";
import { loadPublicThings } from "@bottomuplabs/site-tools/public-things.mjs";
import { readStudies, wallFrom, type Wall } from "../../src/lib/wall-things";
import { CASE_FEATURES, CASE_SPECIMENS, evenRows, renderWall } from "../../src/wall/render.js";
import { plan } from "../../src/wall/logic.js";
import { ART } from "../../src/wall/core.js";
import { layoutCss } from "../../src/wall/layout-css.mjs";
import { widthsModule } from "../../src/wall/glyphs-live.mjs";

const realThings = loadPublicThings(new URL("../../../../content/public-things.json", import.meta.url).pathname);
const realFeed = JSON.parse(readFileSync(new URL("../../src/data/learning/feed.json", import.meta.url), "utf8"));
const realStudies = readStudies(new URL("../../src/content/research/", import.meta.url).pathname);
const real = wallFrom({ things: realThings, studies: realStudies, feed: realFeed });

const PICS = {
  frame: { src: "/f-640.webp", srcset: "/f-640.webp 640w, /f-960.webp 960w", sizes: "94vw", w: 960, h: 640 },
  sign: { src: "/s-600.webp", srcset: "/s-600.webp 600w", sizes: "86vw", w: 900, h: 600 },
};
const NOW = Date.UTC(2026, 11, 25, 20);
const render = (w: Wall) => renderWall(w, { pics: PICS, now: NOW });
const dom = (html: string) => {
  const window = new Window();
  window.document.body.innerHTML = `<main>${html}</main>`;
  return window.document as unknown as Document;
};
const caseOf = (d: Document) => d.querySelector("section.case")!;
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

  test("the headings: the <h1> is Builds, lettered on a brass plate (aria-hidden); the sign is a painted picture with no words of its own; then the prototype's sections in order", () => {
    expect(doc.querySelectorAll("h1")).toHaveLength(1);
    expect(doc.querySelector("h1")!.textContent).toBe("Builds");
    expect(doc.querySelector("h1 svg")!.getAttribute("aria-hidden")).toBe("true");
    const pic = doc.querySelector(".hang img.signpic")!;
    expect(pic.getAttribute("alt")).toBe("");
    expect(doc.querySelectorAll(".hang .chain")).toHaveLength(2);
    expect(doc.querySelector(".hang")!.textContent).toBe("");
    // the research case hangs between the large things and the hooks, whenever there is a study
    const hasStudy = real.things.some((t) => t.kind === "paper");
    expect([...doc.querySelectorAll("h2")].map((h) => h.textContent)).toEqual(["Large things", ...(hasStudy ? ["The research case"] : []), "Things on hooks", "Things on the shelf", "The counter, with drawers"]);
  });

  test("each name is the title whole, then what it is, who may come in, and who made it (and when); the tooltip says the same", () => {
    for (const t of real.things.filter((x) => x.url)) {
      const a = doc.querySelector(`[data-id="${t.id}"] > a.thing`)!, label = a.getAttribute("aria-label")!, tip = a.querySelector(".tip")!;
      expect(label, t.id).toContain(t.title);
      expect(label.replace(/Made by [^]*$/, "").split(t.title).length - 1, t.id).toBe(1);   // the title, once
      expect(tip.querySelector(".tn")!.textContent, t.id).toBe(t.title);
      const what = t.facts["what"] ?? t.facts["line"];
      if (typeof what === "string") { expect(label, t.id).toContain(what); expect(tip.querySelector(".tw")!.textContent, t.id).toBe(what); }
      if (t.by !== t.title) expect(label, t.id).toMatch(new RegExp(`(\\. |, )?Made by ${t.by === "Council" ? "the Council" : t.by}(, \\d{1,2} [A-Z][a-z]{2} \\d{4})?\\.?$`));
      if (t.facts["app"] === true) {
        expect(label).toContain("Sign in with Bluesky, by invitation.");
        expect(tip.querySelector(".tg")!.textContent).toBe("Sign in with Bluesky, by invitation.");
      } else expect(tip.querySelector(".tg"), t.id).toBeNull();
    }
  });

  test("a build's tooltip has no host, no access word for an open build and no count; its day is a plain date", () => {
    const games = real.things.filter((t) => t.kind === "game");
    expect(games.length).toBeGreaterThan(0);
    for (const t of games) {
      const a = doc.querySelector(`[data-id="${t.id}"] > a.thing`)!, label = a.getAttribute("aria-label")!, tip = a.querySelector(".tip")!;
      expect(tip.textContent, t.id).not.toContain(new URL(t.url!).host);
      expect(label, t.id).not.toContain(new URL(t.url!).host);
      expect(tip.textContent, t.id).not.toMatch(/Open to anyone|Built |\d+ (runs|studies|sections)/);
      if (t.date) expect(tip.querySelector(".tm")!.textContent, t.id).toMatch(/^Made by (?:Akmon|the Council), \d{1,2} [A-Z][a-z]{2} \d{4}$/);
    }
  });

  test("the studies: each is a link to its page in the research case with its whole title as a readable tag, its title said once in its label; the rest are counted, not lost", () => {
    const papers = real.things.filter((x) => x.kind === "paper"), cs = caseOf(doc);
    expect(papers.length).toBeGreaterThan(0);
    const shown = papers.filter((t) => doc.querySelector(`[data-id="${t.id}"]`));
    const wide = cs.querySelectorAll("li.wide").length;
    expect(wide).toBeLessThanOrEqual(CASE_FEATURES);
    expect(shown.length).toBe(papers.length > wide + CASE_SPECIMENS ? wide + CASE_SPECIMENS : papers.length);
    for (const t of shown) {
      const o = doc.querySelector(`[data-id="${t.id}"]`)!, a = o.querySelector("a.thing")!, label = a.getAttribute("aria-label")!;
      expect(cs.contains(o), t.id).toBe(true);
      expect(a.getAttribute("href"), t.id).toBe(t.url);
      expect(o.querySelector(".tag .tt")!.textContent, t.id).toBe(t.short ?? t.title);   // the tag is the short name; the title is the card's and the link's
      expect(o.querySelector(".tag .tn")!.textContent, t.id).toBe(`Study ${t.facts.n}`);
      expect(o.querySelector("svg.plate"), t.id).toBeNull();
      expect(label, t.id).toContain(t.title);
      expect(label.replace(/Made by [^]*$/, "").split(t.title).length - 1, t.id).toBe(1);
      expect(/Made by the Council, \d{1,2} [A-Z][a-z]{2} \d{4}\.?$/.test(label), t.id).toBe(true);
      expect(o.querySelector("svg.art")!.innerHTML.length, t.id).toBeGreaterThan(300);
    }
    const more = doc.querySelector("li.more");
    expect(papers.length - shown.length).toBe(more ? Number(more.querySelector(".tn")!.textContent!.replace(/\D/g, "")) : 0);
    expect(cs.querySelector("a.casename")!.getAttribute("href")).toBe("https://bottomuplabs.ai/research/");
    expect(cs.querySelector("a.casename")!.getAttribute("aria-label")).toContain(`${papers.length} studies`);
  });

  test("the studies' drawings letter nothing under 11px in the narrowest frame (288px for a 340-wide drawing)", () => {
    const papers = real.things.filter((x) => x.kind === "paper" && doc.querySelector(`[data-id="${x.id}"].wide`));
    expect(papers.length).toBeGreaterThan(0);
    let n = 0;
    for (const t of papers) {
      const art = doc.querySelector(`[data-id="${t.id}"] svg.art`)!;
      const w = Number(art.getAttribute("viewBox")!.split(" ")[2]);
      const sizes = [...art.innerHTML.matchAll(/<g transform="translate\([^)]*\) scale\(([\d.]+)\)"[^>]*><use /g)].map((m) => Number(m[1]) * 500 * 288 / w);
      for (const px of sizes) expect(px, t.id).toBeGreaterThanOrEqual(11);
      n += sizes.length;
    }
    expect(n, "the lettering that is left (the clipboard's 216, the folder's 224) is found").toBeGreaterThanOrEqual(2);
  });

  test("Nathan's notebooks: titles verbatim, his mark, and outside the machine-made half", () => {
    const books = real.things.filter((t) => t.kind === "book");
    expect(books.length).toBeGreaterThan(0);
    for (const b of books) {
      // (a notebook's label: its title, the drawing's words, its maker)
      expect(out.lower).toContain(`data-id="${b.id}"`);
      expect(out.upper).not.toContain(`data-id="${b.id}"`);
      expect(doc.querySelector(`[data-id="${b.id}"] > a`)!.getAttribute("aria-label")).toMatch(new RegExp(`^${b.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}${/[.!?:]$/.test(b.title) ? " " : ". "}A notebook[^]*Made by Nathan(, \\d{1,2} [A-Z][a-z]{2} \\d{4})?$`));
      expect(doc.querySelector(`[data-id="${b.id}"] .tip .tn`)!.textContent).toBe(b.title);
      expect(doc.querySelector(`[data-id="${b.id}"] svg.plate`)).toBeNull();   // the title is on the spine, whole; its card is the tooltip
    }
    for (const t of real.things.filter((x) => x.machine && !x.drawer)) expect(out.upper, t.id).toContain(`data-id="${t.id}"`);
  });

  test("every reference to the sprite resolves; no id twice; no gradient or pattern drawn twice", () => {
    const ids = [...out.html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const [, ref] of out.html.matchAll(/(?:url\(#|href="#)([^)"]+)/g)) expect(ids, ref).toContain(ref);
    const defs = [...out.html.matchAll(/<(linearGradient|radialGradient|pattern) id="([^"]+)"([\s\S]*?)<\/\1>/g)].map((m) => m[1]! + m[3]);
    expect(new Set(defs).size).toBe(defs.length);
  });

  test("the same data gives the same markup, whatever the clock says; no label claims anything of the present", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(Date.UTC(2027, 5, 1, 3, 17));
      const a = render(real).html;
      vi.setSystemTime(Date.UTC(2026, 0, 9, 14, 2));
      expect(render(real).html).toBe(a);
      expect(a).toBe(out.html);
    } finally { vi.useRealTimers(); }
    // the drawing's words, not a study's own title (which may be a question about "now")
    const titles = new Map(real.things.map((t) => [t.id, t.title]));
    for (const a of doc.querySelectorAll(".thing")) {
      const id = a.parentElement!.getAttribute("data-id")!;
      expect(a.getAttribute("aria-label")!.replace(titles.get(id) ?? "", ""), id).not.toMatch(/\b(now|today|ago|rising|falling|high water|low water)\b/i);
    }
  });

  test("access is said once in words: an app's drawing does not add 'Locked'; a record door's name has a noun", () => {
    for (const t of real.things.filter((x) => x.kind === "game")) expect(doc.querySelector(`[data-id="${t.id}"] .thing`)!.getAttribute("aria-label"), t.id).not.toMatch(/Locked/);
    for (const t of real.things.filter((x) => x.kind === "flat")) expect(doc.querySelector(`[data-id="${t.id}"] .thing`)!.getAttribute("aria-label")).toMatch(new RegExp(`^${t.title}\\. ${String(t.facts["what"]).replace(/[.']/g, "\\$&")} A door\\. Made by ${t.by}$`));
  });

  test("a non-link (the tide gauge) says what it is on its card, in its drawing's words", () => {
    expect(doc.querySelector('[data-id="tide"] .tip .tw')!.textContent).toBe("Tide at Humboldt Bay.");
  });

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
    expect(a.getAttribute("aria-label")).toContain(evil);
    expect(a.querySelector(".tip .tw")!.textContent).toBe(evil);
  });

  // the maker's marks, with the sprite's shared shapes put back in place: a pencil is the mark turned 35 degrees
  const marks = (out: ReturnType<typeof render>) => {
    const sprite = new Map([...out.defs.matchAll(/<(\w+) id="(w-s\d+)"[^>]*\/>/g)].map((m) => [m[2]!, m[0]]));
    const doc = dom(out.html.replace(/<use href="#(w-s\d+)"\/>/g, (u, id: string) => sprite.get(id) ?? u));
    return Object.fromEntries([...doc.querySelectorAll(".obj")].map((o) => {
      const at = [...o.querySelectorAll("svg.stamp, svg.plate, svg.mk")].map((s) => s.outerHTML).join("");
      return [o.getAttribute("data-id")!, {
        label: o.querySelector(".thing")!.getAttribute("aria-label")!,
        stamp: o.querySelector("svg.stamp"),
        pencil: /rotate\(35 /.test(at),
        marked: !!o.querySelector("svg.stamp, svg.mk") || /<path d="M4\.6 |rotate\(35 /.test(at),
      }];
    }));
  };

  test("hostile makers: trimmed and cleaned, a blank one is no maker, a long one shrinks into its stamp", () => {
    const long = "Bartholomew Featherstonehaugh-Cholmondeley the Third of Quillon Mole";
    const w: Wall = {
      site: { name: "S", url: "https://s.example/" }, drawers: [],
      things: [
        thing({ id: "m1", title: "Long maker", by: long }),
        thing({ id: "m5", title: "Blank", by: "  \n\u202e ", machine: false }),
        thing({ id: "m6", kind: "key", title: "Script", by: "  <script>alert(4)</script>\n " }),
        thing({ id: "m7", title: "Own", by: " Nathan ", machine: false }),
        thing({ id: "m8", kind: "key", title: "Obj", by: { toString: () => `"><img src=x onerror=alert(3)>` } as never }),
        thing({ id: "m9", kind: "key", title: "Num", by: 12345 as never }),
        thing({ id: "m10", kind: "key", title: "Long", by: "x".repeat(300) }),
      ],
    };
    const out = render(w), m = marks(out);
    expect(out.html).not.toMatch(/<script|<img src=x/i);
    expect(m["m1"]!.label).toMatch(new RegExp(`Made by ${long}(, \\d.*)?$`));
    expect(m["m1"]!.marked && !m["m1"]!.pencil).toBe(true);
    const st = m["m1"]!.stamp!;
    expect(Number(st.getAttribute("width"))).toBeLessThanOrEqual(150 + 24 + 1);
    expect(Number(st.getAttribute("data-fs"))).toBeLessThan(12);
    expect(m["m5"]!.label).not.toMatch(/made by/i);
    expect(m["m5"]!.marked).toBe(false);
    expect(m["m6"]!.label).toMatch(/Made by <script>alert\(4\)<\/script>(, \d.*)?$/);
    expect(m["m7"]!.label).toMatch(/Made by Nathan(, \d.*)?$/);
    expect(m["m7"]!.pencil).toBe(true);
    expect(m["m8"]!.label).not.toMatch(/made by/i);
    expect(m["m8"]!.marked).toBe(false);
    expect(m["m9"]!.label).toMatch(/Made by 12345(, \d.*)?$/);
    expect(m["m10"]!.label).toMatch(new RegExp(`Made by ${"x".repeat(80)}(, \\d.*)?$`));
  });

  test("the pencil is on exactly the things marked machine: false; a missing or odd flag is machine work", () => {
    const w: Wall = {
      site: { name: "S", url: "https://s.example/" }, drawers: [{ id: "record", label: "Record" }],
      things: [
        thing({ id: "f1", title: "False", machine: false }),
        thing({ id: "f2", title: "Missing", machine: undefined as never }),
        thing({ id: "f3", kind: "key", title: "String", machine: "false" as never }),
        thing({ id: "f4", kind: "key", title: "Zero", machine: 0 as never }),
        thing({ id: "f5", kind: "book", title: "A book", by: "Nathan", machine: false }),
        thing({ id: "f6", kind: "book", title: "Unflagged book", by: "Nathan", machine: null as never }),
        thing({ id: "f7", kind: "flat", art: "flat-blog", drawer: "record", title: "Blog", by: "Nathan", machine: false }),
      ],
    };
    const m = marks(render(w));
    // (a book on the shelf has no plate: its title is on its spine and its card says who made it)
    for (const id of ["f1", "f2", "f3", "f4", "f7"]) expect(m[id]!.marked, id).toBe(true);
    expect(Object.entries(m).filter(([, o]) => o.pencil).map(([id]) => id).sort()).toEqual(["f1", "f7"]);
    // the site's own data: a pencil exactly where the data says machine: false
    const real_ = marks(render(real));
    for (const t of real.things) if (real_[t.id] && t.kind !== "book") expect(real_[t.id]!.pencil, t.id).toBe(t.machine === false);
  });

  test("a spine with a forty-word title of long words is fitted fast, and lettered whole", () => {
    const title = Array.from({ length: 40 }, (_, i) => `Supercalifragilistic${i}expialidocious`).join(" ");
    const w: Wall = { site: { name: "S", url: "https://s.example/" }, drawers: [], things: [thing({ id: "b40", kind: "book", title, by: "Nathan", machine: false })] };
    const t0 = performance.now(), out = render(w), ms = performance.now() - t0;
    expect(ms).toBeLessThan(500);
    expect(dom(out.html).querySelector('[data-id="b40"] > a')!.getAttribute("aria-label")!.startsWith(title)).toBe(true);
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

describe("where things hang", () => {
  const many = (kind: string, n: number, extra: Partial<Wall["things"][number]> = {}) => Array.from({ length: n }, (_, i) => thing({ id: `${kind}-${i}`, kind: kind as never, title: `${kind} ${i}`, date: `2026-12-${String(1 + i).padStart(2, "0")}`, ...extra }));
  const tide = thing({ id: "tide", kind: "tool", art: "tide", title: "Tide gauge", url: null, tier: "L", first: true, by: "Council" });

  test("the tide gauge (first) hangs first and outside the cap of nine large things", () => {
    const P = plan({ site: { name: "S", url: "https://s.example/" }, drawers: [], things: [tide, ...many("game", 12)] });
    expect(P.L.map((t: { id: string }) => t.id)[0]).toBe("tide");
    expect(P.L.length).toBe(10);
    expect(P.drawers.find((d: { id: string }) => d.id === "attic")!.items.length).toBe(3);
  });

  test("an attic card keeps its maker's stamp: machine work below the turn is still marked, by name", () => {
    const w: Wall = { site: { name: "S", url: "https://s.example/" }, drawers: [], things: many("game", 11) };
    const doc = dom(render(w).html);
    const attic = [...doc.querySelectorAll("details.drawer .obj")];
    expect(attic.length).toBe(2);
    for (const o of attic) expect(o.querySelector("svg.stamp"), o.getAttribute("data-id")!).not.toBeNull();
  });

  test("the shelf hangs in even rows: fifteen books never leave one alone on its plank", () => {
    const ws = [36, 40, 34, 44, 38, 33, 42, 36, 47, 35, 39, 34, 41, 37, 45];
    for (const W of [360, 380, 724, 1440]) {
      const rows = evenRows(ws, W);
      expect(rows.reduce((a, b) => a + b, 0)).toBe(15);
      if (rows.length > 1) expect(Math.min(...rows), String(W)).toBeGreaterThan(1);
      expect(Math.max(...rows) - Math.min(...rows), String(W)).toBeLessThanOrEqual(2);
    }
  });
});

describe("the studies' numbers are the studies' own (src/content/research)", () => {
  const files = Object.fromEntries(realStudies.map((s) => [s.file.replace(/^\d+-|\.yaml$/g, ""), { text: readFileSync(new URL(`../../src/content/research/${s.file}`, import.meta.url), "utf8"), data: s.data as Record<string, any> }]));
  const out = render(real), doc = dom(out.html);
  // the three drawn studies alone, so they hang in the case's top row however many studies come after them
  const three = ["wrong-note", "arguing-note", "longer-prompts"], only = render(wallFrom({ studies: realStudies.filter((s) => three.some((k) => s.file.endsWith(`-${k}.yaml`))) })), onlyDoc = dom(only.html);
  const labelIn = (d: Document, slug: string) => d.querySelector(`[data-id="study-${slug}"] .thing`)?.getAttribute("aria-label");
  const labelOf = (slug: string) => labelIn(onlyDoc, slug)!;
  const numbers = (s: string) => [...s.matchAll(/\b\d+\b/g)].map((m) => Number(m[0]));

  test("every number a study's drawing says is in its file", () => {
    let seen = 0;
    for (const [slug, f] of Object.entries(files)) {
      const label = labelIn(doc, slug);
      if (!label) continue; // counted in the case's last compartment, not drawn
      seen++;
      const words = label.replace(f.data["title"], "");
      const inFile = new Set(numbers(f.text));
      for (const n of numbers(words)) expect(inFile.has(n), `${slug}: ${n}`).toBe(true);
    }
    expect(seen).toBeGreaterThan(0);
  });

  test("the counts the drawings draw follow the charts", () => {
    const wrong = files["wrong-note"]!.data["chart"], arg = files["arguing-note"]!.data["chart"], lp = files["longer-prompts"]!.data["chart"];
    // the ledger: 18 functions read 12 ways is every verdict the chart counts
    expect(wrong.rows.reduce((a: number, r: { n: number }) => a + r.n, 0)).toBe(216);
    expect(labelOf("wrong-note")).toMatch(/216 verdicts, 18 functions read 12 ways/);
    // the dossier: told the true line, 8 of 12 found
    const told = arg.rows.find((r: { label: string }) => /true note/.test(r.label));
    expect(`${told.k} of ${told.n}`).toBe("8 of 12");
    expect(files["arguing-note"]!.text).toMatch(/224 counted/);
    // the tray: each pile's runs, and the runs that checked every claim
    const piles = lp.groups.map((g: { runs: [number, number][] }) => [g.runs.length, g.runs.filter(([k, n]) => k === n).length]);
    expect(piles).toEqual([[80, 26], [20, 1], [10, 2]]);
    expect(labelOf("longer-prompts")).toMatch(/110 run slips.*80 runs, 26 checked.*20 runs, 1 checked.*10 runs, 2\./);
    expect(real.things.find((t) => t.id === "study-longer-prompts")!.facts["runs"]).toBe(110);
  });
});

// ---- the research case at any size: studies are made up here (the shape of a study file), sixty of them
const KINDS = ["intervals", "estimates", "strip", "none"] as const;
const synthTitle = (i: number) => [
  `Does "quoted" ${i} matter? It's 'odd' & <b>bold</b> <script>alert(${i})</script>`,
  `Long ${i}: ${"abcdefghij ".repeat(11)}`.slice(0, 120),
  `Ünïcödé ${i} — dashes, colons: and #hashes {braces} [brackets] 100% \u202e?`,
  `Plain question number ${i}?`,
][i % 4]!;
const synth = (i: number) => {
  const kind = KINDS[i % 4]!;
  const chart = kind === "intervals" ? { kind, rows: [{ label: "a", n: 4 + i, k: 1, lo: 0.1, hi: 0.5 }, { label: "b", n: 6, k: 2, lo: 0.2, hi: 0.6 }] }
    : kind === "strip" ? { kind, groups: [{ label: "g", runs: [[1, 2], [2, 2], [0, 2]] }] }
    : kind === "estimates" ? { kind, rows: [{ label: "a", n: 5, est: 0.5, lo: 0.2, hi: 0.8 }] } : undefined;
  const specimen = i % 5 === 0 ? "report" : i % 5 === 1 ? "no-such-object" : i % 5 === 2 ? "gate" : undefined;
  return { file: `${i + 10}-synth-${i}.yaml`, data: { n: i + 10, date: `2026-${String(1 + (i % 12)).padStart(2, "0")}-${String(1 + ((i * 7) % 27)).padStart(2, "0")}`, title: synthTitle(i), strength: { kind: ["ceiling", "weak", "suggestive"][i % 3], word: "Word" }, ...(chart ? { chart } : {}), ...(specimen ? { specimen } : {}) } };
};
const drawnThree = realStudies.filter((s) => /-(wrong-note|arguing-note|longer-prompts)\.yaml$/.test(s.file));
const studiesOf = (n: number) => n <= drawnThree.length ? drawnThree.slice(0, n) : [...drawnThree, ...Array.from({ length: n - drawnThree.length }, (_, i) => synth(i))];
const PIECES = [{ slug: "weather-map", title: "The weather map", line: "Where the weather went.", date: "2026-12-20", picture: "/x/still.webp" }];
const wallOf = (studies: unknown[]) => wallFrom({ things: realThings, studies, pieces: PIECES, feed: realFeed });
const outside = (d: Document) => [...d.querySelectorAll("[data-id]")].filter((e) => !e.closest("section.case")).map((e) => e.getAttribute("data-id")!);

describe("the research case, whatever the number of studies", () => {
  const sizes = [0, 3, 13, 60], walls = Object.fromEntries(sizes.map((n) => [n, wallOf(studiesOf(n))]));
  const docs = Object.fromEntries(sizes.map((n) => [n, dom(render(walls[n]!).html)]));
  const doc60 = docs[60]!, papers60 = walls[60]!.things.filter((t) => t.kind === "paper");

  test("no studies, no case; with some, it holds at most 3 drawn, 12 small, and one compartment that counts the rest", () => {
    expect(docs[0]!.querySelector("section.case")).toBeNull();
    for (const n of [3, 13, 60]) {
      const cs = caseOf(docs[n]!), lis = [...cs.querySelectorAll("ul.specs > li")];
      const wide = cs.querySelectorAll("li.wide").length, more = cs.querySelectorAll("li.more");
      expect(wide, String(n)).toBeLessThanOrEqual(CASE_FEATURES);
      const studyLis = lis.filter((l) => l.getAttribute("data-kind") === "paper");
      expect(studyLis.length - wide, String(n)).toBeLessThanOrEqual(CASE_SPECIMENS);
      expect(studyLis.length, String(n)).toBe(Math.min(n, wide + CASE_SPECIMENS));
      expect(more.length, String(n)).toBe(n > studyLis.length ? 1 : 0);
      expect(lis.length, String(n)).toBe(studyLis.length + more.length);
    }
    const cs = caseOf(doc60), more = cs.querySelector("li.more a.thing")!;
    expect(cs.querySelectorAll("li.wide").length).toBe(3);
    expect(cs.querySelectorAll("li[data-kind=paper]").length).toBe(3 + 12);
    expect(more.getAttribute("href")).toBe("https://bottomuplabs.ai/research/");
    expect(more.getAttribute("aria-label")).toBe("45 more studies in Research");
    expect(more.querySelector(".tn")!.textContent).toBe("45 more");
    expect(cs.querySelector("a.casename")!.getAttribute("href")).toBe("https://bottomuplabs.ai/research/");
    expect(cs.querySelector("a.casename")!.getAttribute("aria-label")).toContain("60 studies");
  });

  test("with no drawn study at all the case is twelve small objects and the count of the rest", () => {
    const w = wallOf(Array.from({ length: 60 }, (_, i) => synth(i))), d = dom(render(w).html), cs = caseOf(d);
    expect(cs.querySelectorAll("li.wide")).toHaveLength(0);
    expect(cs.querySelectorAll("li[data-kind=paper]")).toHaveLength(CASE_SPECIMENS);
    expect(cs.querySelector("li.more .tn")!.textContent).toBe("48 more");
  });

  test("every study shown is a link to its own page; its full title is the tag's visible text, and said once in its label", () => {
    const cs = caseOf(doc60), shown = [...cs.querySelectorAll("li[data-kind=paper]")];
    const byId = new Map(papers60.map((t) => [t.id, t]));
    for (const li of shown) {
      const t = byId.get(li.getAttribute("data-id")!)!, a = li.querySelector("a.thing")!, label = a.getAttribute("aria-label")!;
      expect(a.getAttribute("href"), t.id).toBe(t.url);
      expect(a.getAttribute("href"), t.id).toBe(`https://bottomuplabs.ai/research/${t.id.replace(/^study-/, "")}/`);
      expect(li.querySelector(".tag .tt")!.textContent, t.id).toBe(t.short ?? t.title);
      expect(t.title.trim().length, t.id).toBeGreaterThan(0);
      expect(label, t.id).toContain(t.title);
      expect(label.replace(/Made by [^]*$/, "").split(t.title).length - 1, t.id).toBe(1);
      expect(li.querySelector("svg.plate"), t.id).toBeNull();
      expect(li.querySelector("svg.art")!.innerHTML.length, t.id).toBeGreaterThan(100);
    }
    // the small ones read as a numbered series, oldest first (they are the newest of all, the gap being the compartment before them)
    const small = shown.filter((l) => !l.classList.contains("wide")).map((l) => byId.get(l.getAttribute("data-id")!)!);
    const dates = small.map((t) => t.date ?? "");
    const ns = small.map((t) => Number(t.facts["n"]));
    expect(ns).toEqual([...ns].sort((a, b) => a - b));
    const kids = [...cs.querySelectorAll("ul.specs > li")]; const mi = kids.findIndex((l) => l.classList.contains("more"));
    if (mi >= 0) expect(kids.slice(0, mi).every((l) => l.classList.contains("wide")) && kids.slice(mi + 1).every((l) => !l.classList.contains("wide"))).toBe(true);
    // the rest are exactly the ones the compartment counts: the oldest
    const left = papers60.filter((t) => !doc60.querySelector(`[data-id="${t.id}"]`));
    expect(left.length).toBe(45);
    const oldestShown = [...dates].sort()[0]!;   // the hidden ones are the oldest
    for (const t of left) expect((t.date ?? "") <= oldestShown, t.id).toBe(true);
  });

  test("hostile titles are text, never markup, in the case", () => {
    const html = render(walls[60]!).html;
    expect(html).not.toMatch(/<script|<b>/i);
    expect(caseOf(doc60).querySelectorAll("script, b")).toHaveLength(0);
  });

  test("no study is in any drawer or in the attic; a study never moves anything: the games, pages, keys, books and cards are the same with 0, 3, 13 or 60 studies", () => {
    for (const n of sizes) {
      const d = docs[n]!;
      expect(d.querySelectorAll("details.drawer [data-kind=paper]"), String(n)).toHaveLength(0);
      expect([...d.querySelectorAll("details.drawer")].map((e) => e.querySelector(":scope > summary")!.textContent), String(n)).toEqual([...docs[0]!.querySelectorAll("details.drawer")].map((e) => e.querySelector(":scope > summary")!.textContent));
      expect(outside(d), String(n)).toEqual(outside(docs[0]!));
      for (const t of walls[n]!.things.filter((x) => x.kind !== "paper")) expect(d.querySelector(`[data-id="${t.id}"]`), `${n}: ${t.id}`).not.toBeNull();
    }
    expect(outside(doc60).filter((id) => id.startsWith("study-"))).toEqual([]);
    const kinds = (d: Document) => [...d.querySelectorAll("[data-kind]")].filter((e) => !e.closest("section.case")).map((e) => e.getAttribute("data-kind")).sort();
    expect(kinds(doc60)).toEqual(kinds(docs[0]!));
    expect(kinds(doc60)).toContain("piece");
    // not in the attic by the plan either
    expect(plan(walls[60]!).drawers.map((x: { id: string }) => x.id)).toEqual(plan(walls[0]!).drawers.map((x: { id: string }) => x.id));
  });

  test("the headings keep their order with sixty studies; one <h1>; the case's own heading sits between large things and hooks", () => {
    expect([...doc60.querySelectorAll("h2")].map((h) => h.textContent)).toEqual(["Large things", "The research case", "Things on hooks", "Things on the shelf", "The counter, with drawers"]);
    expect(doc60.querySelectorAll("h1")).toHaveLength(1);
    expect([...docs[0]!.querySelectorAll("h2")].map((h) => h.textContent)).not.toContain("The research case");
  });

  test("ids are unique, every reference to the sprite resolves, no gradient is defined twice, whatever the number of studies", () => {
    for (const n of sizes) {
      const out = render(walls[n]!), ids = [...out.html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!);
      expect(new Set(ids).size, String(n)).toBe(ids.length);
      const all = out.defs + out.html, known = new Set([...all.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!));
      for (const [, ref] of out.html.matchAll(/(?:url\(#|href="#)([^)"]+)/g)) expect(known.has(ref!), `${n}: ${ref}`).toBe(true);
      const dataIds = [...out.html.matchAll(/data-id="([^"]+)"/g)].map((m) => m[1]!);
      expect(new Set(dataIds).size, String(n)).toBe(dataIds.length);
    }
  });

  test("the same data gives the same markup; sixty studies render in well under three seconds", () => {
    const t0 = performance.now(), a = render(walls[60]!).html, ms = performance.now() - t0;
    expect(ms).toBeLessThan(3000);
    expect(render(wallOf(studiesOf(60))).html).toBe(a);
  });

  test("a specimen that is not drawn never throws: the chart's object hangs, and with no chart a folded paper", () => {
    const study = (extra: object, n = 1) => ({ file: `${n}-odd-${n}.yaml`, data: { n, date: "2026-12-01", title: `Odd ${n}?`, ...extra } });
    const chart = { kind: "intervals", rows: [{ label: "a", n: 4, k: 1, lo: 0.1, hi: 0.5 }] };
    const labelOfStudy = (s: ReturnType<typeof study>) => {
      const d = dom(render(wallOf([s])).html), li = d.querySelector(`[data-id="study-odd-${s.data.n}"]`)!;
      return { label: li.querySelector("a.thing")!.getAttribute("aria-label")!, art: li.querySelector("svg.art")!.innerHTML };
    };
    const plainChart = labelOfStudy(study({ chart })), unknown = labelOfStudy(study({ chart, specimen: "no-such-object" })), known = labelOfStudy(study({ chart, specimen: "report" }));
    expect(unknown.label).toBe(plainChart.label);
    expect(unknown.art.length).toBeGreaterThan(100);
    expect(known.label).not.toBe(plainChart.label);
    expect(known.label).toContain(String((ART as Record<string, { label: (t: unknown) => string }>)["spec-report"]!.label({ title: "Odd 1?", facts: { specimen: "report" } })));
    const bare = labelOfStudy(study({ specimen: "no-such-object" }, 2)), nothing = labelOfStudy(study({}, 3));
    expect(bare.label).toContain("a folded paper");
    expect(nothing.label).toContain("a folded paper");
    // a specimen named after a thing that is not a study's object ('more' is the case's own) is still just the chart's
    expect(labelOfStudy(study({ chart, specimen: "more" })).label).not.toContain("45 more");
  });

  test("a piece hangs as a framed picture of the large tier, with its line on its card, and links to its page", () => {
    const li = doc60.querySelector('[data-id="piece-weather-map"]')!;
    expect(li.getAttribute("data-kind")).toBe("piece");
    expect(li.classList.contains("tL")).toBe(true);
    expect(li.closest("section.big")).not.toBeNull();
    expect(li.querySelector("a.thing")!.getAttribute("href")).toBe("https://bottomuplabs.ai/research/weather-map/");
    expect(li.querySelector("span.fr img.frimg")).not.toBeNull();
    expect(li.querySelector("img.pic")!.getAttribute("src")).toBe("/x/still.webp");
    expect(li.querySelector(".tip .tw")!.textContent).toBe("Where the weather went.");
    expect(li.querySelector("a.thing")!.getAttribute("aria-label")).toContain("Where the weather went.");
    expect(li.querySelector("svg.plate")).not.toBeNull();
  });

  test("a piece with a bad slug or no title is left off the wall", () => {
    const w = wallFrom({ pieces: [...PIECES, { slug: "Bad Slug", title: "T" }, { slug: "x", title: "" }, { slug: "y" }] });
    const d = dom(render(w).html);
    expect(w.things.filter((t) => t.kind === "piece").map((t) => t.id)).toEqual(["piece-weather-map"]);
    expect(d.querySelectorAll('[data-kind="piece"]')).toHaveLength(1);
  });
});

describe("plan(): studies are one list, never in a tier or a drawer", () => {
  const paper = (i: number, over: object = {}) => ({ id: `study-s${i}`, kind: "paper", title: `S${i}`, date: `2026-12-${String(1 + (i % 28)).padStart(2, "0")}`, facts: { n: i }, ...over });
  const games = Array.from({ length: 14 }, (_, i) => ({ id: `g${i}`, kind: "game", title: `G${i}`, date: `2026-11-${String(1 + i).padStart(2, "0")}`, facts: {} }));
  const data = (n: number, over: object = {}) => ({ site: { name: "S", url: "https://s.example/" }, drawers: [], things: [...Array.from({ length: n }, (_, i) => paper(i, over)), ...games] });

  test("sixty studies are all in `studies`, newest first, and nothing else moves", () => {
    const P = plan(data(60)) as unknown as Record<string, { id: string; kind: string }[]> & { drawers: { id: string; items: { id: string; kind: string }[] }[] }, P0 = plan(data(0)) as typeof P;
    expect(P.studies!.length).toBe(60);
    const dates = P.studies!.map((t) => (t as unknown as { date: string }).date);
    expect(dates).toEqual([...dates].sort().reverse());
    for (const k of ["L", "M", "S"]) expect(P[k]!.map((t) => t.id)).toEqual(P0[k]!.map((t) => t.id));
    expect(P.drawers.map((d) => [d.id, d.items.map((t) => t.id)])).toEqual(P0.drawers.map((d) => [d.id, d.items.map((t) => t.id)]));
    for (const l of [P.L, P.M, P.S, ...P.drawers.map((d) => d.items)]) expect(l!.some((t) => t.kind === "paper")).toBe(false);
    expect(P0.studies).toEqual([]);
  });

  test("a study asked into a tier or a drawer is still only in the studies; a repeat or a nameless one is left off; ties by number", () => {
    const P = plan({ site: { name: "S", url: "https://s.example/" }, drawers: [{ id: "learning", label: "Learning" }], things: [
      paper(1, { tier: "L", drawer: "learning" }), paper(1), { id: "no-title", kind: "paper" }, paper(2, { date: "2026-12-01" }), paper(3, { date: "2026-12-01" }), paper(4, { date: null }),
    ] });
    expect(P.studies.map((t: { id: string }) => t.id).sort()).toEqual(["study-s1", "study-s2", "study-s3", "study-s4"]);
    expect(P.studies.map((t: { id: string }) => t.id).indexOf("study-s3")).toBeLessThan(P.studies.map((t: { id: string }) => t.id).indexOf("study-s2"));
    expect(P.studies[P.studies.length - 1].id).toBe("study-s4");
    expect(P.L).toEqual([]);
    expect(P.drawers).toEqual([]);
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

describe("a study whose drawing fails still hangs (review round 1)", () => {
  test("it is drawn as the folio, with its tag and a tag that carries 'Study N'", () => {
    (ART as Record<string, unknown>)["spec-boom"] = { view: [120, 84], frame: false, plate: false, label: () => "x", draw: () => { throw new Error("boom"); } };
    const w = wallFrom({ things: [], studies: [{ file: "1-a.yaml", data: { n: 1, date: "2026-12-01", title: "A question?", specimen: "boom", strength: { kind: "weak", word: "Weak" } } }] });
    const out = renderWall(w, { pics: { frame: { src: "/f.webp", srcset: "/f.webp 1w", sizes: "1px", w: 1, h: 1 }, sign: { src: "/s.webp", srcset: "/s.webp 1w", sizes: "1px", w: 1, h: 1 } }, now: 0 });
    const li = dom(out.html).querySelector('[data-id="study-a"]')!;
    expect(li).not.toBeNull();
    expect(li.querySelector("a")!.getAttribute("aria-label")).toMatch(/^Study 1: A question\?/);
    expect(li.querySelector(".tag .tn")!.textContent).toBe("Study 1");
    expect(li.querySelector("svg.art")!.innerHTML.length).toBeGreaterThan(100);
    delete (ART as Record<string, unknown>)["spec-boom"];
  });
});

test("every study file names an object that is drawn", () => {
  for (const s of realStudies) { const o = (s.data as { specimen?: string }).specimen; if (o) expect((ART as Record<string, unknown>)["spec-" + o], s.file).toBeDefined(); }
});
