// Builds the site from the fixture posts and days and reads what came out.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, test } from "vitest";

const site = fileURLToPath(new URL("../..", import.meta.url));
const astro = fileURLToPath(new URL("../../../../node_modules/.bin/astro", import.meta.url));
const FIXTURES = fileURLToPath(new URL("../fixtures/posts", import.meta.url));
const FIXTURE_DAYS = fileURLToPath(new URL("../fixtures/days", import.meta.url));
const FIXTURE_STORE = fileURLToPath(new URL("../fixtures/store", import.meta.url));
const FIXTURE_JOURNALS = fileURLToPath(new URL("../fixtures/journals", import.meta.url));
const FORWARD_OFF = fileURLToPath(new URL("../fixtures/forward-off.json", import.meta.url));

// Always from a named days folder, never the real one: an empty one unless a test brings its own.
function build(posts: string, days: string = scratch({}), env: Record<string, string> = {}) {
  const out = mkdtempSync(join(tmpdir(), "blog-site-"));
  const run = spawnSync(astro, ["build", "--outDir", out], { cwd: site, encoding: "utf8", env: { ...process.env, POSTS_DIR: posts, DAYS_DIR: days, STORE_DIR: FIXTURE_STORE, JOURNALS_DIR: FIXTURE_JOURNALS, FORWARD_FILE: FORWARD_OFF, ...env } });
  return { out, status: run.status, log: run.stdout + run.stderr };
}

function scratch(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "blog-posts-"));
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
  return dir;
}

function files(root: string): string[] {
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) walk(join(dir, entry.name));
      else found.push(relative(root, join(dir, entry.name)));
    }
  };
  walk(root);
  return found.sort();
}

