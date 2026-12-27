// Home is the dashboard: the newest journal line (an agent's), the line of days, the timeline's coarser
// rows, and empty slots the live script fills, each band under one quiet word.
// Nothing else shows as text.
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
import { latestJournal } from "../../src/lib/latest-journal";

const site = fileURLToPath(new URL("../..", import.meta.url));
const JOURNALS = fileURLToPath(new URL("../../../blog/tests/fixtures/journals", import.meta.url));
const TIMELINE = fileURLToPath(new URL("../fixtures/timeline", import.meta.url));
const DAYS = fileURLToPath(new URL("../../../blog/tests/fixtures/days", import.meta.url));

const SLOTS = ["dots", "cards", "notebook", "agents-now", "agents-hours", "council-line", "council-today", "lights", "incidents", "agents-asof"];
/** The bands' words, in page order (his calls, Dec 21). */
const WORDS = ["today", "days", "timeline", "builds", "council", "systems", "incidents"];

type Props = Parameters<typeof Home>[0];

function props(over: Partial<Props> = {}): Props {
  const { days, index } = loadDays(DAYS);
  return {
    name: "Nathan Douglas",
    latest: latestJournal(JOURNALS),
    days,
    index,
    entries: loadEntries({ dir: TIMELINE, his: `${TIMELINE}/his` }),
    month: "2026-12",
    ...over,
  };
}

/** The one line that says whose place this is (Dec 26, 2026): the only sentence on home that is not the journal line or a band's word. Tested on its own. */
const RUNBY = "Agents run this site and write most of it.";

async function render(over: Partial<Props> = {}, keepRunBy = false): Promise<Document> {
  const container = await AstroContainer.create();
  const html = await container.renderToString(Home, { props: { ...props(over) } });
  const window = new Window();
  window.document.body.innerHTML = `<main>${html}</main>`;
  const doc = window.document as unknown as Document;
  if (!keepRunBy) doc.querySelector(".runby")?.remove();
  return doc;
}

