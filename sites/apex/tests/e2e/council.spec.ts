// The council page in a real browser, under the production CSP: the snapshots
// fill every panel, and each way the house can fail leaves the page quiet (no
// console error, no stray text). The reader is in Tokyo and the clock is
// fixed, so New York's day is the one that counts.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { councilSnapshots, FIXTURE_NOW, serveCouncil } from "./live-fixtures";

const NOW = FIXTURE_NOW;
const LATER = new Date("2026-12-21T16:35:00Z");
const PANELS = ["c-now", "c-today", "c-offices", "c-queue", "c-incidents"];

test.use({ timezoneId: "Asia/Tokyo" });

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (msg) => {
    const text = msg.text();
    if (text.startsWith("Failed to load resource") || text.startsWith("net::ERR_ABORTED")) return;
    if (text === "Error with Permissions-Policy header: Unrecognized feature: 'interest-cohort'.") return;
    errors.push(`console.${msg.type()}: ${text}`);
  });
  page.on("securitypolicyviolation" as never, () => undefined);
  return errors;
}

async function open(page: Page, snaps = councilSnapshots(NOW), now = NOW): Promise<void> {
  await page.clock.setFixedTime(now);
  await serveCouncil(page, now, snaps);
  await page.goto("/council/", { waitUntil: "networkidle" });
}

const visiblePanels = (page: Page) => page.locator("section.panel:visible").evaluateAll((els) => els.map((e) => e.id));

/** Visible text in <main> that is not a label, a number, a date, a card, or a
 *  turn's own words (the list's summaries). Any other sentence is stray. */
const strayText = (page: Page) =>
  page.evaluate(() => {
    const words = new Set([
      "Council", "now", "today", "ET", "offices", "queue", "incidents", "total", "open", "held", "finished", "filed", "closed", "agents", "agent",
      "passed", "sent back, then passed", "session", "building", "reading", "loop", "the on-call engineer",
      "the Small Council", "the Castellan", "the Workshop", "the Citadel", "the Goldentooth Works", "the Garden", "the Library", "the Treasury", "the Night's Watch",
      "◆ THE WORKSHOP",
    ]);
    const walker = document.createTreeWalker(document.querySelector("main")!, NodeFilter.SHOW_TEXT);
    const stray: string[] = [];
    for (let n = walker.nextNode(); n !== null; n = walker.nextNode()) {
      const t = n.textContent!.trim();
      const p = n.parentElement!;
      if (t === "" || p.closest(".card, .vh, template, .turns .s")) continue;
      if (getComputedStyle(p).display === "none" || p.closest("[hidden]")) continue;
      if (/^(\d+|\d\d:\d\d|[A-Z][a-z]{2} \d+|\d+h)$/.test(t) || words.has(t)) continue;
      stray.push(t);
    }
    return stray;
  });

