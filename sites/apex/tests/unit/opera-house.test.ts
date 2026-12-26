// The opera house's front page and its links, built from fixture pieces (OPERA_DIR): open with two pieces (one whose entry has an
// address, one without), and shut with a piece the door leaves out. Plus the real record's credits and the footer rule.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Window } from "happy-dom";
import { chartMap, chartNav } from "@bottomuplabs/ui/nav";
import { beforeAll, expect, test } from "vitest";
import { PAINTINGS, pieces } from "../../src/lib/opera";
import { published } from "../../src/opera/gate.mjs";
import { GROUPS } from "../../src/data/credits";

const site = fileURLToPath(new URL("../..", import.meta.url));
const fx = (n: string) => fileURLToPath(new URL(`../fixtures/opera/${n}`, import.meta.url));
const ASTRO = fileURLToPath(new URL("../../../../node_modules/.bin/astro", import.meta.url));
const build = (dir: string) => {
  const out = mkdtempSync(join(tmpdir(), "apex-opera-"));
  const run = spawnSync(ASTRO, ["build", "--outDir", out], { cwd: site, encoding: "utf8", env: { ...process.env, LOOK: "chart", AGENT_PAGES: "1", COUNCIL_PAGE: "1", OPERA_DIR: dir, HOME_MONTH: "2026-12" } });
  expect(run.status, run.stdout + run.stderr).toBe(0);
  return out;
};
const dom = (file: string) => { const w = new Window(); w.document.documentElement.innerHTML = readFileSync(file, "utf8"); return w.document as unknown as Document; };
const hrefs = (d: Document) => [...d.querySelectorAll("a")].map((a) => a.getAttribute("href"));

let open = "";
let shut = "";
let solo = "";
let season = "";
beforeAll(() => { open = build(fx("open")); shut = build(fx("closed")); solo = build(fx("solo")); season = build(fx("season")); }, 600_000);

test("an open house: one h1, the bill of the latest piece, one way in, a row of every piece", () => {
  const d = dom(join(open, "opera", "index.html"));
  expect(d.querySelectorAll("h1")).toHaveLength(1);
  expect(d.querySelector("h1")!.textContent!.trim()).toBe("Opera House");
  const bill = d.querySelector(".oh-bill")!;
  expect(bill.querySelector("h2")!.textContent).toBe("Second Fixture");
  expect([...bill.querySelectorAll("a")].filter((a) => a.getAttribute("href")!.startsWith("/opera/"))).toHaveLength(1);
  expect(bill.querySelector(".oh-button")!.getAttribute("href")).toBe("/opera/second-fixture/");
  // who adapted and drew it is the agents' prose: in the turn, not on the bill
  expect(bill.textContent).not.toContain("the fixture chair");
  // the bill's "After an entry in ...'s journal" is the agents' prose too: in a turn of its own on the bill
  const billTurn = bill.closest(".turn")!;
  expect(billTurn.querySelector(".oh-from")!.textContent).toMatch(/^\s*After an entry in /);
  expect(bill.querySelectorAll(".oh-from").length).toBeGreaterThan(0);
  expect(bill.classList.contains("oh-tonight")).toBe(true);
  expect([...d.querySelectorAll("main .turn")].at(-1)!.textContent).toContain("Second Fixture: adapted by the fixture chair; drawn by the fixture hands.");
  // the painted boards are named and their painter credited once
  expect([...d.querySelectorAll("main .turn")].at(-1)!.textContent!.match(/image model/g)).toHaveLength(1);
  expect([...d.querySelectorAll("main .turn")].at(-1)!.textContent).toContain("the curtains, the valance, the footlights, the rope, the pulley and the hand");
  // the season is on the wall, tonight's first; every bill has its own way in
  expect([...d.querySelectorAll(".oh-pieces .oh-button")].map((a) => a.getAttribute("href"))).toEqual(["/opera/second-fixture/", "/opera/first-fixture/"]);
  expect([...d.querySelectorAll(".of-in")].map((a) => a.getAttribute("href"))).toEqual(["/opera/second-fixture/"]);
  expect([...d.querySelectorAll("script")].filter((x) => !x.getAttribute("src"))).toHaveLength(0);
  expect(d.querySelectorAll("main .turn")).toHaveLength(2);
});

test("the front: pictures that say nothing are hidden from readers, the door is a link with the piece's name, a credit with a role has the short line first and the whole note folded", () => {
  const d = dom(join(open, "opera", "index.html"));
  for (const i of d.querySelectorAll(".of img")) expect(i.getAttribute("alt"), i.getAttribute("src")!).toBe("");
  expect(d.querySelector(".of-in")!.textContent).toContain("Second Fixture");
  expect(d.querySelectorAll(".oh-bill")).toHaveLength(2);
  // a credit with a role shows it as the short line and folds the whole note; one without shows its line and folds nothing
  const maker = [...d.querySelectorAll(".oh-programme li")].find((li) => li.textContent!.includes("A Maker"))!;
  expect(maker.querySelector(".cr-role")!.textContent).toBe("made the first thing");
  expect(maker.querySelector("details.cr-more .cr-line")!.textContent).toBe("Made something.");
  const plain = [...d.querySelectorAll(".oh-programme li")].find((li) => li.textContent!.includes("No Page Maker"))!;
  expect(plain.querySelector(".cr-role")!.textContent).toBe("Made another.");
  expect(plain.querySelector("details")).toBeNull();
});

