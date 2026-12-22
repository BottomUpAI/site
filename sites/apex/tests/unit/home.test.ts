// Home is the dashboard: his line, the grid of days, the timeline's coarser
// rows, and empty slots the live script fills. Nothing else shows as text.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { Window } from "happy-dom";
import { beforeAll, describe, expect, test } from "vitest";
import { parse } from "yaml";
import { loadDays } from "@bottomuplabs/ui/days";
import { loadEntries } from "@bottomuplabs/ui/timeline/load";
import Home from "../../src/components/Home.astro";
import { latestLine } from "../../src/lib/lines";

const site = fileURLToPath(new URL("../..", import.meta.url));
const LINES = fileURLToPath(new URL("../fixtures/lines", import.meta.url));
const TIMELINE = fileURLToPath(new URL("../fixtures/timeline", import.meta.url));
const DAYS = fileURLToPath(new URL("../../../blog/tests/fixtures/days", import.meta.url));

const SLOTS = ["dots", "cards", "notebook", "council-today", "council-week", "council-month", "lights", "incidents"];

type Props = Parameters<typeof Home>[0];

function props(over: Partial<Props> = {}): Props {
  const { days, index } = loadDays(DAYS);
  return {
    name: "Nathan Douglas",
    line: latestLine(LINES),
    days,
    index,
    entries: loadEntries({ dir: TIMELINE, his: `${TIMELINE}/his` }),
    month: "2026-12",
    ...over,
  };
}

async function render(over: Partial<Props> = {}): Promise<Document> {
  const container = await AstroContainer.create();
  const html = await container.renderToString(Home, { props: { ...props(over) } });
  const window = new Window();
  window.document.body.innerHTML = `<main>${html}</main>`;
  return window.document as unknown as Document;
}

/** Text nodes in <main> that would show: Ruling 5's exceptions are cards,
 *  visually hidden text, templates, the grid's skip link, a turn's authorship
 *  label, what a turn says (his line, the council's summaries) and the
 *  notebook title. */
function strayText(doc: Document): string[] {
  const main = doc.querySelector("main")!;
  const walker = doc.createTreeWalker(main, 4 /* NodeFilter.SHOW_TEXT */);
  const stray: string[] = [];
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    if (node.parentElement?.closest(".card, .vh, template, .skip, .turn > .rail .label, .turn .said, #notebook")) continue;
    if (node.textContent!.trim() !== "") stray.push(node.textContent!);
  }
  return stray;
}

test("home has no visible text but his line", async () => {
  const doc = await render();
  expect(strayText(doc)).toEqual([]);
  // The exceptions hold only what they should: one turn (his), no notebook yet.
  expect([...doc.querySelectorAll("main .turn .said")].map((s) => s.textContent!.trim())).toEqual(["fixture line  *stars* <b>bold</b>"]);
  expect(doc.getElementById("notebook")!.textContent).toBe("");
});

test("his line sits in a me turn labeled ✎ NATE", async () => {
  const doc = await render();
  const line = doc.getElementById("line")!;
  expect(line.getAttribute("data-date")).toBe("2026-12-21");
  const turn = line.querySelector(":scope > .turn")!;
  expect(turn.getAttribute("data-voice")).toBe("me");
  expect(turn.getAttribute("data-by")).toBe("Nate");
  expect(turn.querySelector(".rail .label")?.textContent).toBe("✎ NATE");
  expect(turn.querySelector(".card")?.textContent).toContain("2026-12-21");
  const p = turn.querySelector(".said > p")!;
  expect(p.textContent).toBe("fixture line  *stars* <b>bold</b>  ");
});

test("the line's markup characters are text", async () => {
  const doc = await render();
  const said = doc.querySelector("#line .said")!;
  expect(said.querySelector("b, em, strong")).toBeNull();
  expect(said.children).toHaveLength(1);
  expect(said.querySelector("p")!.children).toHaveLength(0);
  expect(said.textContent).toContain("<b>bold</b>");
  expect(said.textContent).toContain("*stars*");
});