test("fills every panel from the fixtures", async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  expect(await visiblePanels(page)).toEqual(PANELS);
  await expect(page.locator("#c-chips .chip")).toHaveCount(6);
  await expect(page.locator("#c-hours .cell")).toHaveCount(24);
  await expect(page.locator("#c-lanes .turn-mark")).toHaveCount(12);
  await expect(page.locator("#c-list li")).toHaveCount(12);
  await expect(page.locator("#c-checks")).toBeHidden();
  await expect(page.locator("#c-matrix .mrow")).toHaveCount(7);
  await expect(page.locator("#c-bars .qrow")).toHaveCount(9);
  await expect(page.locator("#c-flow .flow-day")).toHaveCount(31);
  await expect(page.locator("#c-strips .inc")).toHaveCount(4);
  await expect(page.locator("#c-fresh .cell")).toBeVisible();
  expect(await strayText(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test("the checks tally shows when a turn has a check, and not when none does", async ({ page }) => {
  await open(page, councilSnapshots(NOW, "checks"));
  await expect(page.locator("#c-checks .chip")).toHaveCount(3);
  await expect(page.locator("#c-lanes .turn-mark[data-check]")).not.toHaveCount(0);
  expect(await strayText(page)).toEqual([]);
});

test("a card shows on hover and on focus, with the turn's office, time and summary", async ({ page }) => {
  await open(page);
  const mark = page.locator("#c-lanes .turn-mark").first();
  const card = page.locator("#c-lanes .card").first();
  await expect(card).toBeHidden();
  await mark.hover();
  await expect(card).toBeVisible();
  await expect(card).toHaveText(/^the Castellan · 06:10 · /);
  await page.mouse.move(0, 0);
  await expect(card).toBeHidden();
  await mark.focus();
  await expect(card).toBeVisible();
  const box = await card.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test.describe("failures leave the page quiet", () => {
  test("(a) every feed 404: the page is its heading and nothing else", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, {});
    expect(await visiblePanels(page)).toEqual([]);
    await expect(page.locator(".council")).toBeHidden();
    expect((await page.locator("main").innerText()).trim()).toBe("Council");
    expect(await page.evaluate(() => [...document.querySelectorAll("main *")].filter((e) => e.getBoundingClientRect().height > 0 && !e.closest(".vh") && e.className !== "vh").map((e) => e.tagName))).toEqual([]);
    expect(await strayText(page)).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("(b) one feed missing: its panels hide, the rest stay", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, councilSnapshots(NOW, "full", ["council"]));
    expect(await visiblePanels(page)).toEqual(["c-now", "c-queue", "c-incidents"]);
    expect(await strayText(page)).toEqual([]);
    expect(errors).toEqual([]);
    await open(page, councilSnapshots(NOW, "full", ["incidents"]));
    expect(await visiblePanels(page)).toEqual(["c-now", "c-today", "c-offices", "c-queue"]);
  });

  test("(c) stale feeds: faded, still readable", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, councilSnapshots(NOW), LATER);
    expect(await visiblePanels(page)).toEqual(PANELS);
    await expect(page.locator("#c-fresh .cell[data-stale]")).toHaveCount(1);
    expect(await page.locator(".m[data-stale]:not(.chip)").count()).toBeGreaterThan(100);
    const [marked, faded] = await page.locator("#c-lanes .turn-mark").first().evaluate((el) => [el.hasAttribute("data-stale"), Number(getComputedStyle(el).opacity)]);
    expect(marked).toBe(true);
    expect(faded).toBeLessThan(1);
    // Text never fades.
    expect(await page.locator("#c-list li .s").first().evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    expect(await page.locator("#c-chips .chip").first().evaluate((el) => getComputedStyle(el).borderStyle)).toBe("dashed");
    await page.locator("#c-chips .chip").first().focus();
    await expect(page.locator("#c-chips .card").first()).toHaveText(/Dec 21 09:04$/);
    expect(await strayText(page)).toEqual([]);
    expect(errors).toEqual([]);
  });

  const BROKEN = {
    html: (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<!DOCTYPE html><html><body>Not found</body></html>" }),
    truncated: (route) => route.fulfill({ status: 200, contentType: "application/json", body: '{"version": 1, "feed": "council", "at": "2026-12-21T14:05' }),
    wrong: (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ version: 1, feed: "council", at: "2026-12-21T14:05:00Z", today: "x", days: { a: 1 } }) }),
    hung: () => undefined,
  } satisfies Record<string, Parameters<Page["route"]>[1]>;

  for (const [name, handler] of Object.entries(BROKEN)) {
    test(`(d) ${name} JSON in every feed: nothing drawn, no error`, async ({ page }) => {
      test.setTimeout(30_000);
      const errors = watchErrors(page);
      let asked = 0;
      await page.clock.setFixedTime(NOW);
      await page.route("**/live/v1/*.json", (route) => {
        asked++;
        return handler(route);
      });
      await page.goto("/council/");
      await expect.poll(() => asked).toBe(3);
      await page.waitForTimeout(name === "hung" ? 6_000 : 500);
      expect(await visiblePanels(page)).toEqual([]);
      await expect(page.locator(".council")).toBeHidden();
      expect(await strayText(page)).toEqual([]);
      expect(errors).toEqual([]);
    });
  }

  test("(d) one truncated feed: the others still draw", async ({ page }) => {
    const errors = watchErrors(page);
    const snaps = councilSnapshots(NOW);
    await page.clock.setFixedTime(NOW);
    await page.route("**/live/v1/*.json", (route) => {
      const feed = /([a-z]+)\.json$/.exec(route.request().url())![1]!;
      return feed === "activity"
        ? route.fulfill({ status: 200, contentType: "application/json", body: '{"version": 1, "feed": "activity", "at": "2026-12-2' })
        : route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(snaps[feed]) });
    });
    await page.goto("/council/", { waitUntil: "networkidle" });
    expect(await visiblePanels(page)).toEqual(["c-today", "c-offices", "c-incidents"]);
    expect(errors).toEqual([]);
  });

  test("(e) an activity feed from before queue.days: the flow hides, the bars stay", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, councilSnapshots(NOW, "old-activity"));
    expect(await visiblePanels(page)).toEqual(PANELS);
    await expect(page.locator("#c-flow")).toBeHidden();
    await expect(page.locator("#c-bars .qrow")).toHaveCount(9);
    expect(await strayText(page)).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("(f) partial days and the Mac asleep: now is stale, its hours stop, the rest is fresh", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, councilSnapshots(NOW, "partial"));
    expect(await visiblePanels(page)).toEqual(PANELS);
    await expect(page.locator("#c-chips .chip[data-stale]")).toHaveCount(6);
    await expect(page.locator("#c-hours .cell")).toHaveCount(19);
    await expect(page.locator("#c-hours .cell[data-stale]")).toHaveCount(19);
    await expect(page.locator("#c-bars .bar[data-stale]")).toHaveCount(0);
    await expect(page.locator("#c-flow .flow-day")).toHaveCount(31);
    expect(await strayText(page)).toEqual([]);
    expect(errors).toEqual([]);
  });
});