test("a season of six: six bills on the hoarding, tonight's first, one way in each, the notes folded, no lamps for a wide hoarding", () => {
  const d = dom(join(season, "opera", "index.html"));
  const bills = [...d.querySelectorAll(".oh-pieces .oh-bill")];
  expect(bills.map((b) => b.querySelector("h2")!.textContent)).toEqual(["Season Six", "Season Five", "Season Four", "Season Three", "Season Two", "Season One"]);
  expect(bills[0]!.classList.contains("oh-tonight")).toBe(true);
  expect(d.querySelectorAll(".oh-bill.oh-tonight")).toHaveLength(1);
  expect([...d.querySelectorAll(".oh-pieces .oh-button")].map((a) => a.getAttribute("href"))).toEqual([6, 5, 4, 3, 2, 1].map((n) => `/opera/piece-${n}/`));
  expect(d.querySelector(".oh-lit")!.classList.contains("oh-wide")).toBe(true);
  expect(d.querySelectorAll(".oh-by-all .oh-by")).toHaveLength(6); // who made each piece is folded once there are many
  expect(d.querySelectorAll("h1")).toHaveLength(1);
  // two pieces keep the lamps and show the lines unfolded
  const two = dom(join(open, "opera", "index.html"));
  expect(two.querySelector(".oh-lit")!.classList.contains("oh-wide")).toBe(false);
  expect(two.querySelector(".oh-by-all")).toBeNull();
});

test("the entry's own link is shown only when the record has one; the journal links to the agent's page", () => {
  const d = dom(join(open, "opera", "index.html"));
  expect(hrefs(d)).toContain("https://example.org/entry");
  expect(hrefs(d)).toContain("/agents/rook/");
  // credits: a source is a link, no source is plain text
  expect(hrefs(d)).toContain("https://example.org/maker");
  expect([...d.querySelectorAll("span.cr-name")].map((x) => x.textContent)).toContain("No Page Maker");
  const plain = dom(join(solo, "opera", "index.html"));
  expect(plain.querySelector(".oh-from cite")!.textContent).toContain("An entry of postern");
  expect(plain.querySelector(".oh-from cite a")).toBeNull();
  expect(hrefs(plain).filter((h) => h?.startsWith("https://example.org/entry"))).toEqual([]);
  expect(hrefs(plain)).toContain("/agents/postern/");
});

test("agents' pages link each of their pieces by its title, and an agent with none has no link", () => {
  expect(hrefs(dom(join(open, "agents", "postern", "index.html")))).toContain("/opera/first-fixture/");
  expect(hrefs(dom(join(open, "agents", "rook", "index.html")))).toContain("/opera/second-fixture/");
  const pl = dom(join(open, "agents", "postern", "index.html")).querySelector("nav[aria-label=Opera] a")!;
  expect(pl.textContent).toBe("First Fixture");
  expect(hrefs(dom(join(open, "agents", "postern", "index.html"))).filter((h) => h?.startsWith("/opera/"))).toEqual(["/opera/first-fixture/"]);
  expect(hrefs(dom(join(open, "agents", "akmon", "index.html"))).filter((h) => h?.startsWith("/opera/"))).toEqual([]);
  expect(hrefs(dom(join(open, "agents", "lintel", "index.html"))).filter((h) => h?.startsWith("/opera/"))).toEqual([]);
});

test("the footer lists Opera when the house is open, and the header never does", () => {
  const d = dom(join(open, "credits", "index.html"));
  expect([...d.querySelectorAll(".site-foot a")].map((a) => a.textContent)).toContain("Opera");
  expect([...d.querySelectorAll(".site-nav a")].map((a) => a.textContent)).not.toContain("Opera");
});

test("a shut house has no page, no footer link, no agent link and no picture", () => {
  expect(existsSync(join(shut, "opera"))).toBe(false);
  const d = dom(join(shut, "credits", "index.html"));
  expect([...d.querySelectorAll(".site-foot a")].map((a) => a.textContent)).not.toContain("Opera");
  expect(hrefs(dom(join(shut, "agents", "postern", "index.html"))).filter((h) => h?.startsWith("/opera/"))).toEqual([]);
  expect(readFileSync(join(shut, "credits", "index.html"), "utf8")).not.toContain("bottomuplabs.ai/opera/");
});

