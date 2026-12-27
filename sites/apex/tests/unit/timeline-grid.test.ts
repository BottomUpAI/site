// The /timeline/ grid: unlabeled rows of months, every entry a dot with a card.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { Window } from "happy-dom";
import { expect, test } from "vitest";
import { loadEntries, type Shown } from "@bottomuplabs/ui/timeline/load";
import TimelineGrid from "../../src/components/TimelineGrid.astro";

const FIXTURES = new URL("../fixtures/timeline", import.meta.url).pathname;

async function render(entries: Shown[]): Promise<Document> {
  const container = await AstroContainer.create();
  const html = await container.renderToString(TimelineGrid, { props: { entries } });
  const window = new Window();
  window.document.body.innerHTML = html;
  return window.document as unknown as Document;
}

const entry = (id: string, over: Partial<Shown> = {}): Shown => ({
  id,
  date: { year: 2024, month: 5 },
  kind: "project",
  title: `Title ${id}`,
  description: `About ${id}.`,
  author: "Claude",
  source: [{ name: "owner/repo" }],
  tags: ["learning"],
  voice: "agent",
  ...over,
});

const ENTRIES = [
  entry("year-only", { date: { year: 2020 } }),
  entry("linked", { date: { year: 2022, month: 3 }, href: "https://example.org/x" }),
  entry("his", { date: { year: 2024, month: 5 }, voice: "me", words: { markdown: "His *own* words.", file: "/x/his.md" } }),
  entry("plain", { date: { year: 2024, month: 11, day: 2 } }),
];

test("no visible text outside cards", async () => {
  const doc = await render(ENTRIES);
  const walker = doc.createTreeWalker(doc.body, 4 /* NodeFilter.SHOW_TEXT */);
  const stray: string[] = [];
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    if (node.parentElement?.closest(".card, .vh")) continue;
    if (node.textContent!.trim() !== "") stray.push(node.textContent!);
  }
  expect(stray).toEqual([]);
});

test("one row a year, newest first, each named by its year: a lead cell and twelve months", async () => {
  const doc = await render(ENTRIES);
  const rows = [...doc.querySelectorAll("div.yr")];
  expect(rows.map((r) => r.getAttribute("aria-label"))).toEqual(["2024", "2023", "2022", "2021", "2020"]);
  for (const row of rows) {
    expect(row.querySelectorAll(":scope > span.lead")).toHaveLength(1);
    expect(row.querySelectorAll(":scope > span.mo")).toHaveLength(12);
  }
  // Rows fade with age, from full for the newest.
  const fades = rows.map((r) => Number(/--fade:([\d.]+)/.exec(r.getAttribute("style") ?? "")?.[1]));
  expect(fades[0]).toBe(1);
  expect(fades).toEqual([...fades].sort((a, b) => b - a));
  expect(fades.at(-1)).toBeLessThan(1);
  // The year-only entry sits in its year's lead cell; a dated one in its month.
  expect(rows[4]!.querySelector(".lead .dot")?.getAttribute("aria-label")).toBe("2020: Title year-only");
  expect(rows[0]!.querySelectorAll(".mo")[10]!.querySelector(".dot")?.getAttribute("aria-label")).toBe("Nov 2, 2024: Title plain");
});

test("every dot has an accessible name and a card", async () => {
  const doc = await render(ENTRIES);
  const dots = [...doc.querySelectorAll(".dot")];
  expect(dots).toHaveLength(ENTRIES.length);
  const ids = new Set<string>();
  for (const dot of dots) {
    expect(dot.getAttribute("aria-label")).toMatch(/^.+: Title .+$/);
    const id = dot.getAttribute("aria-describedby")!;
    ids.add(id);
    const card = doc.getElementById(id);
    expect(card?.matches("span.card[role=tooltip]")).toBe(true);
    expect(card?.getAttribute("data-voice")).toBe("agent");
    if (dot.tagName === "SPAN") expect(dot.getAttribute("tabindex")).toBe("0");
  }
  expect(ids.size).toBe(dots.length);
  // A dot with a link is the link; one without is focusable.
  const linked = doc.querySelector('.dot[aria-label$="Title linked"]');
  expect(linked?.tagName).toBe("A");
  expect(linked?.getAttribute("href")).toBe("https://example.org/x");
  expect(doc.querySelector('.dot[aria-label$="Title plain"]')?.tagName).toBe("SPAN");
});

test("the card: the agent's label, date, title, his words or the agent's, tags and source", async () => {
  const doc = await render(ENTRIES);
  const card = (title: string) => doc.getElementById(doc.querySelector(`.dot[aria-label$="${title}"]`)!.getAttribute("aria-describedby")!)!;
  const his = card("Title his");
  expect(his.getAttribute("data-voice")).toBe("agent");
  expect(his.querySelector(".label")?.textContent).toBe("◆ CLAUDE");
  const words = his.querySelector('.body[data-voice="me"]')!;
  expect(words.querySelector(".by")?.textContent).toBe("✎ NATHAN");
  expect(words.textContent).toBe("✎ NATHAN His own words.");
  expect(his.textContent).not.toContain("About his.");
  const plain = card("Title plain");
  expect(plain.getAttribute("data-voice")).toBe("agent");
  expect(plain.querySelector('[data-voice="me"]')).toBeNull();
  expect([...plain.children].map((c) => c.textContent)).toEqual(["◆ CLAUDE", "Nov 2, 2024", "Title plain", "About plain.", "learning", "owner/repo"]);
});

test("the card on the ✎ fixture (fixture-span): ◆ THE WORKSHOP; only his words are in his voice", async () => {
  const span = loadEntries({ dir: FIXTURES, his: `${FIXTURES}/his` }).find((e) => e.id === "fixture-span")!;
  expect(span.voice).toBe("me");
  const doc = await render([span]);
  const card = doc.getElementById(doc.querySelector(".dot")!.getAttribute("aria-describedby")!)!;
  expect(card.getAttribute("data-voice")).toBe("agent");
  expect(card.querySelector(".label")?.textContent).toBe("◆ THE WORKSHOP");
  for (const part of [".label", ".date", ".title", ".tags", ".source"]) {
    expect(card.querySelector(part)).not.toBeNull();
    expect(card.querySelector(part)!.closest('[data-voice="me"]')).toBeNull();
  }
  expect(card.querySelector(".title")?.textContent).toBe("An entry with an end");
  expect(card.querySelector(".tags")?.textContent).toBe("infra");
  expect(card.querySelector(".source")?.textContent).toBe("fixture/three");
  const mine = [...doc.querySelectorAll('[data-voice="me"]')];
  expect(mine).toHaveLength(1);
  expect(mine[0]!.textContent).toBe("✎ NATHAN His own words about the span, across two lines.");
});

test("dots carry no voice color: their markup is the same whatever the voice", async () => {
  const doc = await render(ENTRIES);
  const classes = new Set([...doc.querySelectorAll(".dot")].map((d) => d.getAttribute("class")));
  expect(classes).toEqual(new Set(["dot"]));
});