test.describe("keyboard", () => {
  test("a modest number of tab stops, and arrows inside each row", async ({ page }) => {
    await open(page);
    const stops = await page.evaluate(() => {
      const focusable = [...document.querySelectorAll<HTMLElement>("main [tabindex], main a[href]")].filter((e) => e.tabIndex >= 0 && e.getBoundingClientRect().width > 0);
      return focusable.length;
    });
    expect(stops).toBeLessThanOrEqual(40);
    // Tab through to the first lane, then walk it with the arrows.
    const lane = page.locator("#c-lanes .lane").first().locator(".turn-mark");
    await lane.first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(lane.nth(1)).toBeFocused();
    await expect(page.locator("#c-lanes .card").nth(1)).toBeVisible();
    await page.keyboard.press("End");
    await expect(lane.last()).toBeFocused();
    await page.keyboard.press("Home");
    await expect(lane.first()).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(page.locator("#c-lanes .lane").nth(1).locator(".turn-mark:focus")).toHaveCount(1);
    // Tab leaves the row (one stop per row), landing on the next row's stop.
    await page.keyboard.press("Tab");
    await expect(page.locator("#c-lanes .lane").nth(2).locator(".turn-mark").first()).toBeFocused();
    // And comes back to where it was.
    await page.keyboard.press("Shift+Tab");
    await expect(page.locator("#c-lanes .lane").nth(1).locator(".turn-mark:focus")).toHaveCount(1);
  });

  test("the incidents are one stop: arrows step through them", async ({ page }) => {
    await open(page);
    const incs = page.locator("#c-strips .inc");
    await incs.first().focus();
    await page.keyboard.press("ArrowDown");
    await expect(incs.nth(1)).toBeFocused();
    await expect(incs.nth(1)).toHaveAttribute("tabindex", "0");
    await expect(incs.first()).toHaveAttribute("tabindex", "-1");
  });
});

for (const width of [320, 390, 1280]) {
  test(`no horizontal overflow at ${width}px, with every panel drawn`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page, councilSnapshots(NOW, "checks"));
    expect(await visiblePanels(page)).toEqual(PANELS);
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    // Nothing a reader can focus is cut off the right edge, and every mark takes at least 24px.
    const bad = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>(".m")]
        .filter((m) => m.checkVisibility())
        .map((m) => [m.className, m.getBoundingClientRect()] as const)
        .filter(([, r]) => r.right > document.documentElement.clientWidth + 0.5 || r.height < 23.5 || (r.width < 23.5 && r.height > 0))
        .map(([c, r]) => `${c} ${Math.round(r.width)}x${Math.round(r.height)}`),
    );
    expect(bad).toEqual([]);
  });
}

test("no layout shift while it draws", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { cls: number }).cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) (window as unknown as { cls: number }).cls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await open(page);
  expect(await page.evaluate(() => (window as unknown as { cls: number }).cls)).toBeLessThan(0.01);
});

