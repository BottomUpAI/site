// Home's live slots in a real browser, under the production CSP: the
// snapshots fill them, and a house that is down (404s, HTML, truncated JSON,
// hung requests) leaves them empty without an error. The reader is in Tokyo
// and the clock is fixed, so New York's day is the one that counts.
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { FIXTURE_NOW, serveLive, snapshots } from "./live-fixtures";

/** 09:10 on Dec 21 in New York (23:10 in Tokyo): his line's day. */
const NOW = FIXTURE_NOW;
const SLOTS = ["dots", "cards", "notebook", "agents-now", "agents-hours", "council-today", "lights", "incidents"];
/** The bands' words (his calls, Dec 21); the live script fills all but days and timeline. */
const BUILD_WORDS = ["builds"];
const WORDS = ["today", "days", "timeline", ...BUILD_WORDS, "council", "systems", "incidents"];
const LIVE_WORDS = ["today", "council", "systems", "incidents"];

test.use({ timezoneId: "Asia/Tokyo" });

/** Errors the page causes. The browser's own lines for a failed request are
 *  not the page's (Ruling 7), so those are left out by their exact prefix. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (msg) => {
    const text = msg.text();
    if (text.startsWith("Failed to load resource") || text.startsWith("net::ERR_ABORTED")) return;
    errors.push(`console.${msg.type()}: ${text}`);
  });
  return errors;
}

async function open(page: Page): Promise<void> {
  await page.clock.setFixedTime(NOW);
  await page.goto("/");
}

/** Visible text in <main> outside Ruling 5's exceptions: cards, visually
 *  hidden text, templates, the grid's skip link, a turn's label and what it
 *  says, and the notebook title; the builds band's line, and a band's word, if it is one of the seven.
 *  The agents' side (the figure and the sentence, the flags' words, the incidents'
 *  lines and their one source-and-time line) says its words, as the design asks. */
const strayText = (page: Page) =>
  page.evaluate((words) => {
    // #scene (the chart room): his name and focus as he wrote them, the three plaques (the clock; the count of agents; the incident) and the wake's one reading line (feed numbers); its words are held to that in tests/unit/scene.test.ts. The builds band's lamp words say who may open a build. .runby is the one line saying agents run the site (Dec 26; its words are held in tests/unit/home.test.ts). .ship-roll is a shut fold of the agents' names (ship-3c).
    const walker = document.createTreeWalker(document.querySelector("main")!, NodeFilter.SHOW_TEXT);
    const stray: string[] = [];
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      if (node.parentElement?.closest(".card, .vh, template, .skip, .turn > .rail .label, .turn .said, #notebook, #agents-now > .figure, #council-line, #lights, #incidents, #agents-asof, .builds-line, #scene, noscript, .ship-roll, .band[data-band=\"builds\"] .bp-name, .band[data-band=\"builds\"] .bp-access, .runby")) continue;
      if (node.parentElement?.matches(".band > .band-word") && words.includes(node.textContent!)) continue;
      if (node.textContent!.trim() !== "") stray.push(node.textContent!);
    }
    return stray;
  }, WORDS);

/** The bands' words that show. */
const shownWords = (page: Page) => page.locator(".band > .band-word:visible").allTextContents();

