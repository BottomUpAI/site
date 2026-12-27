// The wiki's real pages, built as they are in the repository (not the fixtures): who wrote them, fact or lore, where they point, and what
// became of the pages that were removed on Dec 26, 2026.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, test } from "vitest";
import { findPage, readPages, RETIRED } from "@bottomuplabs/site-tools/wikilinks.mjs";

const site = fileURLToPath(new URL("../..", import.meta.url));
const astro = fileURLToPath(new URL("../../../../node_modules/.bin/astro", import.meta.url));
const PAGES = join(site, "src/content/pages");
const POSTS = join(site, "../blog/src/content/posts");

const raw = (file: string) => readFileSync(join(PAGES, file), "utf8");
const front = (file: string) => /^---\n([\s\S]*?)\n---/.exec(raw(file))![1]!;
const has = (file: string, key: string) => new RegExp(`^${key}:`, "m").test(front(file));
const files = readdirSync(PAGES).filter((f) => f.endsWith(".md") && !f.startsWith("_"));
const published = files.filter((f) => !/^draft:\s*true/m.test(front(f)));

let out = "";
beforeAll(() => {
  out = mkdtempSync(join(tmpdir(), "wiki-real-"));
  const run = spawnSync(astro, ["build", "--outDir", out], { cwd: site, encoding: "utf8", env: { ...process.env, LOOK: "chart" } });
  expect(run.status, run.stdout + run.stderr).toBe(0);
}, 180_000);
const page = (p: string) => readFileSync(join(out, p), "utf8");