for (const colorScheme of ["light", "dark"] as const) {
  for (const [label, viewport] of [["desktop", { width: 1280, height: 800 }], ["phone", { width: 390, height: 844 }]] as const) {
    test.describe(`${colorScheme} ${label}`, () => {
      test.use({ colorScheme, viewport });
      for (const [name, variant, now] of [["full", "full", NOW], ["checks", "checks", NOW], ["stale", "full", LATER]] as const) {
        test(`${name}: no axe violations`, async ({ page }) => {
          await open(page, councilSnapshots(NOW, variant), now);
          expect(await visiblePanels(page)).toEqual(PANELS);
          const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
          expect(results.violations).toEqual([]);
        });
      }
    });
  }
}

test("forced colors: the shapes and bars are still there", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  const errors = watchErrors(page);
  await open(page, councilSnapshots(NOW, "checks"));
  expect(await visiblePanels(page)).toEqual(PANELS);
  const inc = page.locator("#c-strips .inc").last();
  const bg = await inc.evaluate((el) => getComputedStyle(el, "::before").backgroundImage);
  expect(bg).toContain("repeating-linear-gradient");
  expect(await page.locator("#c-bars .seg[data-kind=held]").first().evaluate((el) => getComputedStyle(el).backgroundImage)).toContain("repeating-linear-gradient");
  expect(errors).toEqual([]);
});

test("the Tokyo reader sees New York's day: marks either side of New York's midnight", async ({ page }) => {
  // It is 22:30 on Dec 21 in New York and 12:30 on Dec 22 in Tokyo. 23:55 New
  // York (13:55 Tokyo, the 22nd) is still today; 00:05 New York on the 22nd is not.
  const snaps = councilSnapshots(NOW);
  const today = (snaps["council"] as { today: unknown[] }).today;
  today.push({ at: "2026-12-22T04:55:00Z", by: "the Garden", summary: "Late turn." }, { at: "2026-12-22T05:05:00Z", by: "the Garden", summary: "Tomorrow's turn." }, { at: "2026-12-21T05:05:00Z", by: "the Library", summary: "Just after midnight." });
  await open(page, snaps, new Date("2026-12-22T03:30:00Z"));
  const items = await page.locator("#c-list li").allInnerTexts();
  expect(items.some((t) => t.includes("Tomorrow's turn."))).toBe(false);
  expect(items.at(-1)).toContain("23:55");
  expect(items[0]).toContain("00:05");
  const x = (summary: string) => page.locator("#c-lanes .turn-mark", { hasText: "" }).evaluateAll((els, text) => els.map((e) => [e.getAttribute("aria-label")!, e.getAttribute("data-x")!]).find(([l]) => l!.includes(text!))![1], summary);
  expect(Number(await x("Late turn."))).toBeCloseTo((23 * 60 + 55) / 1440, 3);
  expect(Number(await x("Just after midnight."))).toBeCloseTo(5 / 1440, 3);
});

