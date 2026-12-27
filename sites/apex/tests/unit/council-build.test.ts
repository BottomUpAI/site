// The build's council page: a heading, empty hidden panels, one ◆ turn around
// them, and one external script (the CSP allows no inline script).
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Window } from "happy-dom";
import { beforeAll, expect, test } from "vitest";

const site = fileURLToPath(new URL("../..", import.meta.url));
const JOURNALS = fileURLToPath(new URL("../../../blog/tests/fixtures/journals", import.meta.url));
const TIMELINE = fileURLToPath(new URL("../fixtures/timeline", import.meta.url));
const DAYS = fileURLToPath(new URL("../../../blog/tests/fixtures/days", import.meta.url));

let html = "";
let doc: Document;
beforeAll(() => {
  const out = mkdtempSync(join(tmpdir(), "apex-council-"));
  const run = spawnSync(fileURLToPath(new URL("../../../../node_modules/.bin/astro", import.meta.url)), ["build", "--outDir", out], {
    cwd: site,
    encoding: "utf8",
    env: { ...process.env, COUNCIL_PAGE: "1", JOURNALS_DIR: JOURNALS, DAYS_DIR: DAYS, TIMELINE_DIR: TIMELINE, HIS_TIMELINE_DIR: `${TIMELINE}/his`, HOME_MONTH: "2026-12" },
  });
  expect(run.status, run.stdout + run.stderr).toBe(0);
  html = readFileSync(join(out, "council", "index.html"), "utf8");
  const window = new Window();
  window.document.documentElement.innerHTML = html;
  doc = window.document as unknown as Document;
}, 180_000);

test("the page has its h1 and every panel is an empty, hidden, labelled region", () => {
  expect(doc.querySelectorAll("h1")).toHaveLength(1);
  expect(doc.querySelector("h1")!.className).toBe("council-title");
  expect(doc.querySelector("h1")!.textContent).toBe("Council");
  const panels = [...doc.querySelectorAll("main section.panel")];
  expect(panels.map((p) => p.id)).toEqual(["c-now", "c-today", "c-offices", "c-queue", "c-incidents"]);
  for (const p of panels) {
    expect(p.hasAttribute("hidden")).toBe(true);
    expect(p.getAttribute("aria-labelledby")).toBeTruthy();
    expect(doc.getElementById(p.getAttribute("aria-labelledby")!)!.querySelector(".vh")!.textContent).toBeTruthy();
  }
  const slots = [...doc.querySelectorAll("main [data-slot]")];
  expect(slots.length).toBeGreaterThan(5);
  expect(slots.every((s) => s.hasAttribute("hidden") && s.children.length === 0 && s.textContent === "")).toBe(true);
});

test("the whole page is one agent turn, ◆, and nothing in it is prose", () => {
  const turns = [...doc.querySelectorAll("main .turn")];
  expect(turns).toHaveLength(1);
  expect(turns[0]!.getAttribute("data-voice")).toBe("agent");
  expect(turns[0]!.querySelector(".label")!.textContent).toBe("◆ THE WORKSHOP");
  expect([...turns[0]!.querySelectorAll(".panel")]).toHaveLength(5);
  expect(doc.querySelector("main")!.querySelectorAll("p")).toHaveLength(0);
  expect(doc.querySelector("main")!.textContent!.replace(/\s+/g, "")).toBe("Council◆THEWORKSHOPtheWorkshop·agentpagenowAgentsworkingnowtodayETCouncilturnstoday,NewYorktimeofficesCouncilactions,adayatatimequeueThequeue,byofficeandbydayincidentsIncidents");
});

test("no inline script: two external modules from this origin (the cards script and the page's own)", () => {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
  expect(scripts).toHaveLength(2);
  for (const s of scripts) {
    expect(s[1]).toMatch(/src="\/_astro\/[^"]+\.js"/);
    expect(s[2]).toBe("");
  }
  expect(html).not.toMatch(/\son[a-z]+=/);
});

test("the page reads only its three feeds", () => {
  const js = readFileSync(join(site, "src/scripts/council.ts"), "utf8");
  expect(js).toContain("COUNCIL_FEEDS");
  const render = readFileSync(join(site, "src/scripts/council-render.ts"), "utf8");
  expect(render).toMatch(/COUNCIL_FEEDS = \["council", "activity", "incidents"\]/);
  expect(render).not.toMatch(/innerHTML|insertAdjacentHTML|outerHTML|document\.write/);
});

test("the meta description says what the page is (Dec 27: a real sentence, not a label); it is metadata, not page text, and the og copy is the same", () => {
  const d = doc.querySelector('meta[name="description"]')!.getAttribute("content")!;
  expect(d).toMatch(/Small Council/);
  expect(d.length).toBeLessThanOrEqual(200);
  expect(doc.querySelector('meta[property="og:description"]')!.getAttribute("content")).toBe(d);
});
