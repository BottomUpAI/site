// The research room's numbers. Every number in a study's prose must sit inside one of the study's `facts`, and every fact is a
// snippet copied word for word from the write-up. The write-ups are private, so that last step runs when RESEARCH_SOURCES names
// the folder that holds them (its `*-question` subfolders, in order, are studies 1, 2, 3...); CI without them skips it.
// Studies 4 and later are held to their write-ups when the page is made (research/site/render.py in the council repo), not here.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import { parse } from "yaml";
import { chartSummary, stripMarks, studySchema, studySlug, type Study } from "../../src/lib/research";

// RESEARCH_DIR points the tests at another folder of study files (a draft being written); the default is the site's own.
const dir = pathToFileURL(`${process.env["RESEARCH_DIR"] ?? new URL("../../src/content/research", import.meta.url).pathname}/`);
const files = readdirSync(dir).filter((f) => f.endsWith(".yaml")).sort();
const studies = files.map((f) => ({ f, s: studySchema.parse(parse(readFileSync(new URL(f, dir), "utf8"))) as Study }));

const NUM = /\d[\d,]*(?:\.\d+)?/g;
// Model names carry a version (Sonnet 5.5): that is a name, not a figure.
const nums = (t: string) => [...t.replace(/\b(Fable|Opus|Sonnet|Haiku) \d(\.\d)?/g, "$1").matchAll(NUM)].map((m) => m[0].replace(/,+$/, ""));
const norm = (t: string) => t.replace(/\s+/g, " ");
const prose = (s: Study) => [
  s.title, s.answer, s.strength.word, s.strength.line, s.try?.note ?? "", s.try?.answer ?? "",
  ...(s.chart.kind === "strip" ? [s.chart.zone.label, s.chart.ref?.label ?? ""] : s.chart.kind === "estimates" ? [s.chart.ref?.label ?? "", ...s.chart.rows.flatMap((r) => [r.show, r.range])] : [s.chart.band_label ?? ""]), ...s.verdict, ...s.asked, ...s.did, ...s.not_shown, ...(s.would_change ?? []), ...s.breaker,
  ...s.models.flatMap((m) => [m.job, m.who]), s.chart.read, s.chart.title, s.chart.axis, ...(s.try?.steps ?? []), s.try?.intro ?? "",
];
const wilson = (k: number, n: number): [number, number] => {
  const z = 1.96, p = k / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n), w = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, (c - w) / d), Math.min(1, (c + w) / d)];
};

describe("the studies' files", () => {
  test("there are studies, numbered once each, with distinct addresses", () => {
    expect(studies.length).toBeGreaterThan(0);
    expect(new Set(studies.map((x) => x.s.n)).size).toBe(studies.length);
    expect(new Set(files.map(studySlug)).size).toBe(files.length);
  });

  describe.each(studies)("$f", ({ s }) => {
    test("every number, and every \"X of Y\", in the prose is inside a fact or declared as derived", () => {
      const facts = s.facts.join(" | ");
      const known = new Set([...nums(facts), ...nums((s.derived ?? []).join(" | "))]);
      expect([...new Set(prose(s).flatMap(nums))].filter((n) => !known.has(n))).toEqual([]);
      const allowed = norm(`${facts} | ${(s.derived ?? []).join(" | ")}`);
      const ratios = prose(s).flatMap((t) => t.match(/\d[\d,]* (?:of|in) \d[\d,]*|\d+\/\d+/g) ?? []);
      expect(ratios.filter((r) => !allowed.includes(r))).toEqual([]);
    });

    test("the chart's figures agree with the facts and with themselves", () => {
      const facts = norm(s.facts.join(" | "));
      const c = s.chart;
      if (c.kind === "intervals") {
        for (const r of c.rows) {
          expect(facts.includes(`${r.k}/${r.n}`) || facts.includes(`[ ${r.k}, ${r.n},`), `${r.label}: ${r.k}/${r.n}`).toBe(true);
          if (c.interval === "stated") continue;
          const [lo, hi] = wilson(r.k, r.n);
          expect(Math.abs(lo - r.lo), `${r.label} low`).toBeLessThan(0.0015);
          expect(Math.abs(hi - r.hi), `${r.label} high`).toBeLessThan(0.0015);
        }
      } else if (c.kind === "estimates") {
        for (const r of c.rows) {
          expect(facts.includes(norm(r.show)), `${r.label}: ${r.show}`).toBe(true);
          expect(facts.includes(norm(r.range)), `${r.label}: ${r.range}`).toBe(true);
          expect(r.lo <= r.v && r.v <= r.hi && r.lo >= c.min && r.hi <= c.max, `${r.label} sits inside its range and the axis`).toBe(true);
        }
      } else {
        // Each arm's runs must add up to the write-up's totals ("433/640") and its full checks to the write-up's counts ("26 of 80").
        for (const g of c.groups) {
          const right = g.runs.reduce((a, r) => a + r[0], 0), of = g.runs.reduce((a, r) => a + r[1], 0);
          expect(facts, `${g.label}: ${right}/${of}`).toContain(`${right}/${of}`);
          const full = `${stripMarks(g.runs, c.zone.from).full} of ${g.runs.length}`;
          expect(facts, `${g.label}: ${full}`).toContain(full);
        }
      }
    });

    test("the chart has a spoken name that carries its figures", () => {
      expect(chartSummary(s.chart).length).toBeGreaterThan(40);
    });

    test("nothing private: no paths, run ids, repo or host names, and nothing about Nathan", () => {
      const all = JSON.stringify(s);
      expect(all).not.toMatch(/\/home\/|\/tmp\/|\.jsonl|\.py\b|\.md\b|\.json\b|small-council|boot-?camp|github|lefford|goldentooth|\.local|\b[A-Z]\d{3}\b|\bi\d{2}\b|\b(?=[a-f0-9]*[a-f])(?=[a-f0-9]*\d)[a-f0-9]{7,40}\b/i);
      expect(all).not.toMatch(/\b(Nathan|Nate|he|his|him|the author|the owner)\b/i);
    });
  });
});

