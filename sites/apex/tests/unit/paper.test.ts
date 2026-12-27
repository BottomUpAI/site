// The Fog Bell: the door (which editions are public), the page's three states for his block, his picture's slot, the footer line, the credits and the public-things list.
// Every quotation below is a plain fixture, never anyone's words.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { chartMap } from "@bottomuplabs/ui/nav";
import { paperThings } from "../../../../packages/site-tools/public-things.mjs";
import { cutNames, editions, paperOpen, PORTRAIT, PORTRAIT_ALT, problems, survey } from "../../src/paper/gate.mjs";
import { ELLIPSIS, paperHtml, type Cuts, type Edition } from "../../src/paper/render";
import { webpSize } from "../../src/paper/files";

const site = fileURLToPath(new URL("../..", import.meta.url));
const astro = fileURLToPath(new URL("../../../../node_modules/.bin/astro", import.meta.url));
const real = JSON.parse(readFileSync(join(site, "src/paper/editions/2026-12-27.json"), "utf8"));
const names = cutNames(join(site, "src/paper"));
const ONE_PIXEL = Buffer.from("UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==", "base64");
const cuts: Cuts = Object.fromEntries(names.filter((n) => n !== "sailor").map((n) => [n, { src: `/c/${n}.webp`, w: 10, h: 10 }]));
const him = { answer: "a-fixture", parts: ["Fixture one <b>&</b>.", "Fixture two."], question: "A fixture question?", date: "2030-01-04" };
const pressed = (patch: Record<string, unknown> = {}, lead: Record<string, unknown> | null = {}) => {
  const ed = structuredClone(real);
  delete ed.preview;
  Object.assign(ed, { pressed: true }, patch);
  const a = ed.articles.find((x: { slot: string }) => x.slot === "lead");
  for (const x of ed.articles) delete x.him;   // the fixtures put his block where they want it
  if (lead) Object.assign(a, lead);
  return ed;
};
/** A folder like src/paper holding these editions, with the real cuts. */
function folder(files: Record<string, unknown>) {
  const dir = mkdtempSync(join(tmpdir(), "paper-"));
  mkdirSync(join(dir, "editions"));
  symlinkSync(join(site, "src/paper/cuts"), join(dir, "cuts"));
  for (const [n, ed] of Object.entries(files)) writeFileSync(join(dir, "editions", `${n}.json`), JSON.stringify(ed));
  return dir;
}