for (const [width, widths] of [[1280, [600, 390]]] as const) {
  test(`the tab stop survives a resize: loaded at ${width}, then ${widths.join(" and ")}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page);
    for (const w of widths) {
      await page.setViewportSize({ width: w, height: 800 });
      await page.waitForTimeout(300);
      const rows = await page.evaluate(() =>
        [...document.querySelectorAll("#c-matrix [data-row], #c-flow [data-row]")].map((row) => {
          const stops = [...row.querySelectorAll<HTMLElement>(".m")].filter((m) => m.tabIndex === 0);
          return stops.map((m) => m.checkVisibility()).join(",");
        }),
      );
      // Exactly one tab stop per row, and it is on screen.
      expect(rows, `at ${w}px`).toEqual(rows.map(() => "true"));
      expect(rows.length).toBe(8);
      // Tab from the heading above reaches the first matrix row's stop, then the next row's.
      await page.locator("#c-offices h2").focus();
      await page.keyboard.press("Tab");
      await expect(page.locator("#c-matrix .mrow").first().locator(".cell:focus")).toHaveCount(1);
      await page.keyboard.press("Tab");
      await expect(page.locator("#c-matrix .mrow").nth(1).locator(".cell:focus")).toHaveCount(1);
      await page.locator("#c-queue h2").focus();
      for (let i = 0; i < 10; i++) {
        await page.keyboard.press("Tab");
        if (await page.locator("#c-flow .flow-day:focus").count()) break;
      }
      await expect(page.locator("#c-flow .flow-day:focus")).toHaveCount(1);
      expect(await page.locator("#c-flow .flow-day:focus").evaluate((e) => e.checkVisibility())).toBe(true);
    }
  });
}

test("forced colors: a not-yet-reported hour is not drawn like a zero hour", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  const snaps = councilSnapshots(NOW);
  const activity = snaps["activity"] as { now: { at: string }; hours: { at: string; peak: number }[] };
  // The Mac's last report is four hours before the last hour; an early hour is a true zero.
  activity.now.at = "2026-12-21T10:00:00Z";
  activity.hours[3]!.peak = 0;
  await open(page, snaps);
  const style = (sel: string) => page.locator(sel).first().evaluate((el) => { const c = getComputedStyle(el); return [c.backgroundImage, c.outlineStyle].join("|"); });
  const unreported = await style("#c-hours .cell[data-unreported]");
  const zero = await style("#c-hours .cell:not([data-unreported])[data-level='0']");
  expect(unreported).not.toBe(zero);
  expect(unreported).toContain("repeating-linear-gradient");
  expect(unreported).toContain("dashed");
  expect(zero).not.toContain("repeating-linear-gradient");
  await page.locator("#c-flow .flow").waitFor();
});

test("the newest date's label sits over the newest column on a phone, in the matrix and the flow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await open(page);
  for (const [dates, cells] of [["#c-matrix .dates", "#c-matrix .mrow .cell"], ["#c-flow .dates", "#c-flow .flow-day"]] as const) {
    const last = await page.locator(`${dates} .last`).first().boundingBox();
    const columns = await page.locator(cells).evaluateAll((els) => els.filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect().right));
    const newest = Math.max(...columns);
    expect(Math.abs(last!.x + last!.width - newest), dates).toBeLessThan(2);
    await expect(page.locator(`${dates} .first`).first()).toBeHidden();
  }
});

for (const width of [1280, 1024, 700]) {
  test(`the flow's dates sit at the two ends of its columns at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page);
    const last = await page.locator("#c-flow .dates .last").boundingBox();
    const columns = await page.locator("#c-flow .flow-day").evaluateAll((els) => els.filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect()).map((r) => ({ left: r.left, right: r.right })));
    expect(Math.abs(last!.x + last!.width - Math.max(...columns.map((c) => c.right)))).toBeLessThan(2);
    const first = page.locator("#c-flow .dates .first");
    if (await first.isVisible()) expect(Math.abs((await first.boundingBox())!.x - Math.min(...columns.map((c) => c.left)))).toBeLessThan(2);
  });
}

