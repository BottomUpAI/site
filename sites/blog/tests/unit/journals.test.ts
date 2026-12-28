import { describe, expect, test } from "vitest";
import { evidence, excerpt, linkLabel, paragraphs, signers } from "../../src/lib/journals.ts";
import { forwardedTo } from "../../src/lib/forward.ts";
import { LOOKS, lookOf, scene } from "../../src/lib/journal-look.ts";

describe("journal text", () => {
  test("paragraphs are escaped first; only code and bold come back", () => {
    expect(paragraphs("a <script>x</script> & `c<d>`\n\n\n**b** \n second line")).toEqual(["a &lt;script&gt;x&lt;/script&gt; &amp; <code>c&lt;d&gt;</code>", "<strong>b</strong> second line"]);
    expect(paragraphs("[x](javascript:alert(1))")).toEqual(["[x](javascript:alert(1))"]);
  });
  test("an excerpt is the first paragraph, cut at a word", () => {
    expect(excerpt("short.\n\nsecond")).toBe("short.");
    const e = excerpt(`${"word ".repeat(100)}`, 50);
    expect(e.length).toBeLessThanOrEqual(51);
    expect(e.endsWith("…")).toBe(true);
  });
  test("links: only https; github ones are named as the journals' shorthand names them", () => {
    expect(evidence(["https://a.example/x", "http://a.example", "javascript:1", 'https://a.example/"><b>']).map((e) => e.href)).toEqual(["https://a.example/x"]);
    expect(linkLabel("https://github.com/o/r/pull/12")).toBe("pull request o/r#12");
    expect(linkLabel("https://github.com/o/r/commit/abcdef0123")).toBe("commit o/r@abcdef0");
    expect(linkLabel("https://example.org/a/")).toBe("example.org/a");
  });
  test("a link into a private GitHub account is left out altogether: no link, no words, no path", () => {
    expect(evidence(["https://github.com/BottomUpAI/site/pull/5", "https://github.com/someone/secret/pull/12", "https://github.com/someone/secret/blob/main/reports/x.md", "https://example.org/a"])).toEqual([
      { label: "pull request BottomUpAI/site#5", href: "https://github.com/BottomUpAI/site/pull/5" },
      { label: "example.org/a", href: "https://example.org/a" },
    ]);
  });
  test("the private-repository filter is not fooled by case, hosts, dots or encodings", () => {
    const left = [
      "https://GitHub.com/someone/secret/pull/1",
      "https://www.github.com/someone/secret/pull/1",
      "https://gist.github.com/someone/abc",
      "https://raw.githubusercontent.com/someone/secret/main/x",
      "https://github.com/BottomUpAI/../someone/secret",
      "https://github.com/BottomUpAI/%2e%2e/someone/secret",
      "https://github.com/bottomupai-fake/site/pull/1",
      "https://someone.github.io/x",
      "https://user:pw@github.com/BottomUpAI/site",
      "https://192.0.2.7/x",
      "https://forge/x",
      "https://forge.local/x",
      "https://box.example.ts.net/x",
    ];
    expect(evidence(left)).toEqual([]);
    expect(evidence(["https://GitHub.com/BottomUpAI/site/pull/3"]).map((e) => e.href)).toEqual(["https://GitHub.com/BottomUpAI/site/pull/3"]);
  });
  test("bold never reaches into a code span, and the result nests", () => {
    expect(paragraphs("`x**` y **z** `a`")).toEqual(["<code>x**</code> y <strong>z</strong> <code>a</code>"]);
  });
});

describe("a journal's look", () => {
  test("every agent that keeps a journal has its own tones, and the pictures differ", () => {
    for (const h of ["postern", "lintel", "detent", "isobath", "collator", "evenhand", "concordator", "halfrung", "hindcast", "tickwright"]) expect(Object.hasOwn(LOOKS, h), h).toBe(true);
    expect(scene("detent")).toBe(scene("detent"));
    expect(scene("detent")).not.toBe(scene("lintel"));
    expect(lookOf("nobody")).toEqual(lookOf("also-nobody"));
  });
  test("no green or red tone (green is Nathan's; red is a state)", () => {
    for (const [h, l] of Object.entries(LOOKS))
      for (const c of [l.hi, l.mid, l.deep]) {
        const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number];
        expect(g > r + 20 && g > b + 20, `${h} ${c} is green`).toBe(false);
        expect(r > g + 60 && r > b + 60, `${h} ${c} is red`).toBe(false);
      }
  });
});

describe("the forwarding switch", () => {
  const post = { url: "/2026/10/20/x/" };
  const map = { "/2026/10/20/x/": "https://darkdell.net/blog/y/" };
  test("off forwards nothing; on forwards to the map's address, whatever it is called there", () => {
    expect(forwardedTo(post, { on: false, map })).toBeUndefined();
    expect(forwardedTo(post, { on: true, map })).toBe("https://darkdell.net/blog/y/");
    expect(() => forwardedTo({ url: "/2026/10/21/z/" }, { on: true, map })).toThrow(/no address/);
  });
});

describe("who signs", () => {
  const ada = { handle: "ada", name: "Ada", office: "the Loom" };
  test("an agent with no page yet is left out while nothing of theirs is here", () => {
    expect(signers(["ada", "newcomer"], [{ handle: "ada" }], [ada])).toEqual([ada]);
  });
  test("an entry by an agent with no page fails the build", () => {
    expect(() => signers(["ada", "newcomer"], [{ handle: "newcomer" }], [ada])).toThrow(/newcomer: an entry, but no page/);
  });
});
