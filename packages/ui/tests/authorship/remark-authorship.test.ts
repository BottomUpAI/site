import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Window } from "happy-dom";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { describe, expect, test } from "vitest";
import { remarkAuthorship } from "../../src/authorship/remark-authorship";

const STORE = join(import.meta.dirname, "fixtures/remark-store");
const PLAN = "1a000000-1111-4222-8333-444455556666"; // Claude, with model, source and made
const BACKUPS = "2b000000-1111-4222-8333-444455556666"; // the Castellan, nothing else
const SECOND = "3c000000-1111-4222-8333-444455556666"; // Claude again
const DEFINES = "4d000000-1111-4222-8333-444455556666"; // a body with [x]: and [^1]: definitions
const TAGGED = "5e000000-1111-4222-8333-444455556666"; // a body holding a one-liner tag
const MISSING = "99999999-1111-4222-8333-444455556666";

type Options = { lenient?: boolean; me?: string; timelineNote?: (name: string) => string | undefined };

// The same pipeline the sites use (GFM included), minus the plugins that don't matter here.
const render = (markdown: string, options: Options = {}): string =>
  String(
    unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(remarkAuthorship, { storeDir: STORE, ...options })
      .use(remarkRehype, { allowDangerousHtml: true })
      .use(rehypeStringify, { allowDangerousHtml: true })
      .processSync({ value: markdown, path: "posts/hello.md" }),
  );

const plain = (markdown: string): string =>
  String(
    unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(remarkRehype, { allowDangerousHtml: true })
      .use(rehypeStringify, { allowDangerousHtml: true })
      .processSync(markdown),
  );

const dom = (html: string) => {
  const document = new Window().document;
  document.body.innerHTML = html;
  return document.body;
};

const turns = (html: string) => [...dom(html).querySelectorAll(":scope > .turn")];