test("fills every slot from fixtures", async ({ page }) => {
  const errors = watchErrors(page);
  await serveLive(page, NOW);
  await open(page);
  for (const id of SLOTS) await expect(page.locator(`#${id}`)).toBeVisible();
  await expect(page.locator("#dots > .dot")).toHaveCount(9);
  await expect(page.locator("#dots > .dot[data-done]")).toHaveCount(3);
  await expect(page.locator("#cards > .cell")).toHaveCount(3);
  await expect(page.locator("#notebook > .nb")).toHaveText("nn.Linear by hand");
  await expect(page.locator("#council-today > .turn[data-voice=agent]")).toHaveCount(4);
  await expect(page.locator("#agents-now > .light")).toHaveCount(5);
  await expect(page.locator("#agents-hours > .cell")).toHaveCount(2);
  await expect(page.locator("#agents-now > .figure")).toHaveText("5 agents working now");
  await expect(page.locator("#council-line")).toHaveText("Four offices took turns today, last turn 09:01, one held for review.");
  await expect(page.locator("#agents-asof")).toContainText("source: council, activity, systems, incidents");
  for (const gone of ["agents-days", "queue", "council-week", "council-month"]) await expect(page.locator(`#${gone}`)).toHaveCount(0);
  await expect(page.locator("#lights > .light")).toHaveCount(6);
  await expect(page.locator("#lights > .light > svg.spark polyline")).toHaveCount(2);
  await expect(page.locator("#incidents > .light, #incidents > .cell")).toHaveCount(3);
  await expect(page.locator("#latest")).toBeVisible();
  expect(await shownWords(page)).toEqual(WORDS);
  // Quiet: each word is in the muted color, never the text's.
  const colors = await page.locator(".band > .band-word").evaluateAll((words) => {
    const probe = document.createElement("span");
    probe.style.color = "var(--color-muted)";
    document.body.append(probe);
    const muted = getComputedStyle(probe).color;
    probe.remove();
    return { muted, body: getComputedStyle(document.body).color, words: words.map((w) => getComputedStyle(w).color) };
  });
  expect(colors.muted).not.toBe(colors.body);
  expect(colors.words).toEqual(WORDS.map(() => colors.muted));
  expect(errors).toEqual([]);
});