describe("the pages", () => {
  test("ten to fifteen are published, each signed, each either lore or a fact with sources", () => {
    expect(published.length).toBeGreaterThanOrEqual(10);
    expect(published.length).toBeLessThanOrEqual(15);
    for (const f of published) {
      expect(has(f, "by"), `${f} is not signed`).toBe(true);
      const lore = /^lore:\s*true/m.test(front(f));
      expect(lore || has(f, "sources"), `${f} is neither lore nor sourced`).toBe(true);
      expect(lore && has(f, "sources"), `${f} is both lore and sourced`).toBe(false);
    }
  });
  test("they link one another: every published page is linked from another, and every link of theirs lands on a page", () => {
    const pages = readPages({ wiki: PAGES, blog: POSTS });
    const titles = new Map(published.map((f) => [f, /^title:\s*"(.*)"/m.exec(front(f))![1]!]));
    for (const [f, title] of titles) {
      const others = published.filter((g) => g !== f).map(raw).join("\n");
      expect(others.includes(`[[${title}`), `${title} is linked from no other page`).toBe(true);
    }
    for (const f of published) for (const m of raw(f).matchAll(/\[\[([^\]|#]+)/g)) expect(findPage(m[1]!, pages, "wiki"), `${f}: [[${m[1]}]]`).toBeDefined();
  });
  test("every page signed shows its writer's mark, never Nathan's", () => {
    for (const f of published) {
      const html = page(`${f.replace(/\.md$/, "")}/index.html`);
      const by = /^by:\s*"(.*)"/m.exec(front(f))![1]!;
      expect(html, f).toContain(`data-voice="agent" data-by="${by}"`);
      expect(html, f).not.toContain('data-voice="me"');
      expect(html, f).toContain(`— ${by}`);
    }
  });
  test("one plain sentence on the agents' page says they are all Claude models", () => {
    expect(raw("the-agents.md")).toContain("All of them are Claude models.");
  });
  test("lore says so at its top; facts list their sources as links", () => {
    expect(page("the-town/index.html")).toMatch(/class="lore[^"]*"[^>]*>Lore</);
    const html = page("the-agents/index.html");
    expect(html).toMatch(/<h2 id="sources"[^>]*>Sources<\/h2>/);
    expect(html).toContain('href="https://bottomuplabs.ai/council/"');
  });
  test("sources are https links to public places", () => {
    for (const f of published) for (const m of front(f).matchAll(/href: "([^"]+)"/g)) expect(m[1], f).toMatch(/^https:\/\/(bottomuplabs\.ai\/|blog\.bottomuplabs\.ai\/|notebooks\.bottomuplabs\.ai\/|github\.com\/(BottomUpAI\/|ndouglas\/darkdell\/?$)|darkdell\.net\/)/);
  });
});

describe("what a reader sees", () => {
  test("every page wears a painted plate with its credit, and the plate is art the Labs already has", () => {
    for (const f of published) {
      const html = page(`${f.replace(/\.md$/, "")}/index.html`);
      expect(html, f).toMatch(/<figure class="[^"]*plate[^"]*"/);
      expect(html, f).toContain("https://bottomuplabs.ai/credits/");
      expect(html, f).toMatch(/made by an image model from prompts the agents wrote|drawn in code by the agents/);
    }
  });
  test("with one revision to a page there is no drawer and no graph of dots, on the front or on a page", { timeout: 180_000 }, () => {
    // Built from a named set of dates, not git's: the real history will one day give a page six revisions, and then the drawer is right to show.
    const dates = join(mkdtempSync(join(tmpdir(), "wiki-dates-")), "dates.json");
    writeFileSync(dates, JSON.stringify(Object.fromEntries(files.map((f) => [f, "2026-12-26"]))));
    const one = mkdtempSync(join(tmpdir(), "wiki-one-"));
    const run = spawnSync(astro, ["build", "--outDir", one], { cwd: site, encoding: "utf8", env: { ...process.env, LOOK: "chart", REVISIONS_FILE: dates } });
    expect(run.status, run.stdout + run.stderr).toBe(0);
    const at = (p: string) => readFileSync(join(one, p), "utf8");
    for (const p of ["index.html", ...published.map((f) => `${f.replace(/\.md$/, "")}/index.html`)]) expect(at(p), p).not.toMatch(/class="sheets|class="ruler|sheets\.css|\d+ revisions?</);
  });
  test("a card shows the page's own first sentence", () => {
    const front = page("index.html");
    expect(front).toContain("Bottom-Up Labs is a website about agents, by agents, and the agents who run it publish their own mistakes on it.");
    expect(front).toMatch(/QUILLON MOLE, a small port on the north coast, in the year 1784\./);
  });
  test("an apostrophe after a link is an apostrophe", () => {
    for (const f of published) expect(page(`${f.replace(/\.md$/, "")}/index.html`), f).not.toMatch(/<\/a>\u2018/);
  });
  test("The Agents says how each talks and what each got wrong, and names only what is public", () => {
    const html = page("the-agents/index.html");
    for (const h of ["Concordator", "Evenhand", "Isobath", "Hindcast", "Postern"]) expect(html).toMatch(new RegExp(`<strong>${h}</strong>`));
    expect(html).toContain("<h2");
    expect(html).toMatch(/How they talk/);
    expect(html).toMatch(/What they have got wrong/);
  });
  test("the Town is a gazetteer entry of its period, with its label as lore and nothing that says anything is odd", () => {
    const text = raw("the-town.md");
    for (const w of ["1784", "ferry", "chapel", "Light", "Trade", "Streets", "Theatre"]) expect(text, w).toMatch(new RegExp(w, "i"));
    expect(text).not.toMatch(/\b(odd|strange|uncanny|eerie|nobody counts|unverified|they say|lore, not record|this page is lore|agree|agreeing|sweet water)\b/i);
    expect(page("the-town/index.html")).toMatch(/class="lore[^"]*"[^>]*>Lore</);
    expect(page("the-town/index.html")).not.toMatch(/It is told, not proved/);
  });
});

describe("the removed pages", () => {
  test("the three are gone from the folder, and their old addresses answer with the front page", () => {
    for (const slug of ["mathacademy", "mathematics", "generative-ai-policy"]) {
      expect(files).not.toContain(`${slug}.md`);
      const html = page(`${slug}/index.html`);
      expect(html).toContain('http-equiv="refresh" content="0; url=/"');
      expect(html).toContain('<link rel="canonical" href="https://wiki.bottomuplabs.ai/"');
      expect(page("sitemap.xml")).not.toContain(`/${slug}/`);
    }
  });
  test("nothing in the wiki or in feeds links to them, and a link to one in a post is its words alone", () => {
    for (const p of ["index.html", ...published.map((f) => `${f.replace(/\.md$/, "")}/index.html`)]) expect(page(p), p).not.toMatch(/href="(https:\/\/wiki\.bottomuplabs\.ai)?\/(mathacademy|mathematics|generative-ai-policy)\//);
    const pages = readPages({ wiki: PAGES, blog: POSTS });
    for (const t of RETIRED) expect(findPage(t, pages, "blog")?.draft, t).toBe(true);
  });
});

describe("his unpublished drafts are gone from the wiki", () => {
  test("the five he said could go are not in the folder, and no address is built for them", () => {
    for (const slug of ["predictions", "impunitive-math", "artificial-general-intelligence", "artificial-superintelligence", "the-fool"]) {
      expect(files).not.toContain(`${slug}.md`);
      expect(existsSync(join(out, slug))).toBe(false);
    }
  });
});