for (const width of [1280, 390]) {
  test(`queue bars never outgrow their track at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page);
    const over = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("#c-bars .bar")].flatMap((bar) => {
        const edge = bar.getBoundingClientRect().right;
        return [...bar.querySelectorAll<HTMLElement>(".seg")].map((s) => s.getBoundingClientRect().right - edge).filter((d) => d > 0.01);
      }),
    );
    expect(over).toEqual([]);
  });
}

test("the check marks in the list take focus, show their value in a card, and are one stop", async ({ page }) => {
  await open(page, councilSnapshots(NOW, "checks"));
  const marks = page.locator("#c-list .check-mark");
  const n = await marks.count();
  expect(n).toBeGreaterThan(2);
  expect(await page.locator("#c-list .check-mark[tabindex='0']").count()).toBe(1);
  await marks.first().focus();
  const after = (i: number) => marks.nth(i).evaluate((el) => [getComputedStyle(el, "::after").display, getComputedStyle(el, "::after").content].join("|"));
  const value = await marks.first().getAttribute("data-check");
  expect(await after(0)).toBe(`block|"${value}"`);
  await page.keyboard.press("ArrowDown");
  await expect(marks.nth(1)).toBeFocused();
  expect(await after(0)).toContain("none");
  await marks.nth(2).hover();
  expect((await after(2)).startsWith("block")).toBe(true);
});

test("incident counts are the feed's own numbers", async ({ page }) => {
  const snaps = councilSnapshots(NOW);
  Object.assign(snaps["incidents"] as object, { open: 2, closed: 35 });
  await open(page, snaps);
  await expect(page.locator("#c-strips .chip")).toHaveText(["2open", "35closed"]);
});


test.describe("print", () => {
  test("a link bar carries no appended address, and an open incident keeps its arrow", async ({ page }) => {
    await open(page);
    await page.emulateMedia({ media: "print" });
    const after = (sel: string) => page.locator(sel).first().evaluate((el) => getComputedStyle(el, "::after").content);
    // The shared print stylesheet appends " (https://…)" after links in <main>; not after a bar.
    expect(await after("#c-strips a.inc")).not.toContain("http");
    expect(await after("#c-strips a.inc")).toBe("none");
    expect(await after("#c-strips .inc[data-state=open]")).toBe('""');
    // Other links on other pages are untouched (the rule is the council's alone).
    const text = await page.locator("#c-strips").innerText();
    expect(text).not.toContain("https://");
  });

  test("everything that means something by its fill or hatch prints exactly", async ({ page }) => {
    await open(page, councilSnapshots(NOW, "checks"));
    await page.emulateMedia({ media: "print" });
    const sels = ["#c-flow .flow-day", "#c-bars .sw", "#c-bars .seg", "#c-checks .sh", "#c-hours .cell", "#c-matrix .cell", "#c-lanes .turn-mark", "#c-strips .inc", ".chip.total"];
    for (const sel of sels) {
      const adj = await page.locator(sel).first().evaluate((el) => {
        const v = (pseudo: string | null) => {
          const c = getComputedStyle(el, pseudo);
          return c.getPropertyValue("print-color-adjust") || c.getPropertyValue("-webkit-print-color-adjust");
        };
        return [v(null), v("::before"), v("::after")];
      });
      expect(adj, sel).toEqual(["exact", "exact", "exact"]);
    }
    // A missing day's column too (an activity feed with a gap).
    const snaps = councilSnapshots(NOW);
    const days = (snaps["activity"] as { queue: { days: unknown[] } }).queue.days;
    days.splice(5, 1);
    await open(page, snaps);
    await page.emulateMedia({ media: "print" });
    expect(await page.locator("#c-flow .flow-day[data-gap]").first().evaluate((el) => getComputedStyle(el).getPropertyValue("print-color-adjust"))).toBe("exact");
    expect(await page.locator("#c-flow .flow-day[data-gap]").first().evaluate((el) => getComputedStyle(el).backgroundImage)).toContain("repeating-linear-gradient");
  });

  test("it prints as a pdf without the page widening", async ({ page }) => {
    await open(page);
    await page.emulateMedia({ media: "print" });
    const pdf = await page.pdf({ width: "8.5in", height: "11in" });
    expect(pdf.byteLength).toBeGreaterThan(5000);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
  });
});

test("flow and matrix marks never leave their slot, at any width from 300 to 1300", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 });
  await open(page);
  const bad: string[] = [];
  for (let width = 300; width <= 1300; width += 4) {
    await page.setViewportSize({ width, height: 800 });
    const over = await page.evaluate(() => {
      const out: string[] = [];
      for (const [slot, marks] of [["#c-flow", ".flow-day"], ["#c-matrix", ".mrow .cell"]] as const) {
        const edge = document.querySelector(slot)!.getBoundingClientRect().right;
        for (const m of document.querySelectorAll<HTMLElement>(`${slot} ${marks}`)) {
          if (!m.checkVisibility()) continue;
          const r = m.getBoundingClientRect();
          if (r.right > edge + 0.5 || r.width < 23.5) out.push(`${slot} right ${Math.round(r.right - edge)} width ${Math.round(r.width)}`);
        }
      }
      return out;
    });
    if (over.length > 0) bad.push(`${width}: ${over[0]}`);
  }
  expect(bad).toEqual([]);
});

test.describe("turn marks never overlap within a lane", () => {
  const overlaps = (page: Page) =>
    page.evaluate(() => {
      const out: string[] = [];
      for (const track of document.querySelectorAll(".lane > .track")) {
        const rects = [...track.querySelectorAll(".turn-mark")].map((m) => m.getBoundingClientRect());
        for (const [i, a] of rects.entries())
          for (const b of rects.slice(i + 1))
            if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) out.push(`${Math.round(a.left)}/${Math.round(b.left)}`);
      }
      return out;
    });

  for (const width of [320, 390, 700, 1280]) {
    test(`loaded at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await open(page);
      expect(await overlaps(page)).toEqual([]);
    });
  }

  test("and after a resize from desktop to phone", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page);
    await page.setViewportSize({ width: 320, height: 800 });
    await page.waitForTimeout(300);
    expect(await overlaps(page)).toEqual([]);
  });
});