const BROKEN = {
  "404": (route) => route.fulfill({ status: 404, contentType: "text/html", body: "<!DOCTYPE html><title>Not found</title>" }),
  html: (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<!DOCTYPE html><html><body>Not found</body></html>" }),
  truncated: (route) => route.fulfill({ status: 200, contentType: "application/json", body: '{"version": 1, "feed": "today", "at": "2026-12-21T14:05' }),
  hung: () => undefined,
} satisfies Record<string, Parameters<Page["route"]>[1]>;

test.describe("404, html, truncated and hung feeds leave slots empty", () => {
  for (const [name, handler] of Object.entries(BROKEN)) {
    test(name, async ({ page }) => {
      test.setTimeout(60_000);
      const errors = watchErrors(page);
      let asked = 0;
      await page.route("**/live/v1/*.json", (route) => {
        asked++;
        return handler(route);
      });
      // The hung feed is given up on by the page's own timers: on the page's clock, so its 28 s are run, not waited for.
      if (name === "hung") await page.clock.install({ time: NOW });
      await open(page);
      await expect.poll(() => asked).toBe(5);
      // Past the script's last try (5 s, then 10 s, then 10 s, with 1 s and 2 s between: 28 s; on the council and agent pages one retry: 16 s), so a hung fetch has given up.
      if (name === "hung") {
        // A second at a time, so that each try has reached the network before the clock gives up on it (a jump of 31 s lost some on a busy machine).
        await expect.poll(async () => (await page.clock.runFor(1000), asked), { message: "every feed was asked three times", timeout: 30_000 }).toBe(15);
        await page.clock.runFor(16_000);
        expect(asked, "then given up on").toBe(15);
      } else await page.waitForTimeout(500);
      for (const id of SLOTS) {
        await expect(page.locator(`#${id}`)).toBeHidden();
        await expect(page.locator(`#${id} > *`)).toHaveCount(0);
      }
      // An empty slot takes no room: not even its margin.
      const room = await page.evaluate((ids) => ids.map((id) => {
        const el = document.getElementById(id)!;
        return [id, getComputedStyle(el).display, el.getBoundingClientRect().height];
      }), SLOTS);
      expect(room).toEqual(SLOTS.map((id) => [id, "none", 0]));
      // A band with nothing to show hides with its word; the council band, once every feed has had its turn, says "not reported" once.
      await expect(page.locator("#council-line")).toHaveText("not reported"); // after every try, so the wait is the retrying kind
      expect(await shownWords(page)).toEqual(["days", "timeline", ...BUILD_WORDS, "council"]);
      for (const word of LIVE_WORDS.filter((w) => w !== "council")) await expect(page.locator(`.band[data-band="${word}"]`)).toBeHidden();
      await expect(page.locator("#latest")).toBeVisible();
      await expect(page.locator(".day-line")).toBeVisible();
      expect(errors).toEqual([]);
    });
  }
});

test("hover and focus show a reading's card", async ({ page }) => {
  await serveLive(page, NOW);
  await open(page);
  const dot = page.locator("#dots > .dot").first();
  const dotCard = page.locator("#dots > .dot + .card").first();
  await expect(dotCard).toBeHidden();
  await dot.focus();
  await expect(dotCard).toBeVisible();
  await expect(dotCard).toHaveText("Anki: Code · done");
  await dot.blur();
  await expect(dotCard).toBeHidden();

  const light = page.locator("#lights > .light").first();
  const lightCard = page.locator("#lights > .light + .card").first();
  await expect(lightCard).toBeHidden();
  await light.hover();
  await expect(lightCard).toBeVisible();
  await expect(lightCard).toHaveText("Goldentooth nodes ready: 7 of 8 · Prometheus · 09:05");
});

test("a stale mark is at full strength while it is hovered or focused", async ({ page }) => {
  await serveLive(page, NOW);
  await page.clock.setFixedTime(new Date(NOW.getTime() + 2 * 3_600_000));
  await page.goto("/");
  const opacity = (sel: string) => page.locator(sel).evaluate((el) => getComputedStyle(el).opacity);
  const light = "#agents-now > .light[data-stale] >> nth=0";
  const cell = "#cards > .cell[data-stale] >> nth=0";
  expect(Number(await opacity(light))).toBeLessThan(1);
  await page.locator(light).hover();
  expect(await opacity(light)).toBe("1");
  expect(Number(await opacity(cell))).toBeLessThan(1);
  await page.locator(cell).focus();
  expect(await opacity(cell)).toBe("1");
  // A stale flag on the hoist fades its flag, never its words.
  const flag = "#lights > .light[data-stale] >> nth=0";
  expect(await opacity(flag)).toBe("1");
  expect(await page.locator(flag).evaluate((el) => getComputedStyle(el, "::before").opacity)).toBe("0.85");
});

test("no visible text appears outside cards and the journal line, before and after the script runs", async ({ browser, page }) => {
  const before = await browser.newContext({ javaScriptEnabled: false, timezoneId: "Asia/Tokyo" });
  const still = await before.newPage();
  await still.goto("/");
  await expect(still.locator("#latest")).toBeVisible();
  expect(await strayText(still)).toEqual([]);
  expect(await shownWords(still)).toEqual(["days", "timeline", ...BUILD_WORDS]);
  await before.close();

  await serveLive(page, NOW);
  await open(page);
  await expect(page.locator("#incidents")).toBeVisible();
  await expect(page.locator("#council-today")).toBeVisible();
  await expect(page.locator("#notebook")).toBeVisible();
  expect(await strayText(page)).toEqual([]);
});

// a11y.spec.ts checks the fresh drawing; this checks it two hours later,
// the same day in New York, when every reading is stale.
const LATER = new Date(NOW.getTime() + 2 * 3_600_000);

for (const colorScheme of ["light", "dark"] as const) {
  test(`${colorScheme} scheme: no axe violations with every slot stale`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await serveLive(page, NOW);
    await page.clock.setFixedTime(LATER);
    await page.goto("/");
    await expect(page.locator("#lights > .light[data-stale]").first()).toBeVisible();
    await expect(page.locator("#incidents")).toBeVisible();
    await expect(page.locator("#council-today")).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations).toEqual([]);
  });
}