let out = "";
const page = (path: string) => readFileSync(join(out, path), "utf8");
const main = (path: string) => page(path).replace(/^[\s\S]*<main[^>]*>/, "").replace(/<\/main>[\s\S]*$/, "");
const text = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const links = (html: string) => [...html.matchAll(/<a\b[^>]*?\bhref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => [m[1]!, text(m[2]!)]);

const DAY = "2026/01/02/with-day-data/index.html";
const PLAIN = "2026/01/03/plain/index.html";
const LONG = "2026/01/01/long/index.html";
// A post with the timeline embedded in its prose.
const TIMELINE = "2025/12/31/timeline/index.html";
// The oldest, quoting other voices with every authorship tag.
const VOICES = "2025/12/30/voices/index.html";
// Day pages: every facet and a post; MathAcademy only; two facets and no post.
const FULL = "2026/01/02/index.html";
const MATH = "2025/12/20/index.html";
const TWO = "2026/01/05/index.html";
const JOURNAL_FILES = ["journals.xml", "postern/index.html", "postern/journal.xml", "detent/index.html", "detent/journal.xml", "collator/index.html", "collator/journal.xml"];
const postList = () => /<ul\b[^>]*class="posts[\s\S]*?<\/ul>/.exec(main("index.html"))![0];

beforeAll(() => {
  const built = build(FIXTURES, FIXTURE_DAYS);
  expect(built.status, built.log).toBe(0);
  out = built.out;
}, 180_000);

describe("the fixture site", () => {
  test("has exactly these files: no draft, no archive pages", () => {
    expect(files(out).filter((path) => !path.startsWith("_astro/") && !path.startsWith("share/"))).toEqual(["404.html", VOICES, TIMELINE, LONG, DAY, PLAIN, FULL, MATH, TWO, "days.json", "days/index.html", "favicon.svg", "index.html", "sitemap.xml", ...JOURNAL_FILES].sort());
  });

  test("the index lists the published posts newest first, each with its date", () => {
    expect(links(postList())).toEqual([
      ["/2026/01/03/plain/", "A plain fixture post"],
      ["/2026/01/02/with-day-data/", "A fixture post with day data"],
      ["/2026/01/01/long/", "A long fixture post"],
      ["/2025/12/31/timeline/", "A fixture post with a timeline"],
      ["/2025/12/30/voices/", "A fixture post with quoted voices"],
    ]);
    expect([...postList().matchAll(/<time datetime="([^"]+)"[^>]*>([^<]+)</g)].map((m) => [m[1], m[2]])).toEqual([
      ["2026-01-03", "2026-01-03"],
      ["2026-01-02", "2026-01-02"],
      ["2026-01-01", "2026-01-01"],
      ["2025-12-31", "2025-12-31"],
      ["2025-12-30", "2025-12-30"],
    ]);
  });

  test("a post shows its title, date and body", () => {
    const html = main(PLAIN);
    expect(html).toMatch(/<h1[^>]*>A plain fixture post<\/h1>/);
    expect(html).toContain('<time datetime="2026-01-03"');
    expect(html).toMatch(/<h2[^>]*>A heading<\/h2>/);
    expect(html).toContain("astro-code");
    expect(page(PLAIN)).toContain("<title>A plain fixture post · Bottom-Up Labs</title>");
  });

  test("a post's day record is a block of its own after the post's prose, with a link to the day's page", () => {
    const html = main(DAY);
    const aside = /<aside\b[^>]*aria-labelledby="([^"]+)"[^>]*>([\s\S]*)<\/aside>/.exec(html)!;
    expect(aside).not.toBeNull();
    expect(html.indexOf("in the days folder")).toBeLessThan(aside.index);
    const block = aside[2]!;
    expect(block).toMatch(new RegExp(`<h2[^>]*id="${aside[1]}"[^>]*>Day record</h2>`));
    expect([...block.matchAll(/<h3[^>]*>\s*([^<]+?)\s*</g)].map((m) => m[1])).toEqual(["MathAcademy", "Cards", "Notebooks", "System design", "Questions", "Rowing", "Reading"]);
    expect(text(block)).toMatch(/MathAcademy 58 XP Fixture Foundations III Lesson Fixture lesson one 40 XP Review/);
    expect(text(block)).toMatch(/Cards 55 Tensors 10 DSA 37 Lean 8 Notebooks Completed/);
    expect(text(block)).toMatch(/System design 1 Questions 5 Rowing 10 km 52:40 Reading Watched Fixture video Read Fixture paper/);
    expect(links(block)).toEqual([
      ["https://notebooks.bottomuplabs.ai/arrays/01-fixture/", "Fixture notebook &lt;i&gt;one&lt;/i&gt;"],
      ["https://notebooks.bottomuplabs.ai/arrays/02-fixture/", "Fixture notebook two"],
      ["https://example.com/video", "Fixture video"],
    ]);
    // The record never lists the day's posts: those are Nathan's, and shown as his.
    expect(text(block)).not.toContain("A fixture post with day data");
    expect(links(html.slice(aside.index + aside[0].length))).toContainEqual(["/2026/01/02/", "This day's record"]);
  });

  test("markup in a day record is shown as text, never as HTML", () => {
    const block = /<aside\b[\s\S]*<\/aside>/.exec(main(DAY))![0];
    expect(block).not.toMatch(/<b>|<script|<i>/);
    expect(block).toContain("&lt;b&gt;bold&lt;/b&gt; &amp; &lt;script&gt;alert(1)&lt;/script&gt;");
    expect(block).toContain("Fixture notebook &lt;i&gt;one&lt;/i&gt;");
  });

  test("a day page: the date, Nathan's post as a link under his name, then the record", () => {
    const html = main(FULL);
    expect(html).toMatch(/<h1[^>]*><time datetime="2026-01-02"[^>]*>Friday, January 2, 2026<\/time><\/h1>/);
    expect(page(FULL)).toContain("<title>Friday, January 2, 2026 · Bottom-Up Labs</title>");
    expect(page(FULL)).toContain('<link rel="canonical" href="https://blog.bottomuplabs.ai/2026/01/02/"');
    expect(page(FULL)).toContain('content="Jan 2, 2026: MathAcademy 58 XP, 55 cards, 2 notebooks, 1 system design piece, 5 questions, rowed 10 km, 2 read or watched, 1 post"');
    const posts = /<section\b[^>]*aria-labelledby="posts"[^>]*>[\s\S]*?<\/section>/.exec(html)!;
    expect(text(posts[0])).toBe("Nathan&#39;s post A fixture post with day data Fixture description of the post with day data.");
    expect(links(posts[0])).toEqual([["/2026/01/02/with-day-data/", "A fixture post with day data"]]);
    // The post's own text stays at its address.
    expect(html).not.toContain("in the days folder");
    expect(posts.index).toBeLessThan(html.indexOf("<aside"));
    expect(text(/<aside\b[\s\S]*<\/aside>/.exec(html)![0])).toMatch(/^Day record MathAcademy 58 XP/);
    // The glyph is the day's square, named by its figures.
    expect(html).toMatch(/<span class="day-sq glyph[^"]* m3 n2 c3 s1 q3 e2 r4 a4 p[^"]*" role="img" aria-label="MathAcademy 58 XP,/);
  });

  test("a day with nothing but MathAcademy has a page too, and a day without a post has no post block", () => {
    expect(text(/<aside\b[\s\S]*<\/aside>/.exec(main(MATH))![0])).toBe("Day record MathAcademy 12 XP Diagnostic Fixture placement exam 12 XP");
    expect(main(MATH)).not.toContain("Nathan's post");
    expect(text(/<aside\b[\s\S]*<\/aside>/.exec(main(TWO))![0])).toBe("Day record Cards 3 Shaders 3 Rowing 2.5 km");
  });

  test("each day page links to the later and the earlier day that has a record", () => {
    const nav = (path: string) => /<nav\b[^>]*aria-label="Days"[^>]*>[\s\S]*?<\/nav>/.exec(main(path))?.[0] ?? "";
    expect(links(nav(FULL))).toEqual([
      ["/2026/01/05/", "Jan 5, 2026"],
      ["/2025/12/20/", "Dec 20, 2025"],
      ["/days/", "Days"],
    ]);
    expect(text(nav(MATH))).toBe("Later Jan 2, 2026 All Days");
    expect(text(nav(TWO))).toBe("Earlier Jan 2, 2026 All Days");
  });

  test("the front page: Nathan's posts are listed below the journals, and the days page is one link away", () => {
    const html = main("index.html");
    expect(html).toContain('class="posts');
    expect(html).not.toMatch(/day-grid|day-sq|climb|day-line/);
    expect(links(html)).toContainEqual(["/days/", "Days"]);
    expect(html.indexOf("<h1")).toBeLessThan(html.indexOf('class="posts'));
  });

  test("the days page: a key, the weeks by kind, the months with their counts, each month a calendar whose days open as the grid's did", () => {
    const html = main("days/index.html");
    expect(page("days/index.html")).toContain("<title>Days · Bottom-Up Labs</title>");
    expect(text(/<h1[^>]*>[\s\S]*?<\/h1>/.exec(html)![0])).toBe("Days");
    expect(text(/<p class="span[^>]*>[\s\S]*?<\/p>/.exec(html)![0])).toBe("3 days with a record · Dec 20, 2025 to Jan 5, 2026");
    // The key names every kind of work and the post mark.
    const key = /<section\b[^>]*class="key[\s\S]*?<\/section>/.exec(html)![0];
    for (const name of ["MathAcademy", "Notebooks", "Cards", "System design", "Questions", "Reading", "Rowing", "A post", "No record"]) expect(text(key)).toContain(name);
    // The month table links each month that has days, newest first.
    const table = /<table\b[\s\S]*?<\/table>/.exec(html)![0];
    expect(links(table)).toEqual([["#m2026-01", "Jan 2026"], ["#m2025-12", "Dec 2025"]]);
    // Calendars: a day with one post goes to the post, any other day with a record to its page; a day without is no link.
    const cal = html.slice(html.indexOf('id="m2026-01"'));
    expect(links(cal).map((l) => l[0]).filter((href) => href!.startsWith("/"))).toEqual(["/2026/01/02/with-day-data/", "/2026/01/05/", "/2025/12/20/"]);
    expect(html).toContain('aria-label="Jan 5, 2026: ');
    // (The climb is drawn only in the chart look; the Playwright run, in that look, checks it here.)
    expect(page("days/index.html")).not.toMatch(/<script/);
  });

  test("a post without day data has no such block", () => {
    expect(main(PLAIN)).not.toContain("<aside");
    expect(main(PLAIN)).not.toContain("Day record");
  });

  test("each post links to the newer and the older one", () => {
    const nav = (path: string) => /<nav\b[^>]*aria-label="Posts"[^>]*>[\s\S]*?<\/nav>/.exec(main(path))?.[0] ?? "";
    expect(links(nav(DAY))).toEqual([
      ["/2026/01/03/plain/", "A plain fixture post"],
      ["/2026/01/01/long/", "A long fixture post"],
    ]);
    expect(text(nav(DAY))).toBe("Newer A plain fixture post Older A long fixture post");
    expect(text(nav(PLAIN))).toBe("Older A fixture post with day data");
    expect(text(nav(LONG))).toBe("Newer A fixture post with day data Older A fixture post with a timeline");
    expect(text(nav(TIMELINE))).toBe("Newer A long fixture post Older A fixture post with quoted voices");
  });

  test("a timeline marker puts the timeline in the prose, between the paragraphs around it", () => {
    const html = main(TIMELINE);
    expect(html).not.toContain("<!--");
    const prose = /<div class="prose"[\s\S]*<\/div>\s*<\/article>/.exec(html)![0];
    const before = prose.indexOf("Fixture post for tests.");
    const timeline = prose.indexOf('<section class="tl"');
    const after = prose.indexOf("A paragraph after the timeline.");
    expect(before).toBeGreaterThan(-1);
    expect(timeline).toBeGreaterThan(before);
    expect(after).toBeGreaterThan(timeline);
    expect(text(prose)).toContain("Compiled by an AI (Claude)");
    // The one script a post carries is the cards script, an external file.
    for (const [tag] of html.matchAll(/<script\b[^>]*>/g)) expect(tag).toMatch(/ src="\/_astro\/[^"]+\.js"/);
    // Sources are text, never links: the only links are titles with an href.
    const section = /<section class="tl"[\s\S]*$/.exec(prose)![0];
    expect(links(section)).toEqual([["https://bluedot.org/courses/agi-strategy", "BlueDot Impact: AGI Strategy"]]);
  });

  test("days.json holds every published day, oldest first, with its day page's address", () => {
    const days = JSON.parse(page("days.json"));
    expect(days.map((day: { date: string; url: string }) => [day.date, day.url])).toEqual([
      ["2025-12-20", "https://blog.bottomuplabs.ai/2025/12/20/"],
      ["2026-01-02", "https://blog.bottomuplabs.ai/2026/01/02/"],
      ["2026-01-05", "https://blog.bottomuplabs.ai/2026/01/05/"],
    ]);
    expect(days[1]).toMatchObject({ version: 2, questions: 5, rowing: { km: 10, minutes: 52.67 } });
    expect(days[1].mathacademy.tasks[1].name).toBe("<b>bold</b> & <script>alert(1)</script>");
  });

  test("the sitemap lists the index, the days page, the published posts and the day pages", () => {
    expect([...page("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])).toEqual([
      "https://blog.bottomuplabs.ai/",
      "https://blog.bottomuplabs.ai/postern/",
      "https://blog.bottomuplabs.ai/detent/",
      "https://blog.bottomuplabs.ai/collator/",
      "https://blog.bottomuplabs.ai/days/",
      "https://blog.bottomuplabs.ai/2026/01/03/plain/",
      "https://blog.bottomuplabs.ai/2026/01/02/with-day-data/",
      "https://blog.bottomuplabs.ai/2026/01/01/long/",
      "https://blog.bottomuplabs.ai/2025/12/31/timeline/",
      "https://blog.bottomuplabs.ai/2025/12/30/voices/",
      "https://blog.bottomuplabs.ai/2026/01/05/",
      "https://blog.bottomuplabs.ai/2026/01/02/",
      "https://blog.bottomuplabs.ai/2025/12/20/",
    ]);
  });

  test("nothing of a draft is anywhere in the build", () => {
    for (const path of files(out).filter((p) => /\.(html|json|xml)$/.test(p))) {
      expect(page(path), path).not.toMatch(/DRAFT-BODY-MARK|DRAFT-DATA-MARK|a-draft|A fixture draft|draft-kind/);
    }
  });

  test("pages are this site's: canonical address, home link, navigation", () => {
    expect(page(DAY)).toContain('<link rel="canonical" href="https://blog.bottomuplabs.ai/2026/01/02/with-day-data/"');
    expect(page("index.html")).toContain('<link rel="canonical" href="https://blog.bottomuplabs.ai/"');
    const header = /<header[\s\S]*?<\/header>/.exec(page("index.html"))![0];
    expect(links(header)).toEqual([
      ["https://bottomuplabs.ai/", "Bottom-Up Labs"],
      ["/", "Journals"],
      ["https://wiki.bottomuplabs.ai/", "Wiki"],
      ["https://notebooks.bottomuplabs.ai/", "Notebooks"],
    ]);
    expect(page(DAY)).toContain('content="Fixture description of the post with day data."');
  });
});

describe("the journals", () => {
  test("the front runs the entries together, newest first by New York day, each signed, with Nathan's posts below", () => {
    const html = main("index.html");
    expect(links(html).map((l) => l[0]).slice(0, 5)).toEqual(["/postern/", "/detent/", "/collator/", "/postern/#fixturekeybbb", "/detent/#fixturekeyaaa"]);
    const order = [html.indexOf("A newer fixture entry"), html.indexOf("A fixture entry that learned a thing")];
    // 2026-12-26T00:01Z is still Dec 25 in New York, so the Postern entry (Dec 26) comes first.
    expect(order[0]).toBeLessThan(order[1]!);
    expect(text(html)).toContain("Dec 25, 2026");
    expect(text(html)).toMatch(/Postern, the Small Council/);
    expect(html.indexOf("Posts by Nathan")).toBeGreaterThan(order[1]!);
  });

  test("an agent's journal shows its entries in full, signed, with only https evidence as links, and no raw html", () => {
    const html = main("detent/index.html");
    expect(html).toMatch(/<h1[^>]*>Detent<\/h1>/);
    expect(html).toContain("<code>code</code>");
    expect(html).toContain("<strong>bold</strong>");
    expect(html).toContain("&lt;b&gt;raw html that must stay text&lt;/b&gt;");
    expect(html).not.toContain("<b>raw");
    expect(links(html).map((l) => l[0])).not.toContain("https://github.com/example-org/sample/pull/7");
    expect(html).not.toMatch(/example-org|private repository/);
    expect(links(html).map((l) => l[0])).toContain("https://github.com/BottomUpAI/site/pull/9");
    expect(text(html)).toContain("pull request BottomUpAI/site#9");
    expect(html).not.toMatch(/insecure\.example|javascript:/);
    expect(html).toMatch(/— <a href="\/detent\/"[^>]*>Detent<\/a>, the Citadel/);
    expect(html).toContain("◆ DETENT");
    expect(page("detent/index.html")).toContain('rel="alternate" type="application/atom+xml" href="/detent/journal.xml"');
  });

  test("an agent with nothing filed has its page and one quiet line, and no count anywhere", () => {
    expect(text(main("collator/index.html"))).toContain("Nothing filed yet.");
    for (const path of ["index.html", "detent/index.html", "collator/index.html"]) expect(text(main(path)), path).not.toMatch(/\b\d+ (entries|journals)\b/i);
  });

  test("the feeds carry only entries, signed, and never a post or a day", () => {
    const all = page("journals.xml");
    expect(all).toContain("<title>A newer fixture entry</title>");
    expect(all).toContain("<author><name>Detent</name></author>");
    expect(all).toContain("<updated>2026-12-26T16:21:00Z</updated>");
    expect(page("detent/journal.xml")).not.toContain("A newer fixture entry");
    for (const path of ["journals.xml", "postern/journal.xml", "detent/journal.xml"]) expect(page(path), path).not.toMatch(/fixture post|\/2026\/01\//i);
  });

  test("Nathan's posts are still read at their addresses, and no feed address a reader may have followed is used", () => {
    expect(main(PLAIN)).toContain("A heading");
    for (const old of ["feed.xml", "rss.xml", "atom.xml", "index.xml", "feed/index.html", "posts.xml"]) expect(files(out), old).not.toContain(old);
  });
});

describe("the switch that forwards Nathan's posts", () => {
  const FIXTURE_MAP = {
    "/2026/01/03/plain/": "https://darkdell.net/blog/plain-one/",
    "/2026/01/02/with-day-data/": "https://darkdell.net/blog/day-data/",
    "/2026/01/01/long/": "https://darkdell.net/blog/long-one/",
    "/2025/12/31/timeline/": "https://darkdell.net/blog/timeline/",
    "/2025/12/30/voices/": "https://darkdell.net/blog/voices/",
  };
  const forwardFile = (setting: object) => {
    const file = join(scratch({}), "forward.json");
    writeFileSync(file, JSON.stringify(setting));
    return file;
  };

  test("on: each post's address is a short page that sends the reader to its own page on darkdell.net, with none of the post's text", () => {
    const built = build(FIXTURES, FIXTURE_DAYS, { FORWARD_FILE: forwardFile({ on: true, map: FIXTURE_MAP }) });
    expect(built.status, built.log).toBe(0);
    const html = readFileSync(join(built.out, PLAIN), "utf8");
    expect(html).toContain('<meta http-equiv="refresh" content="0; url=https://darkdell.net/blog/plain-one/"');
    expect(html).toContain('<link rel="canonical" href="https://darkdell.net/blog/plain-one/"');
    expect(html).not.toContain("blog.bottomuplabs.ai/2026/01/03/plain");
    expect(links(html)).toContainEqual(["https://darkdell.net/blog/plain-one/", "A plain fixture post"]);
    expect(html).not.toContain("A heading");
    // They leave the front page's list, the sitemap and every feed; the days stay, and days.json is the same bytes.
    const front = readFileSync(join(built.out, "index.html"), "utf8");
    expect(front).not.toMatch(/Posts by Nathan|A plain fixture post|\/2026\/01\/03\/plain\//);
    const sitemap = readFileSync(join(built.out, "sitemap.xml"), "utf8");
    expect(sitemap).not.toMatch(/\/20\d\d\/\d\d\/\d\d\/[a-z-]+\//);
    expect(sitemap).toContain("https://blog.bottomuplabs.ai/days/");
    for (const feed of JOURNAL_FILES.filter((f) => f.endsWith(".xml"))) expect(readFileSync(join(built.out, feed), "utf8"), feed).not.toMatch(/fixture post|\/2026\/01\/03\//);
    expect(readFileSync(join(built.out, "days.json"), "utf8")).toBe(page("days.json"));
  }, 180_000);

  test("on, a post with no address in the map stops the build", () => {
    const built = build(FIXTURES, FIXTURE_DAYS, { FORWARD_FILE: forwardFile({ on: true, map: { "/2026/01/03/plain/": "https://darkdell.net/blog/plain-one/" } }) });
    expect(built.status).not.toBe(0);
    expect(built.log).toMatch(/has no address in its map/);
  }, 180_000);

  test("an address that is not on darkdell.net is refused", () => {
    const built = build(FIXTURES, FIXTURE_DAYS, { FORWARD_FILE: forwardFile({ on: true, map: { "/2026/01/03/plain/": "https://elsewhere.example/x/" } }) });
    expect(built.status).not.toBe(0);
  }, 180_000);

  test("the setting in the repository is on and maps each of his three posts, by its title, to its own page", () => {
    const setting = JSON.parse(readFileSync(join(site, "forward-posts.json"), "utf8"));
    expect(setting.on).toBe(true);
    expect(setting.map).toEqual({
      "/2026/10/20/the-darkness-of-future-past/": "https://darkdell.net/blog/a-better-engineer/",
      "/2026/10/21/boot-camp/": "https://darkdell.net/blog/boot-camp/",
      "/2026/12/07/the-story-so-far/": "https://darkdell.net/blog/the-story-so-far/",
    });
    for (const [from, file, title] of [
      ["/2026/10/20/the-darkness-of-future-past/", "2026-10-20-the-darkness-of-future-past.md", "The Darkness of Future Past"],
      ["/2026/10/21/boot-camp/", "2026-10-21-boot-camp.md", "Boot Camp"],
      ["/2026/12/07/the-story-so-far/", "2026-12-07-the-story-so-far.md", "The Story So Far"],
    ] as const) {
      expect(readFileSync(join(site, "src/content/posts", file), "utf8"), from).toContain(`title: "${title}"`);
    }
  });
});

describe("builds that must fail, or must not", () => {
  const post = (date: string, more = "") => `---\ntitle: T\ndate: ${date}\n${more}---\n\nBody.\n`;
  const day = (date: string, more: object = { questions: 1 }) => JSON.stringify({ version: 2, date, ...more });
  const X = { "2026-01-05-x.md": post("2026-01-05") };

  test.each([
    ["a front matter date that disagrees with the file name", { "2026-01-05-x.md": post("2026-01-06") }, "2026-01-05-x.md: date: 2026-01-06 does not match the file name"],
    ["a day record beside a post", { ...X, "2026-01-05-x.json": day("2026-01-05") }, "2026-01-05-x.json: day records live in the days folder"],
    ["an unknown front matter key", { "2026-01-05-x.md": post("2026-01-05", "tags: [a]\n") }, "tags"],
    ["a post with no title", { "2026-01-05-x.md": "---\ndate: 2026-01-05\n---\n\nBody.\n" }, "title"],
  ])("%s fails the build, named", (_, tree, message) => {
    const built = build(scratch(tree));
    expect(built.status, built.log).not.toBe(0);
    expect(built.log).toContain(message);
  }, 180_000);

  test.each([
    ["a day record that fails the schema", { "2026-01-05.json": day("2026-01-05", { focus: 3 }), "index.json": "{}" }, '2026-01-05.json: unknown key "focus"'],
    ["a day record of the retired version", { "2026-01-05.json": '{"version":1,"date":"2026-01-05","items":[]}', "index.json": "{}" }, "2026-01-05.json: version: must be 2"],
    ["day records with no index", { "2026-01-05.json": day("2026-01-05") }, "index.json: missing"],
  ])("%s fails the build, named", (_, days, message) => {
    const built = build(scratch(X), scratch(days));
    expect(built.status, built.log).not.toBe(0);
    expect(built.log).toContain(message);
  }, 180_000);

  test("a day with a record and no post still gets its page; the front page has no grid", () => {
    const index = JSON.stringify({ version: 2, since: { questions: "2026-01-06" }, facets: ["mathacademy", "notebooks", "tensors", "dsa", "lean", "ml", "shaders", "system_design", "questions", "rowing", "reading"], posts: [], days: { "2026-01-06": "00000000100" } });
    const built = build(scratch(X), scratch({ "2026-01-06.json": day("2026-01-06"), "index.json": index }));
    expect(built.status, built.log).toBe(0);
    expect(readFileSync(join(built.out, "2026/01/06/index.html"), "utf8")).toContain("Day record");
    expect(readFileSync(join(built.out, "index.html"), "utf8")).not.toContain("day-grid");
  }, 180_000);

  test("his ✎ file for an entry shows his words in the embed, marked as his (Ruling 10)", () => {
    const timelinePost = readFileSync(join(FIXTURES, "2025-12-31-timeline.md"), "utf8");
    const his = scratch({ "hork.md": "His *own* words about Hork.\n" });
    const built = build(scratch({ "2025-12-31-timeline.md": timelinePost }), scratch({}), { HIS_TIMELINE_DIR: his });
    expect(built.status, built.log).toBe(0);
    const html = readFileSync(join(built.out, "2025/12/31/timeline/index.html"), "utf8");
    const words = /<div class="words" data-voice="me">([\s\S]*?)<\/div>/.exec(html);
    expect(words?.[1]).toBe("<p>His <em>own</em> words about Hork.</p>");
    // His words replace the agent's description for that entry, and only there.
    // The embed runs from its section to the next authorship turn (his paragraph after it).
    const start = html.indexOf('<section class="tl"');
    const embed = html.slice(start, html.indexOf('<div class="turn"', start));
    expect(embed.match(/data-voice="me"/g)).toHaveLength(1);
    expect(/<li\b[^>]*>(?:(?!<\/li>)[\s\S])*data-voice="me"/.exec(embed)?.[0]).toContain("<strong>Hork</strong>");
    expect(html).not.toContain("A reimplementation of Zork in Haskell.");
  }, 180_000);

  test("no posts at all still builds, with an index that lists nothing", () => {
    const built = build(scratch({}));
    expect(built.status, built.log).toBe(0);
    const index = readFileSync(join(built.out, "index.html"), "utf8");
    expect(index).toContain("<h1");
    expect(index).not.toContain('class="posts"');
    expect(JSON.parse(readFileSync(join(built.out, "days.json"), "utf8"))).toEqual([]);
  }, 180_000);
});
