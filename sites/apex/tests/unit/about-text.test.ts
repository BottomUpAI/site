import { expect, test } from "vitest";
import { loadEntries, type Shown } from "@bottomuplabs/ui/timeline/load";
import { aboutEntries, aboutMarkdown, aboutPlain, CREDIT, plainText } from "../../src/lib/about-text";

const FIXTURES = new URL("../fixtures/timeline", import.meta.url).pathname;

const entry = (over: Partial<Shown>): Shown => ({
  id: "x",
  date: { year: 2026, month: 10 },
  kind: "project",
  title: "Plain",
  description: "Agent words.",
  author: "Claude",
  source: [{ name: "a/b" }],
  tags: ["ai-safety"],
  voice: "agent",
  ...over,
});

const base = {
  name: "Nathan Douglas",
  url: "https://bottomuplabs.ai/about/",
  body: "First paragraph, with [a link](https://l.example).\n\n- **Inside a model:** *mech* interp, `code`.\n",
  resume: "https://x.example/resume.pdf",
  timeline: [
    entry({ id: "a", date: { year: 2026, month: 11 }, title: "Example", href: "https://example.org/", description: "Example description" }),
    entry({ id: "b", date: { year: 2026, month: 10, day: 2 }, title: "Plain", description: "Second." }),
  ],
};

test("About lists exactly the ai-safety entries, newest first", () => {
  const shown = aboutEntries(loadEntries({ dir: FIXTURES, his: `${FIXTURES}/his` }));
  expect(shown.map((e) => e.id)).toEqual(["fixture-sprint", "fixture-course"]);
});

test("the real About entries are the five safety entries, newest first", () => {
  const shown = aboutEntries(loadEntries());
  expect(shown.map((e) => e.id)).toEqual([
    "apart-epistemics-sprint",
    "swarm-weight-reading",
    "bluedot-technical-ai-safety",
    "apart-collusion-sprint",
    "bluedot-agi-strategy",
  ]);
});

test("about.md: credit line under Timeline; ✎ marks only his words; line format unchanged otherwise", () => {
  const md = aboutMarkdown({ ...base, timeline: aboutEntries(loadEntries()) });
  expect(md).toContain(`## Timeline\n\n${CREDIT}\n\n- 2026-11-15: `);
  expect(md).toContain(
    "- 2026-11-15: [Did You Get the Roof Checked? Missing-Fact Probes for LLM Decision Briefings](https://apartresearch.com/sprints/projects/did-you-get-the-roof-checked-missingfact-probes-for-llm-decision-briefings-nqkyx5nrni) - Solo project in Apart Research's AI x Epistemics Research Sprint. LLM briefings for personal decisions raised decisive missing facts more often than inert ones, but seldom said what to do about a decisive unknown: 30% told the person to find it out.\n",
  );
  expect(md).toContain("- 2026-10-16: [BlueDot Impact: AGI Strategy](https://bluedot.org/courses/agi-strategy) - Completed the course, with a personal action plan");
  expect(md).not.toMatch(/^- ✎/m);
  expect(CREDIT).toBe("◆ Compiled by agents from his records; ✎ marks his own words.");

  const his = entry({ id: "h", date: { year: 2026, month: 9 }, title: "His", voice: "me", words: { markdown: "My *own*\nwords.", file: "/x/h.md" } });
  const mine = aboutMarkdown({ ...base, timeline: [...base.timeline, his] });
  expect(mine).toContain("- 2026-11: [Example](https://example.org/) - Example description\n- 2026-10-02: Plain - Second.\n- 2026-09: His - ✎ My *own* words.\n");
  expect(mine).not.toContain("Agent words.");
  expect(mine).not.toContain("/x/h.md");
});

test("Markdown: one line per entry, '- date: [Title](url) - description', in the order given", () => {
  const md = aboutMarkdown(base);
  expect(md).toContain("- 2026-11: [Example](https://example.org/) - Example description\n- 2026-10-02: Plain - Second.\n");
  expect(md).toContain("# Nathan Douglas\n\nhttps://bottomuplabs.ai/about/\n\nFirst paragraph, with [a link](https://l.example).");
  expect(md).toContain("- **Inside a model:** *mech* interp, `code`.");
  expect(md.trimEnd().endsWith("[Résumé (PDF)](https://x.example/resume.pdf)")).toBe(true);
});

test("plain text: credit line, '- date: Title (url) - description', and no Markdown left", () => {
  const his = entry({ id: "h", date: { year: 2026, month: 9 }, title: "His", voice: "me", words: { markdown: "My *own*\n[words](https://w.example).", file: "/x/h.md" } });
  const txt = aboutPlain({ ...base, timeline: [...base.timeline, his] });
  expect(txt).toContain(`Timeline\n\n${CREDIT}\n\n- 2026-11: `);
  expect(txt).toContain("- 2026-11: Example (https://example.org/) - Example description\n- 2026-10-02: Plain - Second.\n- 2026-09: His - ✎ My own words (https://w.example).\n");
  expect(txt).toContain("Nathan Douglas\n\nhttps://bottomuplabs.ai/about/\n\nFirst paragraph, with a link (https://l.example).");
  expect(txt).toContain("- Inside a model: mech interp, code.");
  expect(txt).not.toMatch(/[*`#\[]/);
  expect(txt.trimEnd().endsWith("Résumé (PDF): https://x.example/resume.pdf")).toBe(true);
});

test("both copies: on the ✎ fixture (fixture-span), ✎ comes after the agent's date and title, right before his words", () => {
  const span = loadEntries({ dir: FIXTURES, his: `${FIXTURES}/his` }).find((e) => e.id === "fixture-span")!;
  expect(span.voice).toBe("me");
  const md = aboutMarkdown({ ...base, timeline: [span] });
  const txt = aboutPlain({ ...base, timeline: [span] });
  expect(md).toContain("\n- 2024-05: An entry with an end - ✎ His own words about the span, across *two* lines.\n");
  expect(txt).toContain("\n- 2024-05: An entry with an end - ✎ His own words about the span, across two lines.\n");
  for (const copy of [md, txt]) {
    const line = copy.split("\n").find((l) => l.includes("An entry with an end"))!;
    // The mark sits after the title: the date and title are outside it.
    expect(line.indexOf("✎")).toBeGreaterThan(line.indexOf("An entry with an end"));
    expect(line).not.toMatch(/^- ✎/);
    expect(copy).not.toContain("Agent words that his file replaces.");
    // Tags and sources are not in the copies at all.
    expect(copy).not.toContain("fixture/three");
    expect(copy).not.toContain("infra");
  }
});

test("plainText leaves underscores and asterisks inside words alone", () => {
  expect(plainText("snake_case and 2*3*4")).toBe("snake_case and 2*3*4");
});
