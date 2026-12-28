import { expect, test } from "vitest";
import { DAYS_HOME, dayForwardedTo } from "../../src/lib/forward.ts";

test("a day goes to its page on darkdell.net, the form its own pages have", () => {
  expect(DAYS_HOME).toBe("https://darkdell.net/days/");
  expect(dayForwardedTo("2025-08-14")).toBe("https://darkdell.net/days/2025/08/14/");
  expect(dayForwardedTo("2026-12-25")).toBe("https://darkdell.net/days/2026/12/25/");
});

test("a day Darkdell has no page for goes to its days page", () => {
  for (const date of ["2026-10-29", "2026-11-01"]) expect(dayForwardedTo(date)).toBe("https://darkdell.net/days/");
});

test("a day newer than the move goes to the days page, never to a page Darkdell may not have built yet", () => {
  for (const date of ["2026-12-26", "2027-03-01"]) expect(dayForwardedTo(date)).toBe(DAYS_HOME);
});
