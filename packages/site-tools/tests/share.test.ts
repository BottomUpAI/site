import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, expect, test } from "vitest";
import { shareSite } from "../share/integration.mjs";
import { cardFor } from "../share/rules.mjs";
import { cardKey, drawCard, renderCard } from "../share/compose.mjs";

const script = fileURLToPath(new URL("../check-share.mjs", import.meta.url));
const gate = (dir: string) => {
  const r = spawnSync(process.execPath, [script, dir], { encoding: "utf8" });
  return { status: r.status, out: r.stdout + r.stderr };
};
const page = (path: string, title: string) =>
  `<!doctype html><html><head><title>${title}</title><link rel="canonical" href="https://bottomuplabs.ai${path}"><meta property="og:title" content="${title} · Bottom-Up Labs"></head><body><h1>${title}</h1></body></html>`;

let dir: string;
beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "share-"));
  const pages: Record<string, string> = { "/": "Bottom-Up Labs", "/agents/isobath/": "Isobath", "/about/": "About", "/paper/first-issue/": "The First Issue", "/somewhere-new/": "A New Page", "/opera/a-play-with-no-poster/": "A Play With No Poster", "/foo/bar/": "One", "/foo-bar/": "Two", "/learning/card/1/": "Card one", "/learning/card/2/": "Card two", "/2026/12/27/a-post/": "A Post &amp; Its &#8217;Name&#8217;", "/wiki-odd/": "Łódź Ж 中" };
  for (const [p, t] of Object.entries(pages)) {
    mkdirSync(join(dir, p), { recursive: true });
    writeFileSync(join(dir, p, "index.html"), page(p, t));
  }
  await shareSite(dir, "https://bottomuplabs.ai");
}, 60_000);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

test("every page gets a picture that is there, 1200 x 630, a JPEG, under the limit, with alt words", () => {
  expect(gate(dir)).toMatchObject({ status: 0 });
  for (const f of readdirSync(join(dir, "share"))) expect(statSync(join(dir, "share", f)).size).toBeLessThan(900_000);
});

test("the tags are the whole set, on an absolute https address of the site", () => {
  const html = readFileSync(join(dir, "agents/isobath/index.html"), "utf8");
  expect(html).toMatch(/<meta property="og:image" content="https:\/\/bottomuplabs\.ai\/share\/agent-isobath\.[0-9a-f]{8}\.jpg">/);
  for (const k of ["og:image:width\" content=\"1200", "og:image:height\" content=\"630", "og:image:type\" content=\"image/jpeg", "twitter:card\" content=\"summary_large_image"]) expect(html).toContain(k);
  expect(html).toMatch(/og:image:alt" content="[^"]{20,}/);
});

test("pages with a different name never share a picture, and characters the font lacks do not become boxes", () => {
  const pic = (p: string) => /og:image" content="([^"]+)"/.exec(readFileSync(join(dir, p, "index.html"), "utf8"))![1];
  expect(pic("foo/bar")).not.toBe(pic("foo-bar"));
  expect(pic("learning/card/1")).toBe(pic("learning/card/2"));
  expect(readFileSync(join(dir, "2026/12/27/a-post/index.html"), "utf8")).toContain('alt" content="A Post &amp; Its ’Name’,');
  expect(gate(dir).status).toBe(0);
});

test("a new page with no picture fails the check, and so does a wrong size, a missing file and an empty alt", () => {
  const home = readFileSync(join(dir, "index.html"), "utf8");
  const mk = (name: string, html: string) => {
    mkdirSync(join(dir, name), { recursive: true });
    writeFileSync(join(dir, name, "index.html"), html);
    return gate(dir);
  };
  let r = mk("late", page("/late/", "Late"));
  expect(r.status).toBe(1);
  expect(r.out).toContain("late/index.html: no og:image");
  rmSync(join(dir, "late"), { recursive: true });
  const tags = /<meta property="og:image".*?(?=<\/head>)/.exec(home)![0];
  r = mk("noalt", page("/noalt/", "x").replace("</head>", tags.replace(/og:image:alt" content="[^"]*"/, 'og:image:alt" content=" "') + "</head>"));
  expect(r.out).toContain("no og:image:alt");
  rmSync(join(dir, "noalt"), { recursive: true });
  r = mk("gone", page("/gone/", "x").replace("</head>", tags.replace(/\/share\/[^"]*/, "/share/nope.jpg") + "</head>"));
  expect(r.out).toContain("is not in the build");
  rmSync(join(dir, "gone"), { recursive: true });
  const small = readdirSync(join(dir, "share"))[0]!;
  writeFileSync(join(dir, "share", "small.jpg"), Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACv/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==", "base64"));
  r = mk("tiny", page("/tiny/", "x").replace("</head>", tags.replace(/\/share\/[^"]*/, "/share/small.jpg") + "</head>"));
  expect(r.out).toContain("is 1 x 1");
  rmSync(join(dir, "tiny"), { recursive: true });
  void small;
});

test("cardFor knows the newspaper by default and every host's unknown pages", () => {
  const paper = cardFor({ host: "bottomuplabs.ai", path: "/paper/2027-01-03/", name: "Issue One" });
  expect(paper.key).toContain("paper");
  expect(paper.name?.text).toBe("Issue One");
  for (const host of ["bottomuplabs.ai", "blog.bottomuplabs.ai", "wiki.bottomuplabs.ai", "notebooks.bottomuplabs.ai"]) {
    const c = cardFor({ host, path: "/never-heard-of-it/x/", name: "Never" });
    expect(c.alt.length).toBeGreaterThan(20);
    expect(c.key).toBeTruthy();
  }
});

test("a picture kept from an earlier build is the one that would be drawn, and any change to what it is made of is another picture", async () => {
  const kept = mkdtempSync(join(tmpdir(), "share-cache-"));
  const spec = cardFor({ host: "bottomuplabs.ai", path: "/about/", name: "About", nameAt: () => "" });
  const first = await drawCard(spec, kept);
  expect(readdirSync(kept)).toEqual([`${cardKey(spec)}.jpg`]);
  expect((await drawCard(spec, kept)).equals(first)).toBe(true);
  expect((await renderCard(spec)).equals(first)).toBe(true);
  expect(cardKey({ ...spec, name: { ...spec.name, text: "Abort" } })).not.toBe(cardKey(spec));
  expect(cardKey({ ...spec, bg: "sites/apex/src/stage/art/sign-l.webp" })).not.toBe(cardKey(spec));
  rmSync(kept, { recursive: true, force: true });
}, 30_000);