describe("worked examples", () => {
  test("study 1: Python rounds a half to even, so round(12.5) is 12 while the docstring says 13", () => {
    const roundHalfEven = (x: number) => { const f = Math.floor(x); const d = x - f; return d < 0.5 ? f : d > 0.5 ? f + 1 : f % 2 === 0 ? f : f + 1; };
    expect(100 * 1 / 8).toBe(12.5);
    expect(roundHalfEven(12.5)).toBe(12);
    expect(Math.floor((200 * 1 + 8) / (2 * 8))).toBe(13);
  });
  test("studies 1 and 2: the page's example says what the code does", () => {
    const [one, two] = [1, 2].map((n) => studies.find((x) => x.s.n === n)!.s) as [Study, Study];
    expect(one.try!.show).toContain("round(100 * part / whole)");
    expect(one.try!.steps.join(" ")).toContain("round(12.5) is 12");
    expect(two.try!.show).toContain("age > 18");
  });
  test("study 2: age 18 shows the change", () => {
    expect(18 > 18).toBe(false);
    expect(18 >= 18).toBe(true);
  });
  test("study 3: the claim is false, a remainder check shows it, and the page's arithmetic is right", () => {
    const s = studies.find((x) => x.s.try?.claim)!.s;
    const { a, b, c } = s.try!.claim!;
    const A = BigInt(a), B = BigInt(b), C = BigInt(c);
    expect(A * B).toBe(80779853376n);
    expect(C - A * B).toBe(99000n);
    const alt = (x: bigint) => { const g = x.toString().match(/\d{1,3}(?=(\d{3})*$)/g)!.map(Number); return g.reverse().reduce((t, v, i) => t + (i % 2 ? -v : v), 0); };
    expect([alt(A), alt(B), alt(A * B), alt(C)]).toEqual([333, -333, 222, 123]);
    expect(333 * -333).toBe(-110889);
    expect(alt(110889n)).toBe(779);
    expect(-779 + 1001).toBe(222);
    expect(Number((A * B) % 1001n)).toBe(222);
    expect(Number(C % 1001n)).toBe(123);
    const text = s.try!.steps.join(" ");
    for (const t of ["333", "-333", "110,889", "779", "222", "123", "99,000", "80,779,853,376"]) expect(text).toContain(t);
    expect(s.try!.show).toContain(`${a} x ${b} = ${c}`);
  });
});

const sources = process.env["RESEARCH_SOURCES"];
describe.skipIf(!sources)("against the write-ups (RESEARCH_SOURCES)", () => {
  const folders = sources ? readdirSync(sources).filter((d) => d.endsWith("-question")).sort() : [];
  const text = (folder: string) =>
    norm(["WRITEUP.md", "BREAKER.md", "results.md", "results.json", "LOG.md", "CHOICE.md", "PLAN.md"].map((f) => join(sources!, folder, f)).filter(existsSync).map((p) => readFileSync(p, "utf8")).join(" ")
      + (existsSync(join(sources!, "board/LEDGER.md")) ? readFileSync(join(sources!, "board/LEDGER.md"), "utf8") : ""));
  test.each(studies.filter((x) => x.s.n <= 3))("$f: every fact is in its write-up", ({ s }) => {
    // The study's own folder is the one that holds most of its facts, so a new study needs no mapping.
    const missing = folders.map((f) => s.facts.filter((fact) => !text(f).includes(norm(fact))));
    expect(missing.map((m) => m.length).sort((a, b) => a - b)[0] === 0 ? [] : missing.sort((a, b) => a.length - b.length)[0]).toEqual([]);
  });
});