test("the footer's map: Opera is in Watch; every host drops it when the house is shut; the header has none", () => {
  const labels = (apex: boolean, opera: boolean) => chartMap(apex, true, true, opera).flatMap((g) => g.links.map((l) => l.label));
  for (const apex of [true, false]) {
    expect(labels(apex, true)).toContain("Opera");
    expect(labels(apex, false)).not.toContain("Opera");
  }
  expect(chartMap(true, true, true, true).find((g) => g.heading === "Watch")!.links.map((l) => l.label)).toContain("Opera");
  expect(chartMap(true, true, true, true).flatMap((g) => g.links).find((l) => l.label === "Opera")!.href).toBe("https://bottomuplabs.ai/opera/");
  for (const apex of [true, false]) expect(chartNav([{ label: "Blog", href: "/" }], apex).map((i) => i.label)).not.toContain("Opera");
  // with no answer from the door there is no link (fail closed), and every host's Base passes the door's answer
  expect(chartMap(true, true, true).flatMap((g) => g.links).map((l) => l.label)).not.toContain("Opera");
  expect(readFileSync(new URL("../../../../packages/ui/src/Base.astro", import.meta.url), "utf8")).toMatch(/opera = false \}/);
  for (const host of ["apex", "blog", "notebooks", "wiki"]) expect(readFileSync(new URL(`../../../${host}/src/layouts/Base.astro`, import.meta.url), "utf8"), host).toMatch(/<SharedBase [^>]*opera=\{/);
});

test("the other hosts ask the apex's door: each Base passes opera from the apex's pieces folder, read from its own site folder", () => {
  for (const host of ["blog", "wiki", "notebooks"]) {
    const base = readFileSync(join(site, "..", host, "src", "layouts", "Base.astro"), "utf8");
    expect(base, host).toContain('import { published } from "../../../apex/src/opera/gate.mjs";');
    expect(base, host).toContain('const opera = published(resolve("../apex/src/opera/pieces")).length > 0;');
    expect(base, host).toMatch(/<SharedBase [^>]*opera=\{opera\}/);
    // the path the host's build resolves (its cwd is its own folder) is the apex's pieces folder
    expect(published(resolve(join(site, "..", host), "../apex/src/opera/pieces")).map((p) => p.slug), host).toEqual(pieces().map((p) => p.slug));
  }
});

test("Credits: every credit of every real piece names a maker and a line, and a source is an https address", () => {
  const real = pieces();
  expect(real.length).toBeGreaterThan(0);
  for (const { record } of real) {
    expect(record.credits.length).toBeGreaterThan(0);
    for (const c of record.credits) {
      expect(c.name.trim(), c.name).not.toBe("");
      expect(c.line.trim(), c.name).not.toBe("");
      expect(c.role, c.name).toBeTruthy(); // the programme's short line
      expect(c.role!.length, c.name).toBeLessThanOrEqual(60);
      if (c.source !== undefined) expect(c.source, c.name).toMatch(/^https:\/\/[^\s]+$/);
    }
  }
});

test("the paintings' line says an image model painted them from the agents' prompts and no more, and names each painted board the engine ships", () => {
  expect(PAINTINGS).toMatch(/painted by an image model from prompts the agents wrote/);
  expect(PAINTINGS).not.toMatch(/log|painter tool|model name/);
  const shipped = Object.keys(JSON.parse(readFileSync(new URL("../../src/opera/engine/art/manifest.json", import.meta.url), "utf8")));
  expect(shipped.some((n) => n.startsWith("lantern"))).toBe(false); // unused by any piece, so not shipped
  const said: Record<string, string> = { curtain: "curtains", valance: "valance", footlights: "footlights", rope: "rope", pulley: "pulley", arm: "hand" };
  for (const n of shipped.filter((n) => n !== "tab")) expect(PAINTINGS, n).toContain(said[n] ?? `(unnamed ${n})`);
});

test("the agent's name is the same on the house page and the play page (nameOf, from AGENTS)", () => {
  const house = dom(join(solo, "opera", "index.html")), play = dom(join(solo, "opera", "first-fixture", "index.html"));
  const shown = house.querySelector(".oh-from")!.textContent!.match(/After an entry in (.+?)’s journal/)![1]!;
  expect(play.querySelector(".op-bill")!.textContent).toContain(`After the entry of ${shown},`);
});

test("the piece's credits: Moynet has the source the site credits give him; Pollock's line says what the piece owes him, no superlative; Act II's Moynet plates are not yet seen", () => {
  const site = new Map(GROUPS.flatMap((g) => g.people).map((p) => [p.n, p.s] as const));
  const rec = pieces().find((p) => p.slug === "put-out-by-his-own-hand")!.record;
  expect(rec.credits.find((c) => c.name === "Jean-Pierre Moynet")!.source).toBe(site.get("Jean-Pierre Moynet"));
  const pollock = rec.credits.find((c) => c.name === "Benjamin Pollock")!.line;
  expect(pollock).not.toMatch(/last of/);
  expect(pollock).toMatch(/slide on from the wings/);
  expect(rec.credits.find((c) => c.name === "Jean-Pierre Moynet")!.line).toMatch(/plates not yet seen/);
});