test("no lines folder means no #line element", async () => {
  expect(latestLine(join(tmpdir(), "apex-home-no-lines"))).toBeUndefined();
  const doc = await render({ line: undefined });
  expect(doc.getElementById("line")).toBeNull();
  expect(doc.querySelector("main .turn")).toBeNull();
  expect(strayText(doc)).toEqual([]);
});

test("the page order: hidden name, line, top slots, grid, rows, the rest of the slots", async () => {
  const doc = await render();
  const order = [...doc.querySelector("main")!.children].filter((el) => el.tagName !== "TEMPLATE").map((el) => (el.id === "" ? el.className.split(" ")[0] : `#${el.id}`));
  expect(order).toEqual([
    "#name",
    "#line",
    "#dots",
    "#cards",
    "#notebook",
    "day-grid",
    "rows",
    "#council-today",
    "#council-week",
    "#council-month",
    "#lights",
    "#incidents",
  ]);
  const h1 = doc.querySelector("main h1")!;
  expect(h1.classList.contains("vh")).toBe(true);
  expect(h1.textContent).toBe("Nathan Douglas");
});

test("timeline rows: 12 month cells and one cell per earlier year, each a link to /timeline/ with an accessible name", async () => {
  const doc = await render();
  const section = doc.querySelector("section.rows")!;
  expect(section.getAttribute("aria-label")).toBe("Timeline, by month and year");
  const months = [...doc.querySelectorAll(".rows .months > a.cell")];
  const years = [...doc.querySelectorAll(".rows .years > a.cell")];
  expect(months).toHaveLength(12);
  // Newest first, as the grid's weeks are.
  expect(months.map((m) => m.getAttribute("aria-label"))).toEqual([
    "Dec 2026: 0 timeline entries",
    "Nov 2026: 1 timeline entry",
    "Oct 2026: 1 timeline entry",
    "Sep 2026: 0 timeline entries",
    "Aug 2026: 0 timeline entries",
    "Jul 2026: 0 timeline entries",
    "Jun 2026: 0 timeline entries",
    "May 2026: 0 timeline entries",
    "Apr 2026: 0 timeline entries",
    "Mar 2026: 0 timeline entries",
    "Feb 2026: 0 timeline entries",
    "Jan 2026: 0 timeline entries",
  ]);
  // Every year before this one back to the first entry's, empty years included.
  expect(years.map((y) => y.getAttribute("aria-label"))).toEqual([
    "2025: 1 timeline entry",
    "2024: 1 timeline entry",
    "2023: 1 timeline entry",
    "2022: 0 timeline entries",
    "2021: 0 timeline entries",
    "2020: 1 timeline entry",
  ]);
  for (const cell of [...months, ...years]) {
    expect(cell.getAttribute("href")).toBe("/timeline/");
    const card = doc.getElementById(cell.getAttribute("aria-describedby")!);
    expect(card?.matches("span.card[role=tooltip]")).toBe(true);
    expect(card?.previousElementSibling).toBe(cell);
  }
  // A reading: the card says the value, the time and the source.
  const nov = doc.getElementById(months[1]!.getAttribute("aria-describedby")!)!;
  expect(nov.textContent).toBe("1 timeline entry · Nov 2026 · timeline");
  // Shading follows the count, never voice: empty cells are level 0.
  expect(months[0]!.getAttribute("data-level")).toBe("0");
  expect(months[1]!.getAttribute("data-level")).toBe("4");
});

test("timeline rows never overlap: with HOME_MONTH=2027-03, 2026 is not in the years row, and an entry dated 2026-01 is in neither row", async () => {
  const entries = [...props().entries, { ...props().entries[0]!, id: "jan-2026", date: { year: 2026, month: 1 } }];
  const doc = await render({ month: "2027-03", entries });
  const months = [...doc.querySelectorAll(".rows .months > a.cell")].map((m) => m.getAttribute("aria-label")!);
  expect(months.map((m) => m.split(":")[0])).toEqual(["Mar 2027", "Feb 2027", "Jan 2027", "Dec 2026", "Nov 2026", "Oct 2026", "Sep 2026", "Aug 2026", "Jul 2026", "Jun 2026", "May 2026", "Apr 2026"]);
  expect(months.some((m) => m.startsWith("Jan 2026"))).toBe(false);
  const years = [...doc.querySelectorAll(".rows .years > a.cell")].map((y) => y.getAttribute("aria-label")!);
  expect(years.some((y) => y.startsWith("2026"))).toBe(false);
  expect(years[0]).toBe("2025: 1 timeline entry");
  // The year-only 2020 entry counts where its year is shown.
  expect(years.at(-1)).toBe("2020: 1 timeline entry");
  // Every count on home: the two 2026 entries in the window, plus the whole years; jan-2026 is nowhere.
  const total = [...months, ...years].reduce((sum, label) => sum + Number(/: (\d+)/.exec(label)![1]), 0);
  expect(total).toBe(entries.length - 1);
});