describe("remarkAuthorship", () => {
  test("untagged post renders one me-turn, content unchanged", () => {
    const markdown = "# Title\n\nA paragraph with *emphasis*.\n\n- one\n- two\n\n> a quote\n\n```js\nlet x = 1;\n```\n";
    const html = render(markdown);
    const all = turns(html);
    expect(all).toHaveLength(1);
    const turn = all[0]!;
    expect(turn.getAttribute("data-voice")).toBe("me");
    expect(turn.getAttribute("data-by")).toBe("Nathan");
    expect(turn.querySelector(".rail .label")?.textContent).toBe("✎ NATHAN");
    // The blocks inside .said are exactly what the post renders to without the plugin.
    const said = /<div class="said">([\s\S]*)<\/div>\n<\/div>$/.exec(html)?.[1];
    expect(said?.trim()).toBe(plain(markdown).trim());
  });

  test("the turn has the rail, card and said shape", () => {
    const html = render("Hello.\n");
    expect(html).toBe(
      [
        '<div class="turn" data-voice="me" data-by="Nathan">',
        '<span class="rail" tabindex="0" aria-describedby="said-1"><span class="label">✎ NATHAN</span></span>',
        '<span class="card" role="tooltip" id="said-1">Nathan</span>',
        '<div class="said">',
        "<p>Hello.</p>",
        "</div>",
        "</div>",
      ].join("\n"),
    );
  });

  test("me option names the me voice", () => {
    const turn = turns(render("Hello.\n", { me: "Nathan" }))[0]!;
    expect(turn.getAttribute("data-by")).toBe("Nathan");
    expect(turn.querySelector(".label")?.textContent).toBe("✎ NATHAN");
  });

  test("consecutive me blocks merge into one turn", () => {
    const all = turns(render("One.\n\nTwo.\n\n- three\n"));
    expect(all).toHaveLength(1);
    expect(all[0]!.querySelectorAll(".said > *")).toHaveLength(3);
  });

  test("quote ref renders the store body as Markdown in an agent turn", () => {
    const all = turns(render(`Mine.\n\n<!-- quote:${PLAN} -->\n\nMine again.\n`));
    expect(all.map((turn) => turn.getAttribute("data-voice"))).toEqual(["me", "agent", "me"]);
    const agent = all[1]!;
    expect(agent.getAttribute("data-by")).toBe("Claude");
    expect(agent.querySelector(".label")?.textContent).toBe("◆ CLAUDE");
    expect(agent.querySelector(".said strong")?.textContent).toBe("two");
    expect([...agent.querySelectorAll(".said li")].map((li) => li.textContent)).toEqual(["study", "rowing"]);
    const card = agent.querySelector(".card")!.textContent!;
    for (const part of ["Claude", "claude-opus-5-5", "boot-camp/docs/plan.md", "2026-12-20"]) expect(card).toContain(part);
    // The tag itself does not reach the page.
    expect(render(`<!-- quote:${PLAN} -->\n`)).not.toContain("quote:");
  });

  test("an agent name keeps its article in the label", () => {
    const turn = turns(render(`<!-- quote:${BACKUPS} -->\n`))[0]!;
    expect(turn.getAttribute("data-by")).toBe("the Castellan");
    expect(turn.querySelector(".label")?.textContent).toBe("◆ THE CASTELLAN");
    expect(turn.querySelector(".card")?.textContent).toBe("the Castellan");
  });

  test("begin/end wraps the Markdown between them", () => {
    const markdown = 'Mine.\n\n<!-- begin-quote by="Claude Code" from="apex brainstorm" -->\n\nFirst *said*.\n\n- a list\n\n<!-- end-quote -->\n\nMine again.\n';
    const all = turns(render(markdown));
    expect(all.map((turn) => turn.getAttribute("data-voice"))).toEqual(["me", "agent", "me"]);
    const agent = all[1]!;
    expect(agent.getAttribute("data-by")).toBe("Claude Code");
    expect(agent.querySelector(".label")?.textContent).toBe("◆ CLAUDE CODE");
    expect(agent.querySelector(".said")?.innerHTML.trim()).toBe(plain("First *said*.\n\n- a list\n").trim());
    expect(agent.querySelector(".card")?.textContent).toContain("apex brainstorm");
  });

  test("one-liner at top level is its own turn", () => {
    const all = turns(render('Mine.\n\n<!-- quote by="Claude" from="Boot Camp plan": This plan is *the* place. -->\n\nMine again.\n'));
    expect(all.map((turn) => turn.getAttribute("data-voice"))).toEqual(["me", "agent", "me"]);
    expect(all[1]!.querySelector(".said")?.innerHTML.trim()).toBe("<p>This plan is <em>the</em> place.</p>");
    expect(all[1]!.querySelector(".card")?.textContent).toContain("Boot Camp plan");
  });

  test("human by gets data-voice human and ❝", () => {
    const turn = turns(render('<!-- quote by="Paul Batalden": Every system is perfectly designed. -->\n'))[0]!;
    expect(turn.getAttribute("data-voice")).toBe("human");
    expect(turn.querySelector(".label")?.textContent).toBe("❝ PAUL BATALDEN");
  });

  test("same by twice in a row sets data-continues", () => {
    const all = turns(render(`<!-- quote:${PLAN} -->\n\n<!-- quote:${SECOND} -->\n\n<!-- quote by="claude": lower case. -->\n\n<!-- quote:${BACKUPS} -->\n\nMine.\n`));
    expect(all.map((turn) => turn.hasAttribute("data-continues"))).toEqual([false, true, true, false, false]);
  });

  test("data-continues needs the same voice as well as the same by", () => {
    // A human quoted as "Nathan" right after his own turn is another speaker: its label shows.
    const all = turns(render('Mine.\n\n<!-- quote by="Nathan" from="an old letter": Quoted. -->\n\n<!-- quote by="nathan": Again. -->\n'));
    expect(all.map((turn) => [turn.getAttribute("data-voice"), turn.hasAttribute("data-continues")])).toEqual([
      ["me", false],
      ["human", false],
      ["human", true],
    ]);
  });

  test("nested one-liner becomes inline span", () => {
    const html = render('He said <!-- quote by="Claude" from="a chat": *hi* there --> today.\n');
    const all = turns(html);
    expect(all).toHaveLength(1);
    expect(all[0]!.getAttribute("data-voice")).toBe("me");
    const q = all[0]!.querySelector("p > q.said-inline")!;
    expect(q.getAttribute("data-voice")).toBe("agent");
    expect(q.getAttribute("data-by")).toBe("Claude");
    expect(q.getAttribute("tabindex")).toBe("0");
    expect(q.innerHTML).toBe("<em>hi</em> there");
    const card = q.nextElementSibling!;
    expect(card.className).toBe("card");
    expect(card.getAttribute("role")).toBe("tooltip");
    expect(card.id).toBe(q.getAttribute("aria-describedby"));
    expect(card.textContent).toContain("a chat");
    expect(all[0]!.querySelector("p")?.textContent).toContain("today.");
  });

  test("nested one-liner in a list item, with a human", () => {
    const q = dom(render('- <!-- quote by="Mike": Nice work. -->\n')).querySelector("li q.said-inline")!;
    expect(q.getAttribute("data-voice")).toBe("human");
    expect(q.textContent).toBe("Nice work.");
  });

  test("nested uuid tag is an error", () => {
    expect(() => render(`- first\n- <!-- quote:${PLAN} -->\n`)).toThrow(/posts\/hello\.md:2: .*top level/);
    expect(() => render(`Text <!-- quote:${PLAN} --> more.\n`)).toThrow(/posts\/hello\.md:1: /);
  });

  test("a tag sharing its line with other HTML is an error", () => {
    expect(() => render(`<!-- quote:${PLAN} --> tail\n`)).toThrow(/posts\/hello\.md:1: .*own/);
  });

  test("unknown uuid throws with file:line", () => {
    expect(() => render(`Mine.\n\n<!-- quote:${MISSING} -->\n`)).toThrow(new RegExp(`posts/hello\\.md:3: .*${MISSING}`));
  });

  test("malformed tag throws with file:line", () => {
    expect(() => render('Mine.\n\n<!-- quote from="x": no by -->\n')).toThrow(/posts\/hello\.md:3: .*by=/);
  });

  test("unclosed begin-quote throws", () => {
    expect(() => render('<!-- begin-quote by="Claude" -->\n\nNever closed.\n')).toThrow(/posts\/hello\.md:1: .*end-quote/);
  });

  test("a line counts from the top of the file, front matter included, when the body is from a file", () => {
    // Astro hands the plugin a post's body without its front matter.
    const dir = mkdtempSync(join(tmpdir(), "authorship-"));
    const path = join(dir, "post.md");
    const body = `Mine.\n\n<!-- quote:${MISSING} -->\n`;
    writeFileSync(path, `---\ntitle: A post\ndate: 2026-12-21\n---\n\n${body}`);
    const run = () =>
      unified().use(remarkParse).use(remarkAuthorship, { storeDir: STORE }).use(remarkRehype).use(rehypeStringify).processSync({ value: body, path });
    expect(run).toThrow(new RegExp(`post\\.md:8: .*${MISSING}`));
  });

  test("end-quote without begin-quote throws", () => {
    expect(() => render("Mine.\n\n<!-- end-quote -->\n")).toThrow(/posts\/hello\.md:3: /);
  });

  test("every problem in a file is reported at once", () => {
    expect(() => render(`<!-- quote:${MISSING} -->\n\n<!-- end-quote -->\n`)).toThrow(/:1: [\s\S]*:3: /);
  });

  test("lenient mode renders an error block instead of throwing", () => {
    const html = render(`Mine.\n\n<!-- quote:${MISSING} -->\n\nMine again.\n`, { lenient: true });
    const body = dom(html);
    const error = body.querySelector('.turn[data-voice="error"]')!;
    expect(error.textContent).toContain(`posts/hello.md:3:`);
    expect(error.textContent).toContain(MISSING);
    expect(body.querySelectorAll('.turn[data-voice="me"]')).toHaveLength(2);
  });

  test("lenient mode shows a nested error inline", () => {
    const html = render(`Text <!-- quote:${PLAN} --> more.\n`, { lenient: true });
    expect(dom(html).querySelector("p .authorship-error")?.textContent).toContain("posts/hello.md:1:");
  });

  test("lenient mode keeps an unclosed begin-quote's text in its voice", () => {
    const body = dom(render('Mine.\n\n<!-- begin-quote by="Claude" -->\n\nNever closed.\n', { lenient: true }));
    expect(body.querySelector('.turn[data-voice="error"]')?.textContent).toContain("end-quote");
    expect(body.querySelector('.turn[data-voice="agent"] .said')?.textContent).toContain("Never closed.");
  });

  test("timeline marker is its own agent turn and stays in the HTML", () => {
    const html = render("Mine.\n\n<!-- timeline: learning-before-boot-camp -->\n\nMine again.\n");
    const all = turns(html);
    expect(all.map((turn) => turn.getAttribute("data-voice"))).toEqual(["me", "agent", "me"]);
    expect(all[1]!.getAttribute("data-by")).toBe("Cartulary");
    expect(html).toMatch(/<div class="said">\n<!-- timeline: learning-before-boot-camp -->\n<\/div>/);
  });

  test("a timeline's card is its note when the site gives one, and Kept by Cartulary otherwise", () => {
    const card = (html: string) => dom(html).querySelector('.turn[data-voice="agent"] .card')?.textContent;
    const marker = "<!-- timeline: learning-before-boot-camp -->\n";
    expect(card(render(marker))).toBe("Kept by Cartulary");
    const asked: string[] = [];
    const note = (name: string) => (asked.push(name), "Compiled from the git history.");
    expect(card(render(marker, { timelineNote: note }))).toBe("Cartulary · Compiled from the git history.");
    expect(asked).toEqual(["learning-before-boot-camp"]);
    expect(card(render(marker, { timelineNote: () => undefined }))).toBe("Kept by Cartulary");
  });

  test("ordinary comments and definitions don't start a turn", () => {
    const all = turns(render(`<!-- TODO -->\n\n[x]: https://example.com\n\n<!-- quote:${PLAN} -->\n\nA [link][x].\n`));
    expect(all.map((turn) => turn.getAttribute("data-voice"))).toEqual(["agent", "me"]);
    expect(all[1]!.querySelector("a")?.getAttribute("href")).toBe("https://example.com");
  });

  test("ids are unique per document", () => {
    const html = render(`Mine <!-- quote by="Claude": inline --> here.\n\n<!-- quote:${PLAN} -->\n\n<!-- quote by="Mike": hi -->\n\nAnd <!-- quote by="Mike": again -->.\n`);
    const body = dom(html);
    const ids = [...body.querySelectorAll(".card")].map((card) => card.id);
    expect(ids).toEqual(["said-1", "said-2", "said-3", "said-4", "said-5", "said-6"]);
    for (const owner of body.querySelectorAll("[aria-describedby]")) {
      expect(body.querySelector(`#${owner.getAttribute("aria-describedby")}`)).not.toBeNull();
    }
    // A second document starts again from 1.
    expect(render("Hello.\n")).toContain('id="said-1"');
  });

  test("store body definitions are an error", () => {
    // His definitions use the same labels as the agent's; the agent's must never win.
    const markdown = `<!-- quote:${DEFINES} -->\n\nMine, with [his link][x] and a note[^1].\n\n[^1]: His footnote.\n\n[x]: https://his.example\n`;
    expect(() => render(markdown)).toThrow(/posts\/hello\.md:1: .*definitions/);
    const body = dom(render(markdown, { lenient: true }));
    expect(body.querySelector('.turn[data-voice="agent"] .turn[data-voice="error"]')?.textContent).toContain("definitions");
    expect(body.querySelector('.turn[data-voice="me"] a[href^="https"]')?.getAttribute("href")).toBe("https://his.example");
    expect(body.textContent).toContain("His footnote.");
    expect(body.textContent).not.toContain("Agent footnote.");
  });

  test("his definitions keep working", () => {
    const body = dom(render("Mine, with [a link][x] and a note[^1].\n\n[^1]: His footnote.\n\n[x]: https://his.example\n"));
    expect(body.querySelector(".turn a[href^='https']")?.getAttribute("href")).toBe("https://his.example");
    expect(body.querySelector("section[data-footnotes]")?.textContent).toContain("His footnote.");
  });

  test("region footnote definition is an error", () => {
    const markdown = '<!-- begin-quote by="Claude" -->\n\nAgent text[^a].\n\n[^a]: Agent footnote.\n\n<!-- end-quote -->\n';
    expect(() => render(markdown)).toThrow(/posts\/hello\.md:5: .*definitions/);
    const body = dom(render(markdown, { lenient: true }));
    expect(body.querySelector('.turn[data-voice="agent"] .turn[data-voice="error"]')?.textContent).toContain("posts/hello.md:5:");
    expect(body.querySelector("section[data-footnotes]")).toBeNull();
    // A link definition, and one nested in a blockquote, are errors too.
    expect(() => render('<!-- begin-quote by="Claude" -->\n\n[x]: https://agent.example\n\n<!-- end-quote -->\n')).toThrow(/:3: .*definitions/);
    expect(() => render('<!-- begin-quote by="Claude" -->\n\n> [x]: https://agent.example\n\n<!-- end-quote -->\n')).toThrow(/:3: .*definitions/);
  });

  test("one-liner definition is an error", () => {
    expect(() => render('<!-- quote by="Claude": [x]: https://agent.example -->\n')).toThrow(/:1: .*definitions/);
  });

  test("tag inside his footnote is checked", () => {
    expect(() => render(`Mine[^z].\n\n[^z]: <!-- quote:${PLAN} -->\n`)).toThrow(/posts\/hello\.md:3: .*top level/);
    const q = dom(render('Mine[^z].\n\n[^z]: As <!-- quote by="Claude": hidden agent --> said.\n')).querySelector("section[data-footnotes] q.said-inline");
    expect(q?.getAttribute("data-voice")).toBe("agent");
    expect(q?.textContent).toBe("hidden agent");
  });

  test("store body tag error shows in lenient mode", () => {
    expect(() => render(`<!-- quote:${TAGGED} -->\n`)).toThrow(/posts\/hello\.md:1: .*authorship tag/);
    const body = dom(render(`<!-- quote:${TAGGED} -->\n`, { lenient: true }));
    expect(body.querySelector('.turn[data-voice="error"]')?.textContent).toContain("authorship tag");
    expect(body.textContent).not.toContain("Text");
  });
});

describe("a page that names its writer (the wiki's pages: front matter `by:`)", () => {
  const withBy = (markdown: string, by: unknown) =>
    String(
      unified()
        .use(remarkParse)
        .use(remarkAuthorship, { storeDir: STORE })
        .use(remarkRehype, { allowDangerousHtml: true })
        .use(rehypeStringify, { allowDangerousHtml: true })
        .processSync({ value: markdown, path: "pages/p.md", data: { astro: { frontmatter: { by } } } }),
    );
  test("its unmarked text is that agent's, never the owner's", () => {
    const html = withBy("One.\n\nTwo.", "Claude");
    expect(html).toContain('data-voice="agent" data-by="Claude"');
    expect(html).not.toContain('data-voice="me"');
    expect(html.match(/class="turn"/g)).toHaveLength(1);
  });
  test("a page with no writer is his, as before", () => {
    expect(withBy("One.", undefined)).toContain('data-voice="me"');
  });
  test("a writer who is not a known agent (a person, or his own name) fails the build", () => {
    expect(() => withBy("One.", "Nathan")).toThrow(/not a known agent/);
    expect(() => withBy("One.", "Jane Doe")).toThrow(/not a known agent/);
  });
});
