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

  test("each name says the maker, and a build's name carries its one line and, for an app, the note; both are in the text", () => {
    for (const t of real.things.filter((x) => x.url)) {
      const a = doc.querySelector(`[data-id="${t.id}"] > a.thing`)!;
      const label = a.getAttribute("aria-label")!;
      expect(label.startsWith(t.title), t.id).toBe(true);
      expect(label.endsWith(`, made by ${t.by}`) || label.endsWith(`. Made by ${t.by}`), t.id).toBe(true);
      // the name once; never ", made by" after a full stop
      expect(label.replace(/(, made by|\. Made by) [^]*$/, "").split(t.title).length - 1, t.id).toBe(1);
      expect(label, t.id).not.toMatch(/[.!?], made by/);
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

  test("a build's facts, as the Builds page had them: access, built date (a <time>), host, line, note, in its slip and its name", () => {
    const games = real.things.filter((t) => t.kind === "game");
    expect(games.length).toBeGreaterThan(0);
    for (const t of games) {
      const a = doc.querySelector(`[data-id="${t.id}"] > a.thing`)!, label = a.getAttribute("aria-label")!, slip = a.querySelector(".slip")!;
      const access = t.facts["app"] === true ? "Invitation only" : "Open to anyone", host = new URL(t.url!).host;
      expect(slip.querySelector(".access")!.textContent).toBe(access);
      expect(slip.querySelector(".host")!.textContent).toBe(host);
      expect(label).toContain(access);
      expect(label).toContain(host);
      if (t.date) {
        const time = slip.querySelector(".log time")!;
        expect(time.getAttribute("datetime")).toBe(t.date);
        expect(slip.querySelector(".log")!.textContent).toMatch(/^Built \d{1,2} [A-Z][a-z]{2} \d{4}$/);
        expect(label).toContain(slip.querySelector(".log")!.textContent!);
      }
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
      expect(o.querySelector(".tag .tt")!.textContent, t.id).toBe(t.title);
      expect(o.querySelector("svg.plate"), t.id).toBeNull();
      expect(label.startsWith(t.title), t.id).toBe(true);
      expect(label.replace(/(, made by|\. Made by) [^]*$/, "").split(t.title).length - 1, t.id).toBe(1);
      expect(/(, made by|\. Made by) Council$/.test(label), t.id).toBe(true);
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
      expect(doc.querySelector(`[data-id="${b.id}"] > a`)!.getAttribute("aria-label")).toBe(`${b.title}${/[.!?:]$/.test(b.title) ? " " : ". "}A notebook, made by Nathan`);
    }
    for (const t of real.things.filter((x) => x.machine && !x.drawer)) expect(out.upper, t.id).toContain(`data-id="${t.id}"`);
  });

  test("every reference to the sprite resolves; no id twice; no gradient or pattern drawn twice", () => {
    const ids = [...out.html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const [, ref] of out.html.matchAll(/(?:url\(#|href="#)([^)"]+)/g)) expect(ids, ref).toContain(ref);
    const defs = [...out.html.matchAll(/<(linearGradient|radialGradient|pattern) id="([^"]+)"([\s\S]*?)<\/\1>/g)].filter((m) => !/^w-(sp-)?brass$/.test(m[2]!)).map((m) => m[1]! + m[3]);
    // (the sprite's own brass is named twice, by the shared defs and by the specimens' own; that is not a picture drawing it twice)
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
    for (const t of real.things.filter((x) => x.kind === "flat")) expect(doc.querySelector(`[data-id="${t.id}"] .thing`)!.getAttribute("aria-label")).toBe(`${t.title}. A door, made by Nathan`);
  });

  test("a non-link (the tide gauge) says what it is on its slip, in its drawing's words", () => {
    expect(doc.querySelector('[data-id="tide"] .slip')!.textContent).toBe("Tide at Humboldt Bay");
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
    expect(a.getAttribute("aria-label")!.startsWith(evil)).toBe(true);
    expect(a.querySelector(".slip .line")!.textContent).toBe(evil);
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
    expect(m["m1"]!.label.endsWith(`, made by ${long}`)).toBe(true);
    expect(m["m1"]!.marked && !m["m1"]!.pencil).toBe(true);
    const st = m["m1"]!.stamp!;
    expect(Number(st.getAttribute("width"))).toBeLessThanOrEqual(150 + 24 + 1);
    expect(Number(st.getAttribute("data-fs"))).toBeLessThan(12);
    expect(m["m5"]!.label).not.toMatch(/made by/);
    expect(m["m5"]!.marked).toBe(false);
    expect(m["m6"]!.label.endsWith(", made by <script>alert(4)</script>")).toBe(true);
    expect(m["m7"]!.label.endsWith(", made by Nathan")).toBe(true);
    expect(m["m7"]!.pencil).toBe(true);
    expect(m["m8"]!.label).not.toMatch(/made by/);
    expect(m["m8"]!.marked).toBe(false);
    expect(m["m9"]!.label.endsWith(", made by 12345")).toBe(true);
    expect(m["m10"]!.label.endsWith(`, made by ${"x".repeat(80)}`)).toBe(true);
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
    for (const id of ["f1", "f2", "f3", "f4", "f5", "f6", "f7"]) expect(m[id]!.marked, id).toBe(true);
    expect(Object.entries(m).filter(([, o]) => o.pencil).map(([id]) => id).sort()).toEqual(["f1", "f5", "f7"]);
    // the site's own data: a pencil exactly where the data says machine: false
    const real_ = marks(render(real));
    for (const t of real.things) if (real_[t.id]) expect(real_[t.id]!.pencil, t.id).toBe(t.machine === false);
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

describe("the generated files are current", () => {
  test("wall-layout.css is layout-css.mjs's output", () => {
    expect(readFileSync(new URL("../../src/wall/wall-layout.css", import.meta.url), "utf8")).toBe(layoutCss());
  });
  test("glyphs-live.js is glyphs-live.mjs's output", () => {
    expect(readFileSync(new URL("../../src/wall/glyphs-live.js", import.meta.url), "utf8")).toBe(widthsModule());
  });
});
