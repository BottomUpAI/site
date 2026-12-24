// What the council page shows of a turn's time (rulings R-10, review items 3
// and 6): every time drawn in the lanes and the list ends in a minute divisible
// by five, no second reaches the page (not even in a `datetime` attribute), and
// the page says its times are New York's.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { Window } from "happy-dom";
import { expect, test } from "vitest";
import CouncilSlots from "../../src/components/CouncilSlots.astro";
import { dayFraction, drawCouncilPage, fiveMinutes, todaysTurns } from "../../src/scripts/council-render";

const ROOT = fileURLToPath(new URL("../fixtures/live-council/", import.meta.url));
type Json = Record<string, any>;
const fx = (feed: string): Json => JSON.parse(readFileSync(`${ROOT}full/${feed}.json`, "utf8"));
/** 09:10 in New York on Dec 21. */
const NOW = new Date("2026-12-21T14:10:00Z");

/** The full fixture's council turns, with seconds on every time as the real feed has them. */
function snaps(): Record<string, Json> {
  const council = fx("council");
  const seconds = [58, 3, 41, 59, 0, 17, 30, 12, 7, 44, 29, 51, 1];
  council.today = council.today.map((t: Json, i: number) => ({ ...t, at: t.at.replace(":00Z", `:${String(seconds[i % seconds.length]).padStart(2, "0")}Z`) }));
  return { council, activity: fx("activity"), incidents: fx("incidents") };
}

async function draw(): Promise<Document> {
  const html = await (await AstroContainer.create()).renderToString(CouncilSlots, {});
  const window = new Window();
  window.document.body.innerHTML = `<main><div class="council"><div class="turn"><div class="said">${html}</div></div></div></main>`;
  const doc = window.document as unknown as Document;
  drawCouncilPage(doc, snaps(), NOW);
  return doc;
}

test("the fixture really has turns whose times are not on a five-minute mark", () => {
  const raw: string[] = snaps()["council"]!.today.map((t: Json) => t.at as string);
  expect(raw.length).toBeGreaterThan(8);
  expect(raw.filter((t) => !t.endsWith(":00Z")).length).toBeGreaterThan(5);
  expect(raw.filter((t) => Number(t.slice(14, 16)) % 5 !== 0).length).toBeGreaterThan(3);
});

test("a time is floored to five minutes: never later, never over midnight", () => {
  const f = (iso: string) => fiveMinutes(new Date(iso)).toISOString();
  expect(f("2026-12-21T15:00:58Z")).toBe("2026-12-21T15:00:00.000Z");
  expect(f("2026-12-21T15:04:59Z")).toBe("2026-12-21T15:00:00.000Z");
  expect(f("2026-12-21T15:05:00Z")).toBe("2026-12-21T15:05:00.000Z");
  // 23:58 in New York stays on its own day.
  expect(f("2026-12-22T04:58:30Z")).toBe("2026-12-22T04:55:00.000Z");
  // A half-hour zone would still be right (the arithmetic is on the instant), and New York's changes are whole hours.
  expect(f("2026-03-08T06:59:59Z")).toBe("2026-03-08T06:55:00.000Z");
});

test("every time in the lanes' cards, the lanes' names and the list ends in a minute divisible by five", async () => {
  const doc = await draw();
  const marks = [...doc.querySelectorAll<HTMLElement>("#c-lanes .tm")];
  const items = [...doc.querySelectorAll<HTMLElement>("#c-list .tl-wide li")];
  expect(marks.length).toBeGreaterThan(8);
  expect(items.length).toBe(marks.length);
  const at = (text: string) => /\b(\d\d):(\d\d)\b/.exec(text);
  for (const m of marks) {
    for (const text of [doc.getElementById(m.getAttribute("aria-describedby")!)!.textContent!, m.getAttribute("aria-label")!]) {
      const t = at(text)!;
      expect(t, text).not.toBeNull();
      expect(Number(t[2]) % 5, text).toBe(0);
    }
  }
  for (const li of items) {
    const time = li.querySelector("time")!;
    const t = at(time.textContent!)!;
    expect(Number(t[2]) % 5, time.textContent!).toBe(0);
    // The machine-readable time carries no seconds either.
    expect(time.getAttribute("datetime")).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d[05]:00Z$/);
  }
  // Nothing on the page, in any attribute or text, still holds a turn's seconds.
  const html = doc.body.innerHTML;
  for (const t of snaps()["council"]!.today as Json[]) if (!t.at.endsWith(":00Z")) expect(html, t.at).not.toContain(t.at);
});

test("a mark's place is that of its rounded time", async () => {
  const doc = await draw();
  const council = snaps()["council"]!;
  for (const t of todaysTurns(council, NOW)) expect(t.x).toBeCloseTo(dayFraction(fiveMinutes(new Date(t.at))), 10);
  const xs = [...doc.querySelectorAll<HTMLElement>("#c-lanes .tm")].map((m) => Number(m.getAttribute("data-x")));
  expect(xs.length).toBeGreaterThan(8);
  // data-x is written to four places: within a fifth of a minute of a five-minute mark.
  for (const x of xs) {
    const minutes = x * 1440;
    expect(Math.abs(minutes - Math.round(minutes / 5) * 5), String(x)).toBeLessThan(0.2);
  }
});

test("the today panel says its times are New York's: ET after the word, and in its name", async () => {
  const doc = await draw();
  const head = doc.querySelector("#c-today-h")!;
  expect(head.querySelector("[aria-hidden]")!.textContent!.replace(/\s+/g, " ").trim()).toBe("today ET");
  expect(head.querySelector(".vh")!.textContent).toContain("New York time");
  // Only the one panel that draws clock times carries it.
  expect([...doc.querySelectorAll(".panel .word > [aria-hidden]")].filter((w) => /\bET\b/.test(w.textContent!)).map((w) => w.parentElement!.id)).toEqual(["c-today-h"]);
});
