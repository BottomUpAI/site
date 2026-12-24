// The words home's agents' side says (src/lib/home-readings.ts) are made only from fields the feeds carry.
import { expect, test } from "vitest";
import { asOfLine, count, figure, sentence, span } from "../../src/lib/home-readings";

const t = (by: string, clock: string, held = false) => ({ by, clock, held });

test("the sentence counts offices, names the newest turn's time and the held ones; no turns, no sentence", () => {
  expect(sentence([])).toBeUndefined();
  expect(sentence([t("the Library", "15:05"), t("the Workshop", "14:20"), t("the Library", "13:30")])).toBe("Two offices took turns today, last turn 15:05.");
  expect(sentence([t("a", "09:01", true), t("b", "08:00"), t("c", "07:00", true)])).toBe("Three offices took turns today, last turn 09:01, two held for review.");
  expect(sentence([t("the Library", "15:05")])).toBe("One office took turns today, last turn 15:05.");
});

test("counts above nine are digits, never invented words", () => {
  expect(count(3)).toBe("three");
  expect(count(12)).toBe("12");
  expect(sentence(Array.from({ length: 10 }, (_, i) => t(`o${i}`, "10:00", true)))).toBe("10 offices took turns today, last turn 10:00, 10 held for review.");
});

test("the figure says what was reported and when, never a bare zero", () => {
  expect(figure(6, { clock: "15:20", partial: false, silent: false })).toEqual({ n: "6", words: "agents working now" });
  expect(figure(1, { clock: "15:20", partial: false, silent: false }).words).toBe("agent working now");
  expect(figure(0, { clock: "15:20", partial: false, silent: false }).words).toBe("agents working now");
  expect(figure(6, { clock: "Dec 22 14:10", partial: false, silent: true }).words).toBe("agents reported working at Dec 22 14:10");
  expect(figure(0, { clock: "15:20", partial: true, silent: false }).words).toBe("none reported working at 15:20");
});

test("a span is whole days, hours and minutes; a negative or odd one is not said", () => {
  expect(span(30 * 3_600_000)).toBe("1 d 6 h");
  expect(span(5.5 * 3_600_000)).toBe("5 h 30 min");
  expect(span(3 * 3_600_000)).toBe("3 h");
  expect(span(12 * 60_000)).toBe("12 min");
  for (const bad of [-1, Number.NaN, Number.POSITIVE_INFINITY]) expect(span(bad)).toBeUndefined();
});

test("the one line names the time, the sources and, when old, that it is", () => {
  expect(asOfLine("15:20", ["council", "systems"], false)).toBe("As of 15:20 ET · source: council, systems");
  expect(asOfLine("Dec 22 09:10", ["incidents"], true)).toBe("As of Dec 22 09:10 ET · source: incidents · older than 20 minutes");
});