test("timeline rows: no entries, no rows", async () => {
  const doc = await render({ entries: [] });
  expect(doc.querySelector(".rows")).toBeNull();
});

test("every live slot is present, empty and hidden", async () => {
  const doc = await render();
  for (const id of SLOTS) {
    const slot = doc.getElementById(id);
    expect(slot?.tagName, id).toBe("DIV");
    expect(slot!.hasAttribute("hidden"), id).toBe(true);
    expect(slot!.getAttribute("aria-live"), id).toBe("off");
    expect(slot!.childNodes, id).toHaveLength(0);
  }
  // The markup the script clones.
  const tpl = (id: string) => (doc.getElementById(id) as HTMLTemplateElement | null)?.content;
  expect(tpl("tpl-dot")?.querySelector(".dot + .card[role=tooltip]")).not.toBeNull();
  expect(tpl("tpl-light")?.querySelector(".light + .card[role=tooltip]")).not.toBeNull();
  const turn = tpl("tpl-turn")?.querySelector(".turn")!;
  expect(turn.getAttribute("data-voice")).toBe("agent");
  expect(turn.querySelector(":scope > .rail > .label")).not.toBeNull();
  expect(turn.querySelector(":scope > .card[role=tooltip]")).not.toBeNull();
  expect(turn.querySelector(":scope > .said")?.childNodes).toHaveLength(0);
});

describe("the built front page", () => {
  let html = "";
  beforeAll(() => {
    const out = mkdtempSync(join(tmpdir(), "apex-home-"));
    const run = spawnSync(fileURLToPath(new URL("../../../../node_modules/.bin/astro", import.meta.url)), ["build", "--outDir", out], {
      cwd: site,
      encoding: "utf8",
      env: { ...process.env, LINES_DIR: LINES, DAYS_DIR: DAYS, TIMELINE_DIR: TIMELINE, HIS_TIMELINE_DIR: `${TIMELINE}/his`, HOME_MONTH: "2026-12" },
    });
    expect(run.status, run.stdout + run.stderr).toBe(0);
    html = readFileSync(join(out, "index.html"), "utf8");
  }, 180_000);

  test("focus, bio and links are not rendered", () => {
    const source = readFileSync(join(site, "src/content/pages/home.md"), "utf8");
    const [, front, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(source)!;
    const data = parse(front!) as { name: string; focus: string; description: string; links: { href: string }[] };
    expect(html).toMatch(new RegExp(`<h1 id="name" class="vh"[^>]*>${data.name}</h1>`));
    expect(html).not.toContain(data.focus);
    expect(html).not.toContain(body!.trim().slice(0, 40));
    expect(html).not.toContain("link-row");
    for (const link of data.links) if (!link.href.startsWith("mailto:")) expect(html).not.toContain(`href="${link.href}"`);
    // The description is still the page's meta description.
    expect(html).toContain(`<meta name="description" content="${data.description}"`);
  });

  // The CSP allows scripts from this origin only: the live script must be an
  // external file, never inline.
  test("dist/index.html has no inline script", () => {
    const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
    expect(scripts).toHaveLength(1);
    expect(scripts[0]![1]).toMatch(/^ type="module" src="\/_astro\/[^"]+\.js"$/);
    expect(scripts[0]![2]).toBe("");
  });

  test("the build reads his line from LINES_DIR", () => {
    expect(html).toMatch(/<div id="line" data-date="2026-12-21"/);
    expect(html).toContain("fixture line  *stars* &lt;b&gt;bold&lt;/b&gt;  ");
  });
});
