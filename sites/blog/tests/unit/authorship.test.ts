// Authorship turns on the blog: the fixture posts built with the fixture store,
// and the timeline marker's own turn.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import { Window } from "happy-dom";
import { beforeAll, describe, expect, test } from "vitest";
import config from "../../astro.config.mjs";
import { splitEmbeds } from "../../src/lib/embeds.ts";

const site = fileURLToPath(new URL("../..", import.meta.url));
const astro = fileURLToPath(new URL("../../../../node_modules/.bin/astro", import.meta.url));
const FIXTURES = fileURLToPath(new URL("../fixtures/posts", import.meta.url));
const FIXTURE_DAYS = fileURLToPath(new URL("../fixtures/days", import.meta.url));
const FIXTURE_STORE = fileURLToPath(new URL("../fixtures/store", import.meta.url));

function build(store: string) {
  const out = mkdtempSync(join(tmpdir(), "blog-site-"));
  const env = { ...process.env, POSTS_DIR: FIXTURES, DAYS_DIR: FIXTURE_DAYS, STORE_DIR: store, JOURNALS_DIR: fileURLToPath(new URL("../fixtures/journals", import.meta.url)), FORWARD_FILE: fileURLToPath(new URL("../fixtures/forward-off.json", import.meta.url)) };
  const run = spawnSync(astro, ["build", "--outDir", out], { cwd: site, encoding: "utf8", env });
  return { out, status: run.status, log: run.stdout + run.stderr };
}

let out = "";
/** A built page's prose, as a DOM. */
const prose = (path: string) => {
  const document = new Window().document;
  document.body.innerHTML = readFileSync(join(out, path), "utf8");
  return document.querySelector(".prose")!;
};
type Node = ReturnType<typeof prose>;
const turns = (root: Node) => [...root.querySelectorAll(":scope > .turn")];
const said = (turn: Node) => turn.querySelector(":scope > .said")!;

beforeAll(() => {
  const built = build(FIXTURE_STORE);
  expect(built.status, built.log).toBe(0);
  out = built.out;
}, 180_000);

describe("authorship on the blog", () => {
  test("fixture post builds with every tag form", () => {
    const root = prose("2025/12/30/voices/index.html");
    const all = turns(root);
    expect(all.map((turn) => [turn.getAttribute("data-voice"), turn.getAttribute("data-by")])).toEqual([
      ["me", "Nate"],
      ["agent", "Claude"],
      ["agent", "the Castellan"],
      ["human", "Mike"],
      ["agent", "Claude"],
      ["agent", "Claude"],
      ["me", "Nate"],
    ]);
    // The second one-liner goes on from the first: same speaker, same voice.
    expect(all.map((turn) => turn.hasAttribute("data-continues"))).toEqual([false, false, false, false, false, true, false]);
    expect(all.map((turn) => turn.querySelector(":scope > .rail .label")?.textContent)).toEqual(["✎ NATE", "◆ CLAUDE", "◆ THE CASTELLAN", "❝ MIKE", "◆ CLAUDE", "◆ CLAUDE", "✎ NATE"]);
    expect(all[1]!.querySelector(":scope > .card")?.textContent).toBe("Claude · claude-opus-5-5 · a fixture conversation · 2026-12-21");
    expect(all[3]!.querySelector(":scope > .card")?.textContent).toBe("Mike · a fixture chat");
    expect(said(all[1]!).querySelectorAll("li")).toHaveLength(2);
    expect(said(all[3]!).querySelectorAll("p")).toHaveLength(2);
    expect(said(all[4]!).textContent?.trim()).toBe("A one-line quote on its own line.");
    // Store text goes through the rest of the pipeline: smart quotes and [[links]].
    expect(said(all[1]!).textContent).toContain("“straight quotes”");
    expect(said(all[1]!).querySelector("a")?.getAttribute("href")).toBe("/2026/01/03/plain/");
    expect(said(all[3]!).querySelector("a")?.getAttribute("href")).toBe("/2026/01/01/long/");
    const inline = said(all[6]!).querySelector("q.said-inline")!;
    expect([inline.getAttribute("data-voice"), inline.getAttribute("data-by"), inline.textContent]).toEqual(["human", "Ryan", "an inline phrase"]);
    expect(root.innerHTML).not.toContain("<!--");
  });

  test("timeline marker sits alone in an agent turn", () => {
    const root = prose("2025/12/31/timeline/index.html");
    const all = turns(root);
    expect(all.map((turn) => turn.getAttribute("data-voice"))).toEqual(["me", "agent", "me"]);
    const timeline = said(all[1]!);
    expect([...timeline.children].map((child) => `${child.tagName.toLowerCase()}.${child.className}`)).toEqual(["section.tl"]);
    expect(all[1]!.getAttribute("data-by")).toBe("Cartulary");
    // Its card is the timeline's own note.
    expect(all[1]!.querySelector(":scope > .card")?.textContent).toMatch(/^Cartulary · Compiled by AI agents \(Claude models\) from the git history/);
    expect(said(all[0]!).textContent).toContain("Fixture post for tests.");
    expect(said(all[2]!).textContent).toContain("A paragraph after the timeline.");
  });

  test("splitEmbeds still finds the timeline in the post's rendered HTML", async () => {
    // The site's own Markdown plugins, as the build runs them (the post has no code to highlight).
    const markdown = config.markdown!;
    const processor = await createMarkdownProcessor({ remarkPlugins: markdown.remarkPlugins!, rehypePlugins: markdown.rehypePlugins!, smartypants: markdown.smartypants! });
    const file = join(FIXTURES, "2025-12-31-timeline.md");
    const body = readFileSync(file, "utf8").replace(/^---\n[\s\S]*?\n---\n/, "");
    const { code } = await processor.render(body, { fileURL: new URL(`file://${file}`) });
    expect(code).toContain('<div class="turn" data-voice="agent" data-by="Cartulary">');
    expect(splitEmbeds(code).filter((part) => "timeline" in part)).toEqual([{ timeline: "learning-before-boot-camp" }]);
  });

  test("build:fixtures fails on an unknown uuid", () => {
    // The fixture posts against an empty store: the stored quotes are unknown.
    const built = build(mkdtempSync(join(tmpdir(), "blog-store-")));
    expect(built.status).not.toBe(0);
    // Lines count from the top of the file, front matter and all.
    expect(built.log).toMatch(/2025-12-30-voices\.md:9: no stored quote with id c1000000-1111-4222-8333-444455556666/);
    expect(built.log).toMatch(/2025-12-30-voices\.md:11: no stored quote with id c2000000-1111-4222-8333-444455556666/);
  }, 180_000);
});