/** A feed with a full day of hours and the most lights the page draws (40). */
async function serveLongHistory(page: Page): Promise<void> {
  await serveLive(page, NOW, "pictures");
  const activity = snapshots(NOW, "pictures").activity as { hours: { at: string; peak: number }[]; now: { total: number; roles: Record<string, number> } };
  activity.hours = Array.from({ length: 24 }, (_, i) => ({ at: new Date(Date.parse("2026-12-20T15:00:00Z") + i * 3_600_000).toISOString(), peak: i % 9 }));
  activity.now.total = 60;
  activity.now.roles = { "the Small Council": 12, "the Goldentooth Works": 21, "the Night's Watch": 9, session: 14, building: 4 };
  await page.route("**/live/v1/activity.json", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(activity) }));
}

for (const width of [320, 390, 1280]) {
  test(`agents: 24 hours and 40 lights fit at ${width}px, and every card stays in the window`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await serveLongHistory(page);
    await open(page);
    const hours = page.locator("#agents-hours > .cell");
    await expect(hours).toHaveCount(24);
    await expect(page.locator("#agents-now > .light")).toHaveCount(40);
    // The strip's first and last hour and the figure's first and last lamp, a flag and a log line.
    const marks = [hours.first(), hours.last(), page.locator("#agents-now > .light").first(), page.locator("#agents-now > .light").last(), page.locator("#lights > .light").last(), page.locator("#incidents > .cell").last()];
    for (const mark of marks) {
      await mark.focus();
      const card = page.locator(`[id="${await mark.getAttribute("aria-describedby")}"]`);
      await expect(card).toBeVisible();
      const box = (await card.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(800);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

// A council turn's check mark: three shapes, a card on focus that stays in
// the column, and shapes that survive forced colors.
const LONG = "Fixed the HTTP client and then wrote quite a long sentence so that each mark lands near the right edge of a phone screen";

/** Serves the good fixtures with every turn's summary made long. */
async function serveLongTurns(page: Page): Promise<void> {
  await serveLive(page, NOW);
  const council = snapshots(NOW).council as { today: { summary: string }[] };
  for (const turn of council.today) turn.summary = LONG;
  await page.route("**/live/v1/council.json", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(council) }));
}

test("check marks: one per value, named by it, at least 24px, none without a check", async ({ page }) => {
  await serveLive(page, NOW);
  await open(page);
  const marks = page.locator("#council-today .check-mark");
  await expect(marks).toHaveCount(2);
  expect(await marks.evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")))).toEqual(["held", "sent back, then passed"]);
  for (let i = 0; i < 2; i++) {
    const box = (await marks.nth(i).boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(24);
    expect(box.height).toBeGreaterThanOrEqual(24);
  }
  await marks.nth(0).focus();
  expect(await marks.nth(0).evaluate((el) => getComputedStyle(el, "::after").content)).toBe('"held"');
  // The newest four are held, sent back, and two with no check, and no mark.
  await expect(page.locator("#council-today > .turn").nth(2).locator(".check-mark")).toHaveCount(0);
});

test.describe("a phone", () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test("focusing each mark on long turns never widens the page", async ({ page }) => {
    await serveLongTurns(page);
    await open(page);
    const marks = page.locator("#council-today .check-mark");
    await expect(marks).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      await marks.nth(i).focus();
      expect(await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth])).toEqual([390, 390]);
      const card = await marks.nth(i).evaluate((el) => {
        const said = el.closest(".said")!.getBoundingClientRect();
        const style = getComputedStyle(el, "::after");
        return { display: style.display, width: parseFloat(style.width), said: said.width };
      });
      expect(card.display).toBe("block");
      expect(card.width).toBeLessThanOrEqual(card.said);
    }
  });
});

