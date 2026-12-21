// Home's live slots in a real browser, under the production CSP: the
// snapshots fill them, and a house that is down (404s, HTML, truncated JSON,
// hung requests) leaves them empty without an error. The reader is in Tokyo
// and the clock is fixed, so New York's day is the one that counts.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { serveLive } from "./live-fixtures";

/** 09:10 on Dec 21 in New York (23:10 in Tokyo): his line's day. */
const NOW = new Date("2026-12-21T14:10:00Z");
const SLOTS = ["dots", "cards", "notebook", "council-today", "council-week", "council-month", "lights", "incidents"];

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
 *  says, and the notebook title. */
const strayText = (page: Page) =>
  page.evaluate(() => {
    const walker = document.createTreeWalker(document.querySelector("main")!, NodeFilter.SHOW_TEXT);
    const stray: string[] = [];
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      if (node.parentElement?.closest(".card, .vh, template, .skip, .turn > .rail .label, .turn .said, #notebook")) continue;
      if (node.textContent!.trim() !== "") stray.push(node.textContent!);
    }
    return stray;
  });

test("fills every slot from fixtures", async ({ page }) => {
  const errors = watchErrors(page);
  await serveLive(page, NOW);
  await open(page);
  for (const id of SLOTS) await expect(page.locator(`#${id}`)).toBeVisible();
  await expect(page.locator("#dots > .dot")).toHaveCount(9);
  await expect(page.locator("#dots > .dot[data-done]")).toHaveCount(3);
  await expect(page.locator("#cards > .cell")).toHaveCount(3);
  await expect(page.locator("#notebook > .nb")).toHaveText("nn.Linear by hand");
  await expect(page.locator("#council-today > .turn[data-voice=agent]")).toHaveCount(5);
  await expect(page.locator("#council-week > .cell")).toHaveCount(7);
  await expect(page.locator("#council-month > .cell")).toHaveCount(31);
  await expect(page.locator("#lights > .light")).toHaveCount(6);
  await expect(page.locator("#lights > svg.spark polyline")).toHaveCount(2);
  await expect(page.locator("#incidents > .light, #incidents > .cell")).toHaveCount(3);
  await expect(page.locator("#line")).toBeVisible();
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
      test.setTimeout(30_000);
      const errors = watchErrors(page);
      let asked = 0;
      await page.route("**/live/v1/*.json", (route) => {
        asked++;
        return handler(route);
      });
      await open(page);
      await expect.poll(() => asked).toBe(4);
      // Past the script's 5-second abort, so a hung fetch has given up.
      await page.waitForTimeout(name === "hung" ? 6_000 : 500);
      for (const id of SLOTS) {
        await expect(page.locator(`#${id}`)).toBeHidden();
        await expect(page.locator(`#${id} > *`)).toHaveCount(0);
      }
      await expect(page.locator("#line")).toBeVisible();
      await expect(page.locator(".day-grid")).toBeVisible();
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

test("no visible text appears outside cards and his line, before and after the script runs", async ({ browser, page }) => {
  const before = await browser.newContext({ javaScriptEnabled: false, timezoneId: "Asia/Tokyo" });
  const still = await before.newPage();
  await still.goto("/");
  await expect(still.locator("#line")).toBeVisible();
  expect(await strayText(still)).toEqual([]);
  await before.close();

  await serveLive(page, NOW);
  await open(page);
  await expect(page.locator("#incidents")).toBeVisible();
  await expect(page.locator("#council-today")).toBeVisible();
  await expect(page.locator("#notebook")).toBeVisible();
  expect(await strayText(page)).toEqual([]);
});

// a11y.spec.ts runs at the real time, when most fixture readings are stale;
// this checks the fresh drawing too.
for (const colorScheme of ["light", "dark"] as const) {
  test(`${colorScheme} scheme: no axe violations with every slot fresh`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await serveLive(page, NOW);
    await open(page);
    await expect(page.locator("#incidents")).toBeVisible();
    await expect(page.locator("#council-today")).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations).toEqual([]);
  });
}