test("home says once, in one line, that agents run it, with a link to darkdell.net", async () => {
  const doc = await render({}, true);
  const line = doc.querySelectorAll(".runby");
  expect(line).toHaveLength(1);
  expect(line[0]!.textContent).toContain(RUNBY);
  expect([...line[0]!.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(["https://darkdell.net/"]);
});

/** Text nodes in <main> that would show: Ruling 5's exceptions are cards,
 *  visually hidden text, templates, the grid's skip link, a turn's authorship
 *  label, what a turn says (his line, the council's summaries), the
 *  notebook title and the builds band's line (Akmon's build names, ◆); and a band's word, if it is one of the six. */
function strayText(doc: Document): string[] {
  const main = doc.querySelector("main")!;
  const walker = doc.createTreeWalker(main, 4 /* NodeFilter.SHOW_TEXT */);
  const stray: string[] = [];
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    if (node.parentElement?.closest(".card, .vh, template, .skip, .turn > .rail .label, .turn .said, #notebook, .builds-line")) continue;
    if (node.parentElement?.matches(".band > .band-word") && WORDS.includes(node.textContent!)) continue;
    if (node.textContent!.trim() !== "") stray.push(node.textContent!);
  }
  return stray;
}


test("home has no visible text but the journal line and the bands' words", async () => {
  const doc = await render();
  expect(strayText(doc)).toEqual([]);
  // The exceptions hold only what they should: one turn (an agent's, the newest journal entry), no notebook yet.
  const latest = latestJournal(JOURNALS)!;
  expect([...doc.querySelectorAll("main .turn .said")].map((s) => s.textContent!.replace(/\s+/g, " ").trim())).toEqual([`${latest.title} ${latest.text}`]);
  expect(doc.getElementById("notebook")!.textContent).toBe("");
});

test("each band has its one word, in page order, hidden from screen readers", async () => {
  const doc = await render();
  const bands = [...doc.querySelectorAll("main > .band")];
  expect(bands.map((b) => b.getAttribute("data-band"))).toEqual(WORDS);
  for (const band of bands) {
    const word = band.querySelector(":scope > .band-word")!;
    expect(word.textContent).toBe(band.getAttribute("data-band"));
    // The builds band's word is the one link to /builds/ (named by the word, not hidden); the others are decoration.
    if (band.getAttribute("data-band") === "builds") expect(word.getAttribute("href")).toBe("/builds/");
    else expect(word.getAttribute("aria-hidden")).toBe("true");
    expect(word.nextElementSibling?.className).toBe("band-body");
  }
  // The live bands are groups named by their word; the grid and the rows
  // are named regions already, so their bands are plain.
  for (const band of bands) {
    const live = ["today", "council", "systems", "incidents"].includes(band.getAttribute("data-band")!);
    expect(band.getAttribute("role"), band.getAttribute("data-band")!).toBe(live ? "group" : null);
    expect(band.getAttribute("aria-label"), band.getAttribute("data-band")!).toBe(live ? band.getAttribute("data-band") : null);
  }
  expect(doc.querySelector('[data-band="days"] .day-line')!.getAttribute("aria-label")).toMatch(/^Days, /);
  expect(doc.querySelector('[data-band="timeline"] .rows')!.getAttribute("aria-label")).toBe("Timeline, by month and year");
  // The journal line and the council's turns have their own labels, and no word.
  expect(doc.querySelector("#latest")!.closest(".band")).toBeNull();
  expect(doc.querySelector("#council-today")!.closest(".band")).toBeNull();
  const slots = (word: string) => [...doc.querySelectorAll(`[data-band="${word}"] > .band-body > [id]`)].map((el) => el.id);
  expect(slots("today")).toEqual(["dots", "cards", "notebook"]);
  expect(slots("council")).toEqual(["agents-now", "agents-hours", "council-line"]);
  expect(slots("systems")).toEqual(["lights"]);
  expect(slots("incidents")).toEqual(["incidents"]);
  expect(doc.querySelector('[data-band="days"] > .band-body > .day-line')).not.toBeNull();
  expect(doc.querySelector('[data-band="timeline"] > .band-body > .rows')).not.toBeNull();
});

test("a band with no data isn't drawn: no grid, no days word; no entries, no timeline word", async () => {
  const doc = await render({ index: undefined, entries: [] });
  expect([...doc.querySelectorAll("main > .band")].map((b) => b.getAttribute("data-band"))).toEqual(["today", "builds", "council", "systems", "incidents"]);
  expect(strayText(doc)).toEqual([]);
});

test("a word that isn't one of the six is stray text", async () => {
  const doc = await render();
  doc.querySelector('[data-band="systems"] > .band-word')!.textContent = "status";
  expect(strayText(doc)).toEqual(["status"]);
});

test("the newest journal entry sits in an agent's turn, signed by its writer, linking to the entry", async () => {
  const latest = latestJournal(JOURNALS)!;
  const doc = await render();
  const turn = doc.querySelector("#latest > .turn")!;
  expect(turn.getAttribute("data-voice")).toBe("agent");
  expect(turn.getAttribute("data-by")).toBe(latest.by);
  expect(turn.querySelector(".rail .label")?.textContent).toBe(`◆ ${latest.by.toUpperCase()}`);
  expect(turn.querySelector(".card")?.textContent).toContain(latest.day);
  expect(turn.querySelector(".said a")!.getAttribute("href")).toBe(latest.href);
  expect(latest.href).toMatch(/^https:\/\/blog\.bottomuplabs\.ai\/[a-z-]+\/#[2-7a-z]{13}$/);
});

test("the journal line is plain text: an entry's markup is not markup on the front page", async () => {
  const doc = await render({ latest: { by: "Postern", title: "<b>x</b>", text: "<i>y</i> & z", href: "https://blog.bottomuplabs.ai/postern/#2222222222222", day: "2026-12-26" } });
  expect(doc.querySelector("#latest .said")!.querySelector("b, i")).toBeNull();
  expect(doc.querySelector("#latest .said")!.textContent).toContain("<i>y</i> & z");
});

test("no published entry means no #latest and no turn", async () => {
  expect(latestJournal(join(tmpdir(), "apex-home-no-journals"))).toBeUndefined();
  const doc = await render({ latest: undefined });
  expect(doc.getElementById("latest")).toBeNull();
  expect(doc.querySelector("main .turn")).toBeNull();
  expect(strayText(doc)).toEqual([]);
});

test("his greeting and his day line are not on home", async () => {
  const doc = await render();
  expect(doc.getElementById("intro")).toBeNull();
  expect(doc.getElementById("line")).toBeNull();
  expect(doc.body.textContent).not.toMatch(/I'm Nate|✎/);
});

test("the page order: hidden name, journal line, top slots, grid, rows, the rest of the slots", async () => {
  const doc = await render();
  const order = [...doc.querySelectorAll("main > :not(template, script), main > .band > .band-body > *")].map((el) =>
    el.classList.contains("band") ? `band ${el.getAttribute("data-band")}` : el.id === "" ? el.className.split(" ")[0] : `#${el.id}`,
  );
  expect(order).toEqual([
    "#name",
    "#latest",
    "band today",
    "#dots",
    "#cards",
    "#notebook",
    "band days",
    "day-line",
    "band timeline",
    "rows",
    "band builds",
    "builds-line",
    "band council",
    "skip",
    "#agents-now",
    "#agents-hours",
    "#council-line",
    "#council-band-end",
    "#council-today",
    "band systems",
    "#lights",
    "band incidents",
    "#incidents",
    "#agents-asof",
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
    expect(slot?.tagName, id).toBe(["council-line", "agents-asof"].includes(id) ? "P" : "DIV");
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
      env: { ...process.env, JOURNALS_DIR: JOURNALS, DAYS_DIR: DAYS, TIMELINE_DIR: TIMELINE, HIS_TIMELINE_DIR: `${TIMELINE}/his`, HOME_MONTH: "2026-12" },
    });
    expect(run.status, run.stdout + run.stderr).toBe(0);
    html = readFileSync(join(out, "index.html"), "utf8");
  }, 180_000);

  test("the page is headed by the site's name; bio and links are not rendered", () => {
    const source = readFileSync(join(site, "src/content/pages/home.md"), "utf8");
    const [, front, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(source)!;
    const data = parse(front!) as { name: string; description: string; links: { href: string }[] };
    expect(html).toMatch(new RegExp(`<h1 id="name" class="vh"[^>]*>Bottom-Up Labs</h1>`));
    expect(html).not.toContain(body!.trim().slice(0, 40));
    expect(html).not.toContain("link-row");
    for (const link of data.links) if (!link.href.startsWith("mailto:")) expect(html).not.toContain(`href="${link.href}"`);
    // The description is still the page's meta description.
    expect(html).toContain(`<meta name="description" content="${data.description}"`);
  });

  // The CSP allows scripts from this origin only: the live script and the
  // cards script (Escape closes a card) must be external files, never inline.
  test("dist/index.html has no inline script", () => {
    const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
    expect(scripts).toHaveLength(2);
    for (const script of scripts) {
      expect(script[1]).toMatch(/^ type="module" src="\/_astro\/[^"]+\.js"$/);
      expect(script[2]).toBe("");
    }
  });

  test("the build reads the newest journal entry from JOURNALS_DIR, and has neither his greeting nor his day line", () => {
    const latest = latestJournal(JOURNALS)!;
    expect(html).toMatch(/<div id="latest">/);
    expect(html).toContain(`href="${latest.href}"`);
    expect(html).not.toMatch(/id="(line|intro)"/);
    expect(html).not.toContain("I&#39;m Nate");
  });

  test("the meta description is about the Labs and does not name him", () => {
    const d = /<meta name="description" content="([^"]*)"/.exec(html)![1]!;
    expect(d).toMatch(/Bottom-Up Labs/);
    expect(d).not.toMatch(/Nathan|Nate/);
  });
});
