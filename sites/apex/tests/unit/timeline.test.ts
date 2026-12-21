import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { Window } from "happy-dom";
import { expect, test } from "vitest";
import type { Shown } from "@bottomuplabs/ui/timeline/load";
import Timeline from "../../src/components/Timeline.astro";

async function render(entries: Shown[]): Promise<Document> {
  const container = await AstroContainer.create();
  const html = await container.renderToString(Timeline, { props: { entries } });
  const window = new Window();
  window.document.body.innerHTML = html;
  return window.document as unknown as Document;
}

const entry = (over: Partial<Shown>): Shown => ({
  id: "x",
  date: { year: 2026, month: 10 },
  kind: "project",
  title: "The title",
  description: "The detail, with 350 runs.",
  author: "Claude",
  source: [{ name: "BottomUpAI/site", detail: "about.md" }, { name: "ndouglas/resume" }],
  tags: ["ai-safety"],
  voice: "agent",
  ...over,
});

test("only the title is a link; the description sits outside it", async () => {
  const doc = await render([entry({ href: "https://x.example" })]);
  const link = doc.querySelector(".timeline a");
  expect(link?.textContent?.trim()).toBe("The title");
  expect(link?.getAttribute("href")).toBe("https://x.example");
  const detail = doc.querySelector(".timeline .detail");
  expect(detail?.textContent?.trim()).toBe("The detail, with 350 runs.");
  expect(detail?.closest("a")).toBeNull();
});

test("an entry without a link renders its title as text, and its date as precise as the source", async () => {
  const doc = await render([entry({ date: { year: 2026 }, title: "Plain" })]);
  expect(doc.querySelector(".timeline a")).toBeNull();
  expect(doc.querySelector(".timeline li")?.textContent).toContain("Plain");
  const time = doc.querySelector(".timeline time");
  expect(time?.getAttribute("datetime")).toBe("2026");
  expect(time?.textContent).toBe("2026");
});

test("a full date shows as YYYY-MM-DD, as before", async () => {
  const doc = await render([entry({ date: { year: 2026, month: 11, day: 8 } })]);
  expect(doc.querySelector(".timeline time")?.textContent).toBe("2026-11-08");
});

test("each About entry sits in an agent turn labeled ◆ CLAUDE; the second has data-continues", async () => {
  const doc = await render([entry({ id: "a" }), entry({ id: "b" })]);
  const items = [...doc.querySelectorAll(".timeline > li")];
  expect(items).toHaveLength(2);
  const turns = items.map((li) => li.querySelector(":scope > .turn")!);
  for (const turn of turns) {
    expect(turn.getAttribute("data-voice")).toBe("agent");
    expect(turn.getAttribute("data-by")).toBe("Claude");
    expect(turn.querySelector(".label")?.textContent).toBe("◆ CLAUDE");
    expect(turn.querySelector(".card")?.textContent).toBe("Claude · BottomUpAI/site · ndouglas/resume");
    expect(turn.querySelector(".said .title")).not.toBeNull();
  }
  expect(turns[0]!.hasAttribute("data-continues")).toBe(false);
  expect(turns[1]!.hasAttribute("data-continues")).toBe(true);
  const ids = turns.map((turn) => turn.querySelector(".card")!.id);
  expect(new Set(ids).size).toBe(2);
});

test("a different author starts a new turn", async () => {
  const doc = await render([entry({ id: "a" }), entry({ id: "b", author: "the Workshop" })]);
  const turns = [...doc.querySelectorAll(".timeline .turn")];
  expect(turns[1]!.hasAttribute("data-continues")).toBe(false);
  expect(turns[1]!.querySelector(".label")?.textContent).toBe("◆ THE WORKSHOP");
});

test("an entry with his file renders data-voice me and his words, not the agent description", async () => {
  const doc = await render([
    entry({ id: "a" }),
    entry({ id: "b", voice: "me", description: "Agent words.", words: { markdown: "My *own* words.", file: "/x/b.md" } }),
  ]);
  const turn = doc.querySelectorAll(".timeline .turn")[1]!;
  expect(turn.getAttribute("data-voice")).toBe("me");
  expect(turn.getAttribute("data-by")).toBe("Nate");
  expect(turn.querySelector(".label")?.textContent).toBe("✎ NATE");
  expect(turn.querySelector(".card")?.textContent).toBe("Nate");
  expect(turn.hasAttribute("data-continues")).toBe(false);
  expect(turn.querySelector(".said em")?.textContent).toBe("own");
  expect(turn.textContent).toContain("My own words.");
  expect(turn.textContent).not.toContain("Agent words.");
  expect(doc.body.innerHTML).not.toContain("/x/b.md");
});

test("markers in title and description are rendered as markers", async () => {
  const doc = await render([entry({ title: "[[WRITE: t]]", description: "[[WRITE: d]]" })]);
  expect(doc.querySelectorAll(".timeline mark.write-marker")).toHaveLength(2);
});

test("an empty timeline renders nothing", async () => {
  const doc = await render([]);
  expect(doc.querySelector(".timeline")).toBeNull();
});