test.describe("forced colors", () => {
  test.use({ forcedColors: "active" });

  test("each shape still paints, in the system's text color", async ({ page }) => {
    await serveLive(page, NOW);
    await open(page);
    const marks = page.locator("#council-today .check-mark");
    await expect(marks).toHaveCount(2);
    const painted = await marks.evaluateAll((els) =>
      els.map((el) => {
        const s = getComputedStyle(el, "::before");
        const text = getComputedStyle(el).color;
        return { color: text, image: s.backgroundImage !== "none", fill: s.backgroundColor !== "rgba(0, 0, 0, 0)" };
      }),
    );
    const canvasText = await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.color = "CanvasText";
      document.body.append(probe);
      return getComputedStyle(probe).color;
    });
    // held and sent back, then passed draw with a gradient; both in CanvasText (a passed disc is the council page's).
    expect(painted.map((p) => p.color)).toEqual([canvasText, canvasText]);
    expect(painted[0]!.image).toBe(true);
    expect(painted[1]!.image).toBe(true);
  });
});

test.describe("forced colors: the hoist's flags", () => {
  test.use({ forcedColors: "active" });

  test("a flag keeps its ink and its shape: ok and warn are CanvasText, with different shapes; unknown is hatched, not blank", async ({ page }) => {
    await serveLive(page, NOW);
    await open(page);
    await expect(page.locator("#lights .light").first()).toBeVisible();
    const canvas = await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.color = "CanvasText";
      const bg = document.createElement("span");
      bg.style.color = "Canvas";
      document.body.append(probe, bg);
      return { text: getComputedStyle(probe).color, page: getComputedStyle(bg).color };
    });
    const flags = await page.locator("#lights .light").evaluateAll((els) =>
      els.map((el) => {
        const s = getComputedStyle(el, "::before");
        return { state: el.getAttribute("data-state"), bg: s.backgroundColor, image: s.backgroundImage, clip: s.clipPath };
      }),
    );
    const by = (state: string) => flags.find((f) => f.state === state);
    for (const state of ["ok", "warn"]) {
      expect(by(state), state).toBeDefined();
      expect(by(state)!.bg, state).toBe(canvas.text);
      expect(by(state)!.bg, state).not.toBe(canvas.page);
    }
    expect(by("ok")!.clip).not.toBe(by("warn")!.clip);
    if (by("unknown")) {
      expect(by("unknown")!.image).toContain("gradient");
      expect(by("unknown")!.clip).toBe("none");
    }
  });
});

test("the council band's skip link goes past its cells, and hides with the band", async ({ page }) => {
  await serveLive(page, NOW);
  await open(page);
  await expect(page.locator("#agents-now")).toBeVisible();
  const skip = page.getByRole("link", { name: "Skip the council band" });
  await skip.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#council-band-end")).toBeFocused();
  await page.keyboard.press("Tab");
  // The next stop is past every cell in the band.
  expect(await page.evaluate(() => document.activeElement!.closest('[data-band="council"]') === null && document.activeElement !== document.body)).toBe(true);
});

test("with no feeds, the council band says \"not reported\" once and its skip link stays hidden", async ({ page }) => {
  await page.route("**/live/v1/*.json", (route) => route.fulfill({ status: 404 }));
  await open(page);
  await expect(page.locator("#council-line")).toHaveText("not reported");
  await expect(page.locator('[data-band="council"] .band-word')).toHaveCount(1);
  await expect(page.locator('[data-band="council"] .skip')).toBeHidden();
  await expect(page.locator("#agents-now > *, #lights > *, #incidents > *")).toHaveCount(0);
});

// --- Tab stops: each live row is one stop, arrows inside it (R-5) ----------

/** Where the keyboard is: the slot it is in, and which mark of it. */
const where = (page: Page) =>
  page.evaluate((ids) => {
    const a = document.activeElement;
    const slot = ids.find((id) => document.getElementById(id)?.contains(a));
    const marks = slot === undefined ? [] : [...document.querySelectorAll(`#${slot} :is(.cell, .dot, .light, .nb, .rail, .check-mark)`)];
    return { slot, index: marks.indexOf(a as Element), of: marks.length };
  }, SLOTS);

