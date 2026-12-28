// What was added to and taken from the front page: the minute rule, the correction line, the passing ship, the unknown flag.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Window } from "happy-dom";
import { afterAll, describe, expect, test } from "vitest";
import { showsOn } from "../../src/lib/correction-age.ts";
import { latestCorrection } from "../../src/lib/latest-correction.ts";
import { courseOf, newYorkClock, passAt } from "../../src/lib/stage.ts";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import Latest from "../../src/components/Latest.astro";
import { paintTicks } from "../../src/scripts/scene.ts";

const site = fileURLToPath(new URL("../..", import.meta.url));
const NOON = new Date("2026-12-21T17:00:00Z");

describe("the correction line", () => {
  const made: string[] = [];
  afterAll(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));
  /** The fixture paper with its editions replaced: [date, has a correction]. */
  const paper = (...eds: [string, boolean][]) => {
    const dir = mkdtempSync(join(tmpdir(), "paper-"));
    made.push(dir);
    cpSync(join(site, "tests/fixtures/paper/cuts"), join(dir, "cuts"), { recursive: true });
    cpSync(join(site, "tests/fixtures/paper/editions"), join(dir, "editions"), { recursive: true });
    for (const f of ["2030-01-05", "2030-01-12"]) rmSync(join(dir, "editions", `${f}.json`));
    eds.forEach(([date, corrects], i) => {
      const ed = JSON.parse(readFileSync(join(site, "tests/fixtures/paper/editions/2030-01-12.json"), "utf8"));
      ed.date = date;
      ed.no = i + 1;
      ed.pressed = true;
      ed.articles = ed.articles.filter((a: { slot?: string }) => corrects || a.slot !== "correction");
      ed.order = ed.order.filter((id: string) => ed.articles.some((a: { id: string }) => a.id === id) || ed.town?.some((t: { id: string }) => t.id === id));
      writeFileSync(join(dir, "editions", `${date}.json`), JSON.stringify(ed));
    });
    return dir;
  };

  test("the newest printed correction, from the edition's own data, linked to its article", () => {
    const c = latestCorrection(NOON, paper(["2026-12-20", true]))!;
    expect(c.date).toBe("2026-12-20");
    expect(c.href).toMatch(/^\/paper\/2026-12-20\/#[\w-]+$/);
    expect(c.head.length).toBeGreaterThan(5);
  });
  test("an edition with no correction gives nothing at all", () => {
    expect(latestCorrection(NOON, paper(["2026-12-20", false]))).toBeUndefined();
  });
  test("the newest correction is the one printed, and a week old is too old", () => {
    const dir = paper(["2026-12-10", true], ["2026-12-20", true]);
    expect(latestCorrection(NOON, dir)!.date).toBe("2026-12-20");
    expect(latestCorrection(new Date("2026-12-26T17:00:00Z"), dir)!.date).toBe("2026-12-20");
    expect(latestCorrection(new Date("2026-12-27T17:00:00Z"), dir)).toBeUndefined();
  });
  test("an edition dated ahead is skipped, and the one before it still shows", () => {
    expect(latestCorrection(NOON, paper(["2026-12-20", true], ["2026-12-30", true]))!.date).toBe("2026-12-20");
  });
  test("the age is judged by New York's day", () => {
    expect(showsOn("2026-12-20", "2026-12-26")).toBe(true);
    expect(showsOn("2026-12-20", "2026-12-27")).toBe(false);
    expect(showsOn("2026-12-22", "2026-12-21")).toBe(false); // not yet printed
    expect(latestCorrection(new Date("2026-12-27T04:30:00Z"), paper(["2026-12-20", true]))).toBeDefined(); // 23:30 on the 26th there
  });
});

describe("the line under the journal entry", () => {
  const entry = { by: "Fixture", title: "A fixture", text: "One paragraph.", href: "/x/", day: "2026-12-26" };
  const html = async (correction?: { date: string; head: string; href: string }) => (await AstroContainer.create()).renderToString(Latest, { props: { latest: entry, correction } });
  test("one line, a link to the edition, and nothing at all without a correction", async () => {
    const withIt = await html({ date: "2026-12-26", head: "A FIXTURE CORRECTS ITSELF.", href: "/paper/2026-12-26/#a-n-correction" });
    expect(withIt).toMatch(/<p class="corrected" data-date="2026-12-26"[^>]*>\s*<a href="\/paper\/2026-12-26\/#a-n-correction"[^>]*>Corrected, Dec 26: A FIXTURE CORRECTS ITSELF\.<\/a>/);
    expect(await html()).not.toMatch(/corrected/);
  });
});

describe("the minute rule", () => {
  const rule = () => {
    const doc = new Window().document as unknown as Document;
    doc.body.innerHTML = `<div id="ticks">${Array.from({ length: 60 }, () => "<i></i>").join("")}</div>`;
    return doc;
  };
  test("the reader's own minute is the one lit tick, and it moves", () => {
    const doc = rule();
    paintTicks(doc, new Date(2026, 11, 21, 9, 7, 30));
    expect([...doc.querySelectorAll(".now")].map((i) => [...i.parentElement!.children].indexOf(i))).toEqual([7]);
    paintTicks(doc, new Date(2026, 11, 21, 9, 8, 0));
    expect([...doc.querySelectorAll(".now")].map((i) => [...i.parentElement!.children].indexOf(i))).toEqual([8]);
  });
});

describe("the passing ship", () => {
  const days = Array.from({ length: 120 }, (_, i) => new Date(Date.UTC(2026, 11, 1) + i * 86_400_000).toISOString().slice(0, 10));
  test("the night's course is the date's, the same every time, and nights differ", () => {
    expect(courseOf("2026-12-27")).toEqual(courseOf("2026-12-27"));
    expect(new Set(days.map((d) => JSON.stringify(courseOf(d)))).size).toBe(days.length);
    expect(new Set(days.map((d) => courseOf(d).dir))).toEqual(new Set([1, -1]));
    expect(new Set(days.map((d) => courseOf(d).y)).size).toBe(3);
  });
  test("she is never on stage at midnight, and every crossing ends before it", () => {
    for (const d of days) {
      const c = courseOf(d);
      expect(passAt(c, 0), d).toBeUndefined();
      expect(passAt(c, 86399), d).toBeUndefined();
      for (let t = 0; t < 86400; t += 15) {
        const p = passAt(c, t);
        if (p !== undefined) expect(p >= 0 && p < 1).toBe(true);
      }
    }
  });
  test("a crossing is slow: minutes, edge to edge, in one direction", () => {
    const c = courseOf("2026-12-27");
    expect(c.cross).toBeGreaterThanOrEqual(240);
    const at = (s: number) => passAt(c, c.first + s)!;
    expect(at(0)).toBe(0);
    expect(at(c.cross / 2)).toBeCloseTo(0.5);
    expect(passAt(c, c.first + c.cross + 1)).toBeUndefined();
  });
  test("New York's clock: the day and the seconds", () => {
    expect(newYorkClock(Date.parse("2026-12-27T04:30:15Z"))).toEqual({ day: "2026-12-26", sod: 23 * 3600 + 30 * 60 + 15 });
    expect(newYorkClock(Date.parse("2026-07-01T04:00:00Z"))).toEqual({ day: "2026-07-01", sod: 0 });
  });
});