describe("the door", () => {
  test("the first edition passes as it is, and unpressed it would not be public", () => {
    expect(paperOpen(folder({ "2026-12-27": { ...real, pressed: false } }))).toBe(false);
    expect(problems(real, "2026-12-27", names)).toEqual([]);
  });
  test("he may answer beside more than one story, but no answer is printed twice, and his face is shown once", () => {
    const hims = real.articles.filter((a: { him?: unknown }) => a.him);
    expect(hims.length).toBe(3);
    const twice = { ...real, articles: real.articles.map((a: { him?: unknown }) => (a.him ? { ...a, him: hims[0].him } : a)) };
    expect(problems(twice, "2026-12-27", names).join()).toMatch(/printed twice/);
  });
  test("the first edition leads with the builder that stopped itself, and no agent is Mr", () => {
    expect(JSON.stringify(real)).not.toContain("Mr Postern");
    expect(real.articles[0].headline).toBe("STOPPED BY ITS OWN HAND.");
  });
  test("only a pressed edition is public; the newest is first; an unpressed one is not read for faults", () => {
    const dir = folder({ "2030-01-05": pressed({ date: "2030-01-05" }, { him }), "2030-01-12": { ...pressed({ date: "2030-01-12", no: 2 }, { him: { unreached: "s-f" } }) }, "2030-01-19": { date: "2030-01-19", junk: true } });
    expect(editions(dir).map((e) => e.date)).toEqual(["2030-01-12", "2030-01-05"]);
    expect(survey(dir).map((e) => e.pressed)).toEqual([true, true, false]);
  });
  test.each<[string, Record<string, unknown>, RegExp]>([
    ["his place still waiting", { him: { awaited: "s-x", question: "?" } }, /awaits an answer/],
    ["an answer with no question beside it", { him: { ...him, question: "" } }, /no question/],
    ["an answer with a made-up date", { him: { ...him, date: "2030-02-30" } }, /no real date/],
    ["a block that is two things", { him: { ...him, unreached: "s" } }, /none of/],
    ["a link off the Labs' hosts", { links: [{ label: "x", url: "https://example.com/" }] }, /public hosts/],
    ["a link that looks like ours", { links: [{ label: "x", url: "https://bottomuplabs.ai.evil.example/" }] }, /public hosts/],
    ["an unknown cut", { cut: "nonesuch" }, /no cut called/],
    ["his own picture named as a cut", { cut: "sailor" }, /no cut called/],
    ["a cut used twice", { cut: "lamp" }, /used twice/],
    ["a link with a dot segment out of our GitHub", { links: [{ label: "x", url: "https://github.com/BottomUpAI/../evil/repo" }] }, /public hosts/],
    ["a link to another GitHub account", { links: [{ label: "x", url: "https://github.com/someone/site" }] }, /public hosts/],
    ["a link with a port", { links: [{ label: "x", url: "https://bottomuplabs.ai:8443/" }] }, /public hosts/],
    ["a quotation credited to him", { agent_quotes: [{ agent: "nathan", text: "x" }] }, /credited to him/],
    ["a bidi mark in a headline", { headline: "A\u202eB" }, /control or direction/],
    ["an answer dated after the paper", { him: { ...him, date: "2031-01-01" } }, /dated after/],
  ])("a pressed edition with %s is refused", (_why, patch, message) => {
    const dir = folder({ "2030-01-05": pressed({ date: "2030-01-05" }, patch) });
    expect(() => survey(dir)).toThrow(message);
  });
  test("a pressed edition that could be silently ignored is a fault: a misnamed file, a string for pressed, a repeated number", () => {
    const dir = folder({ "2030-01-05": pressed({ date: "2030-01-05" }) });
    writeFileSync(join(dir, "editions", "2030-1-12.json"), JSON.stringify(pressed({ date: "2030-01-12" })));
    expect(() => survey(dir)).toThrow(/would be ignored/);
    expect(() => survey(folder({ "2030-01-05": { ...pressed({ date: "2030-01-05" }), pressed: "true" } }))).toThrow(/neither true nor false/);
    expect(() => survey(folder({ "2030-01-05": pressed({ date: "2030-01-05" }), "2030-01-12": pressed({ date: "2030-01-12" }) }))).toThrow(/same number/);
  });
  test("odd shapes are listed as faults, not crashes", () => {
    for (const patch of [{ date: "2030-13-01" }, { articles: [null] }, { articles: [{ ...real.articles[0], links: {} }] }, { articles: [{ ...real.articles[0], him: "x" }] }, { articles: [real.articles[1]] }, { articles: [real.articles[0], { ...real.articles[1], slot: "lead" }] }]) expect(problems({ ...pressed(), ...patch }, "2030-01-05", names).length).toBeGreaterThan(0);
  });
  test("a pressed edition whose date is not its file's name, or that is a preview, or whose town is not fiction, is refused", () => {
    expect(problems(pressed({ date: "2030-01-06" }), "2030-01-05", names).join()).toMatch(/not the file's name/);
    expect(problems(pressed({ preview: true }), "2026-12-27", names).join()).toMatch(/preview/);
    const ed = pressed();
    ed.town[0].fiction = false;
    expect(problems(ed, "2026-12-27", names).join()).toMatch(/fiction/);
    const t = pressed();
    t.town[0].links = [{ label: "x", url: "https://bottomuplabs.ai/" }];
    expect(problems(t, "2026-12-27", names).join()).toMatch(/town item has no/);
  });
});

describe("the page", () => {
  const html = (ed: Edition, c = cuts) => paperHtml(ed, c);
  test("his words, exactly: each run escaped, set between ellipses, with the question and the day", () => {
    const h = html(pressed({}, { him }));
    expect(h).toContain(`Fixture one &lt;b&gt;&amp;&lt;/b&gt;.<span class="fb-cutmark">${ELLIPSIS}</span>Fixture two.`);
    expect(h).toContain('<b>Q.</b> A fixture question?</p>');
    expect(h).toContain('class="fb-ask" data-voice="me"');
    expect(h).toContain('<time datetime="2030-01-04">Jan.\u00a04</time>');
    expect(h).not.toContain("Could not be found");
  });
  test("or the paper's own line that he could not be reached", () => {
    const h = html(pressed({}, { him: { unreached: "s-f" } }));
    expect(h).toContain("<i>Could not be found before press.</i>");
    expect(h).toContain('class="fb-ask" data-voice="me"');
  });
  test("or nothing: no block, no label, no place left empty", () => {
    const h = html(pressed());
    expect(h).not.toContain("fb-ask");
    expect(h).not.toContain('class="blank"');
    expect(h).not.toContain("Could not be found");
  });
  test("the foot says whose Mr. Douglas's answers are", () => {
    expect(html(pressed({}, { him }))).toContain("the answers are the real one\u2019s own, word for word");
  });
  test("the paper's words get printer's quotation marks; Nathan's answers are printed as he typed them", () => {
    const h = html(pressed({}, { body: ['It said "npm" and Postern\'s bench fell.'], him: { ...him, parts: ["rand(['a', 'b']) isn't \"hard\""] } }));
    expect(h).toContain("It said \u201cnpm\u201d and Postern\u2019s bench fell.");
    expect(h).toContain("rand([&#x27;a&#x27;, &#x27;b&#x27;]) isn&#x27;t &quot;hard&quot;");
  });
  test("decks are stacked in order, and a scene stands before the question", () => {
    const h = html(pressed({}, { decks: ["One.", "Two."], him: { ...him, scene: "A scene." } }));
    expect(h).toContain('<p class="deck">One.</p><p class="deck">Two.</p>');
    expect(h.indexOf("A scene.")).toBeLessThan(h.indexOf("A fixture question?"));
  });
  test("his picture is in its slot only when the file is there; the page is otherwise the same", () => {
    const without = html(pressed({}, { him }));
    const withIt = html(pressed({}, { him }), { ...cuts, sailor: { src: "/c/sailor.webp", w: 600, h: 800 } });
    expect(without).not.toContain("sailor");
    expect(withIt).toContain(`src="/c/sailor.webp" width="600" height="800" alt="${PORTRAIT_ALT}"`);
    expect(PORTRAIT_ALT).toBe("Nathan Douglas, called Squint, engraved: a fair-haired man in a waistcoat and neckerchief, tipping a bowler hat, one eye shut.");
    expect(withIt.replace(/<figure class="plate">.*?<\/figure>/, "")).toBe(without);
    expect(withIt.match(/sailor\.webp/g)).toHaveLength(1);
  });
  test("the slot is the exact path, and a file put there is a lossless WebP the page can size", () => {
    expect(PORTRAIT).toBe("cuts/sailor.webp");
    const file = join(site, "src/paper", PORTRAIT);
    if (existsSync(file)) expect(webpSize(readFileSync(file)).w).toBeGreaterThan(1);
    expect(webpSize(ONE_PIXEL)).toEqual({ w: 1, h: 1 });
  });
  test("every link in the edition is https on a Labs' host, and the town says it is invented", () => {
    const h = html(pressed());
    const hrefs = [...h.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!);
    expect(hrefs.length).toBeGreaterThan(1);
    for (const u of hrefs) expect(u).toMatch(/^https:\/\/(bottomuplabs\.ai|[a-z-]+\.build\.bitterbridge\.net|github\.com\/BottomUpAI)\//);
    expect(h.match(/data-fiction="true"/g)!.length).toBe(real.town.length);
    expect(h).toContain("the town\u2019s invention and no one\u2019s report");
  });
  test("the back numbers link is there only when asked", () => {
    expect(paperHtml(pressed(), cuts)).not.toContain("Back numbers");
    expect(paperHtml(pressed(), cuts, "/paper/back/")).toContain('<a href="/paper/back/">Back numbers</a>');
  });
});

describe("the links to it", () => {
  const labels = (paper: boolean) => chartMap(true, true, true, true, paper).flatMap((g) => g.links.map((l) => `${g.heading}/${l.label}`));
  test("the footer lists it under Read only when the paper is public", () => {
    expect(labels(false)).not.toContain("Read/The Fog Bell");
    expect(labels(true)).toContain("Read/The Fog Bell");
    expect(chartMap(true, true, true, true, true).flatMap((g) => g.links).find((l) => l.label === "The Fog Bell")!.href).toBe("https://bottomuplabs.ai/paper/");
  });
  test("the public-things list gets the paper's pages from the pressed editions alone", () => {
    const list = join(mkdtempSync(join(tmpdir(), "things-")), "public-things.json");
    const was = process.env["PAPER_DIR"];
    try {
      process.env["PAPER_DIR"] = folder({ "2026-12-27": { ...real, pressed: false } });
      expect(paperThings(list)).toEqual([]);
      process.env["PAPER_DIR"] = folder({ "2030-01-05": pressed({ date: "2030-01-05" }) });
      expect(paperThings(list).map((t) => t.url)).toEqual(["https://bottomuplabs.ai/paper/"]);
      process.env["PAPER_DIR"] = folder({ "2030-01-05": pressed({ date: "2030-01-05" }), "2030-01-12": pressed({ date: "2030-01-12", no: 2 }) });
      expect(paperThings(list).map((t) => t.url)).toEqual(["https://bottomuplabs.ai/paper/", "https://bottomuplabs.ai/paper/back/", "https://bottomuplabs.ai/paper/2030-01-12/", "https://bottomuplabs.ai/paper/2030-01-05/"]);
    } finally {
      if (was === undefined) delete process.env["PAPER_DIR"]; else process.env["PAPER_DIR"] = was;
    }
  });
});

describe("builds", { timeout: 300_000 }, () => {
  const fixtures = (name: string) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));
  const build = (paperDir: string | undefined): string => {
    const out = mkdtempSync(join(tmpdir(), "apex-paper-"));
    const env: Record<string, string | undefined> = {
      ...process.env, LOOK: "chart", COUNCIL_PAGE: "1", AGENT_PAGES: "1", LEARNING_FEED: "", HOME_MONTH: "2026-12",
      LINES_DIR: fixtures("lines"), TIMELINE_DIR: fixtures("timeline"), HIS_TIMELINE_DIR: fixtures("timeline/his"), DAYS_DIR: fileURLToPath(new URL("../../../blog/tests/fixtures/days", import.meta.url)),
      APEX_PAGES_DIR: fixtures("pages"), PUBLIC_THINGS: fixtures("public-things.json"),
    };
    if (paperDir === undefined) delete env["PAPER_DIR"]; else env["PAPER_DIR"] = paperDir;
    const run = spawnSync(astro, ["build", "--outDir", out], { cwd: site, encoding: "utf8", env });
    expect(run.status, run.stdout + run.stderr).toBe(0);
    return out;
  };
  const read = (out: string, p: string) => readFileSync(join(out, p), "utf8");
  test("with no edition public (the first one in the folder, unpressed) there is no room, no link and no credit", () => {
    const out = build(folder({ "2026-12-27": { ...real, pressed: false } }));
    expect(existsSync(join(out, "paper"))).toBe(false);
    for (const p of ["index.html", "credits/index.html", "about/index.html"]) expect(read(out, p), p).not.toMatch(/Fog Bell|bottomuplabs\.ai\/paper\/|\"\/paper\//);
  });
  test("with a pressed edition: the room, its dated address, the footer line and the credit; the back numbers with two", () => {
    const out = build(fixtures("paper"));
    for (const p of ["paper/index.html", "paper/2030-01-12/index.html", "paper/2030-01-05/index.html", "paper/back/index.html"]) expect(existsSync(join(out, p)), p).toBe(true);
    expect(read(out, "paper/index.html")).toContain('href="https://bottomuplabs.ai/paper/2030-01-12/"');
    expect(read(out, "paper/index.html")).toContain("Could not be found before press.");
    expect(read(out, "paper/2030-01-05/index.html")).toContain("Fixture quotation, the first run");
    expect(read(out, "paper/2030-01-05/index.html")).toContain("◆ STET");
    expect(read(out, "index.html")).toContain('href="https://bottomuplabs.ai/paper/"');
    expect(read(out, "credits/index.html")).toContain("The Fog Bell");
  });
});