test.describe("each filled slot is one Tab stop", () => {
  test("the live slots hold at most one focusable element each", async ({ page }) => {
    await serveLive(page, NOW);
    await open(page);
    await expect(page.locator("#agents-now > .light")).toHaveCount(5);
    const tabbable = await page.evaluate(
      (ids) =>
        ids.map((id) => {
          const slot = document.getElementById(id)!;
          const found = [...slot.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])')].filter((e) => e.tabIndex >= 0);
          return [id, found.length];
        }),
      SLOTS,
    );
    expect(tabbable).toEqual(SLOTS.map((id) => [id, 1]));
    const total = tabbable.reduce((n, [, k]) => n + (k as number), 0);
    expect(total).toBeLessThanOrEqual(SLOTS.length);
    // The marks are still all focusable, by script: -1, not removed.
    expect(await page.locator("#agents-now > .light[tabindex='-1']").count()).toBe(4);
  });

  test("pressing Tab through the page stops once in each live slot", async ({ page }) => {
    await serveLive(page, NOW);
    await open(page);
    await expect(page.locator("#lights > .light")).toHaveCount(6);
    await page.locator("body").evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    const seen: string[] = [];
    let presses = 0;
    for (; presses < 300; presses++) {
      await page.keyboard.press("Tab");
      const here = await page.evaluate((ids) => {
        const a = document.activeElement;
        return a === null || a === document.body ? "end" : (ids.find((id) => document.getElementById(id)?.contains(a)) ?? "other");
      }, SLOTS);
      if (here === "end") break;
      seen.push(here);
    }
    // Each slot once (the council band's skip link and the line of days are "other").
    expect(seen.filter((s) => s !== "other")).toEqual(SLOTS.filter((id) => seen.includes(id)));
    expect(new Set(seen.filter((s) => s !== "other"))).toEqual(new Set(SLOTS));
    // Home was ~100 stops with these fixtures (181 live marks on the real feeds): now 60, the footer's links included.
    expect(presses).toBeLessThan(65);
  });

  test("arrows move along a row; Home and End go to its ends; a row's ends stop", async ({ page }) => {
    await serveLive(page, NOW);
    await open(page);
    await expect(page.locator("#agents-now > .light")).toHaveCount(5);
    await page.locator("#agents-now > .light").first().focus();
    await page.keyboard.press("ArrowRight");
    expect(await where(page)).toEqual({ slot: "agents-now", index: 1, of: 5 });
    // Up and Down are not the row's: the page takes them.
    await page.keyboard.press("ArrowDown");
    expect((await where(page)).index).toBe(1);
    await page.keyboard.press("ArrowUp");
    expect((await where(page)).index).toBe(1);
    await page.keyboard.press("ArrowLeft");
    expect((await where(page)).index).toBe(0);
    await page.keyboard.press("ArrowLeft");
    expect((await where(page)).index).toBe(0);
    await page.keyboard.press("End");
    expect((await where(page)).index).toBe(4);
    await page.keyboard.press("ArrowRight");
    expect((await where(page)).index).toBe(4);
    await page.keyboard.press("Home");
    expect((await where(page)).index).toBe(0);
    // The stop moved with focus: one 0 in the row, on the focused mark.
    await page.keyboard.press("End");
    expect(await page.locator("#agents-now > .light[tabindex='0']").evaluateAll((els) => els.map((e) => e === document.activeElement))).toEqual([true]);
  });

  test("Tab leaves the row, and coming back lands on the mark left", async ({ page }) => {
    await serveLive(page, NOW);
    await open(page);
    await expect(page.locator("#agents-now > .light")).toHaveCount(5);
    await page.locator("#agents-now > .light").first().focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Tab");
    expect((await where(page)).slot).not.toBe("agents-now");
    await page.keyboard.press("Shift+Tab");
    expect(await where(page)).toEqual({ slot: "agents-now", index: 3, of: 5 });
    // Forward again, away and back with Tab only from the row before.
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    expect((await where(page)).index).toBe(3);
  });

  test("a click on a mark makes it the row's stop", async ({ page }) => {
    await serveLive(page, NOW);
    await open(page);
    await expect(page.locator("#dots > .dot")).toHaveCount(9);
    await page.locator("#dots > .dot").nth(4).click();
    expect(await page.locator("#dots > .dot[tabindex='0']").evaluateAll((els) => els.map((e) => e === document.activeElement))).toEqual([true]);
    expect(await page.locator("#dots > .dot[tabindex='0']").count()).toBe(1);
  });

  test("the turns are one row: each rail and check mark in order, one stop", async ({ page }) => {
    await serveLive(page, NOW);
    await open(page);
    await expect(page.locator("#council-today > .turn")).toHaveCount(4);
    const order = await page.locator("#council-today .rail, #council-today .check-mark").evaluateAll((els) => els.map((e) => (e.classList.contains("rail") ? "rail" : e.getAttribute("data-check"))));
    expect(order).toEqual(["rail", "held", "rail", "sent back, then passed", "rail", "rail"]);
    await page.locator("#council-today .rail").first().focus();
    const seen: string[] = [];
    for (let i = 0; i < order.length - 1; i++) {
      await page.keyboard.press("ArrowRight");
      seen.push(await page.evaluate(() => (document.activeElement!.classList.contains("rail") ? "rail" : document.activeElement!.getAttribute("data-check")!)));
    }
    expect(seen).toEqual(order.slice(1));
  });

  test("an incident's link is reached by arrow, and Enter follows it", async ({ page }) => {
    await serveLive(page, NOW);
    await open(page);
    const link = page.locator("#incidents > a.cell").first();
    await expect(link).toHaveAttribute("tabindex", "-1");
    const href = (await link.getAttribute("href"))!;
    expect(href).toMatch(/^https:/);
    await page.locator("#incidents > .light").focus();
    // The light, then the open incident (first, no link), then the closed one with a postmortem.
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(link).toBeFocused();
    await page.route(`${href}**`, (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<!DOCTYPE html><title>postmortem</title>" }));
    await Promise.all([page.waitForURL(`${href}**`), page.keyboard.press("Enter")]);
    expect(page.url().startsWith(href)).toBe(true);
  });

  test("every mark keeps its role and accessible name, as on main before roving (golden)", async ({ page }) => {
    await serveLive(page, NOW);
    await open(page);
    await expect(page.locator("#agents-now > .light")).toHaveCount(5);
    const read = () =>
      page.evaluate((ids) => ids.flatMap((id) => [...document.querySelectorAll(`#${id} :is(.cell, .dot, .light, .nb, .rail, .check-mark)`)].map((m) => [id, m.getAttribute("role"), m.getAttribute("aria-label") ?? m.textContent])), SLOTS);
    const golden = JSON.parse(readFileSync(new URL("./live-names.golden.json", import.meta.url), "utf8"));
    expect(golden).toHaveLength(35);
    expect(await read()).toEqual(golden);
    // Moving about changes nothing.
    await page.locator("#lights > .light").first().focus();
    for (const key of ["ArrowRight", "End", "Home"]) await page.keyboard.press(key);
    expect(await read()).toEqual(golden);
  });

  test("a mark a screen hides loses the stop to the next shown one, and resizing settles it", async ({ page }) => {
    await serveLive(page, NOW);
    await open(page);
    await expect(page.locator("#agents-now > .light")).toHaveCount(5);
    // The figure is the first child, then each light and its card.
    await page.addStyleTag({ content: "@media (max-width: 500px) { #agents-now > :nth-child(-n+9) { display: none } }" });
    await page.setViewportSize({ width: 480, height: 800 });
    await expect(page.locator("#agents-now > .light").nth(0)).toBeHidden();
    // Marks the screen hides are skipped: after the resize settles, the stop is on the first shown mark (the 5th).
    const stop = () => page.locator("#agents-now > .light[tabindex='0']").evaluateAll((els) => els.map((e) => [...e.parentElement!.querySelectorAll(":scope > .light")].indexOf(e)));
    await expect.poll(stop).toEqual([4]);
    await page.setViewportSize({ width: 800, height: 800 });
    // Shown again, the stop stays where it was: still exactly one.
    await expect.poll(stop).toEqual([4]);
  });

  test("a feed that arrives late is settled when it arrives", async ({ page }) => {
    await serveLive(page, NOW);
    let release: () => void = () => undefined;
    const held = new Promise<void>((r) => (release = r));
    await page.route("**/live/v1/systems.json", async (route) => {
      await held;
      await route.fallback();
    });
    await open(page);
    await expect(page.locator("#dots > .dot")).toHaveCount(9);
    await expect(page.locator("#lights")).toBeHidden();
    release();
    await expect(page.locator("#lights > .light")).toHaveCount(6);
    expect(await page.locator("#lights [tabindex='0']").count()).toBe(1);
    expect(await page.locator("#dots [tabindex='0']").count()).toBe(1);
  });

  test("the line of days is one Tab stop, outside every roving row", async ({ page }) => {
    await serveLive(page, NOW);
    await open(page);
    await expect(page.locator("#agents-now > .light")).toHaveCount(5);
    expect(await page.locator("[data-row] .dl, .day-line [data-row]").count()).toBe(0);
    const link = page.getByRole("link", { name: /^Days, .* to .*: all the days/ });
    await expect(link).toHaveCount(1);
    expect(await link.evaluate((el) => (el as HTMLElement).tabIndex)).toBe(0);
    // The latest fourteen days on a phone, twenty-four from 36rem.
    const shown = () => page.locator(".dl-flags > *").evaluateAll((els) => els.filter((e) => getComputedStyle(e).display !== "none").length);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await shown()).toBe(14);
    await page.setViewportSize({ width: 1280, height: 800 });
    expect(await shown()).toBe(24);
    await link.focus();
    await expect(link).toBeFocused();
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });
});