test("the turn's own authorship card keeps its pointer behavior", async ({ page }) => {
  await open(page);
  const rail = page.locator(".council > .turn > .rail");
  const card = page.locator(".council > .turn > .card");
  await rail.focus();
  await expect(card).toBeVisible();
  const style = await card.evaluate((el) => {
    const c = getComputedStyle(el);
    return { events: c.pointerEvents, position: c.position, transform: c.transform };
  });
  expect(style.events).not.toBe("none");
  expect(style.transform).toBe("none");
  // The pointer can move onto the card without it closing.
  await page.mouse.move(0, 0);
  await rail.hover();
  const box = (await card.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect(card).toBeVisible();
});

// --- Dec 23 review (rulings R-2, R-10, direction L-1) -----------------------

test("the header's brand and the page's content share a left edge, at 1280 and 1440", async ({ page }) => {
  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    const [brand, panel] = await Promise.all([page.locator(".site-nav a.home").boundingBox(), page.locator(".council .panel:visible").first().boundingBox()]);
    expect(Math.abs(brand!.x - panel!.x), `${width}: brand ${brand!.x}, content ${panel!.x}`).toBeLessThanOrEqual(2);
    // The main column and the header's container themselves line up exactly.
    const [nav, main] = await Promise.all([page.locator(".site-nav > nav").boundingBox(), page.locator("main.page").boundingBox()]);
    expect(Math.abs(nav!.x - main!.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(nav!.width - main!.width)).toBeLessThanOrEqual(2);
  }
});

test("the today word says ET on a phone as well as on a desktop, and times are in minutes divisible by five", async ({ page }) => {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    await expect(page.locator("#c-today .word")).toContainText("today");
    await expect(page.locator("#c-today .word .zone")).toBeVisible();
    await expect(page.locator("#c-today .word .zone")).toHaveText("ET");
    const minutes = await page.locator("#c-list time").evaluateAll((els) => els.map((e) => Number(e.textContent!.slice(3, 5))));
    expect(minutes.length).toBeGreaterThan(5);
    expect(minutes.every((m) => m % 5 === 0)).toBe(true);
  }
});

test("tab stops: no more focusable elements in the panels than rows, one stop per row", async ({ page }) => {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page, councilSnapshots(NOW, "checks"));
    const { stops, rows } = await page.evaluate(() => {
      const focusable = [...document.querySelectorAll<HTMLElement>(".council .panel [tabindex], .council .panel a[href]")].filter((e) => e.tabIndex >= 0 && e.getBoundingClientRect().width > 0);
      // A row is a [data-row]; a panel's heading, which holds the "as of" card, is a row of one.
      const rows = [...document.querySelectorAll<HTMLElement>(".council .panel [data-row], .council .panel > .head")].filter((r) => r.getBoundingClientRect().width > 0);
      return { stops: focusable.length, rows: rows.length };
    });
    expect(rows, `${width}: rows`).toBeGreaterThan(5);
    expect(stops, `${width}: stops ${stops}, rows ${rows}`).toBeLessThanOrEqual(rows);
  }
});

test("the page's rail label stays inside the window at every width from 900 to 1300", async ({ page }) => {
  for (const width of [900, 1000, 1100, 1200, 1280, 1300]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    const box = (await page.locator(".council .turn > .rail .label").first().boundingBox())!;
    expect(box.x, `${width}px: label at ${box.x}`).toBeGreaterThanOrEqual(0);
    const [nav, main] = await Promise.all([page.locator(".site-nav > nav").boundingBox(), page.locator("main.page").boundingBox()]);
    expect(Math.abs(nav!.x - main!.x), `${width}px: nav ${nav!.x}, main ${main!.x}`).toBeLessThanOrEqual(2);
  }
});

test("every row has exactly one tab stop among its shown marks", async ({ page }) => {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page, councilSnapshots(NOW, "checks"));
    const bad = await page.evaluate(() => {
      const out: string[] = [];
      for (const row of document.querySelectorAll<HTMLElement>(".council .panel [data-row]")) {
        const stops = [...row.querySelectorAll<HTMLElement>(".m, .check-mark, .rail")].filter((m) => m.tabIndex === 0 && m.checkVisibility());
        if (row.getBoundingClientRect().width > 0 && stops.length > 1) out.push(`${row.className}: ${stops.length} stops`);
        const shown = [...row.querySelectorAll<HTMLElement>(".m, .check-mark")].filter((m) => m.checkVisibility());
        if (shown.length > 0 && stops.length === 0) out.push(`${row.className}: no stop`);
      }
      return out;
    });
    expect(bad, `${width}px`).toEqual([]);
  }
});