test("the council word is a link to /council/ with the ring on focus, and the same quiet word otherwise", async ({ page }) => {
  const errors = watchErrors(page);
  await serveLive(page, NOW);
  await open(page);
  const link = page.locator('.band[data-band="council"] > a.band-word');
  await expect(link).toHaveCount(1);
  await expect(link).toHaveText("council");
  await expect(link).toHaveAttribute("href", "/council/");
  // Same type and colour as the other words.
  const look = (el: Element) => {
    const s = getComputedStyle(el);
    return [s.color, s.fontFamily, s.fontSize, s.textDecorationLine, s.letterSpacing];
  };
  expect(await link.evaluate(look)).toEqual(await page.locator('.band[data-band="today"] > .band-word').evaluate(look));
  // The link is the word, not the gutter or the row beside it.
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const [box, text] = await link.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(el);
      const t = range.getBoundingClientRect();
      return [{ w: r.width, h: r.height }, { w: t.width, h: t.height }];
    });
    expect(box.w, `${width}px: link ${box.w} wide, word ${text.w}`).toBeLessThanOrEqual(text.w + 40);
    expect(box.h).toBeLessThanOrEqual(text.h + 16);
  }
  await link.focus();
  const ring = await link.evaluate((el) => {
    const s = getComputedStyle(el);
    return [s.outlineStyle, s.outlineWidth, s.outlineColor, getComputedStyle(document.documentElement).getPropertyValue("--color-focus")];
  });
  expect(ring[0]).toBe("solid");
  expect(ring[1]).toBe("2px");
  // The header keeps its five items (Blog, Wiki, Notebooks, About, plus Learning where the window is built), and none is Council.
  // With LOOK=chart it has seven: Builds and Research join, in the same order (design/whole-site.md); the words are set in capitals by CSS.
  const items = (await page.locator(".site-nav ul a")[process.env["LOOK"] === "chart" ? "allTextContents" : "allInnerTexts"]()).map((t) => t.trim());
  expect(items).toEqual(process.env["LOOK"] === "chart" ? ["Journals", "Wiki", "Notebooks", "Learning", "Builds", "Research", "About"] : ["Journals", "Wiki", "Notebooks", "Learning", "About"]);
  expect(errors).toEqual([]);
});
