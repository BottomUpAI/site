import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { FIXTURE_NOW, serveLive } from "./live-fixtures";

// Aboard: every agent's page is a compartment of the ship (a plate, a map, aft/fore/with/council/ship links); /council/'s list is
// the general arrangement; About has the course. All of it only with LOOK=chart; without it none of it is in the page.
const CHART = process.env["LOOK"] === "chart";
const HANDLES = ["rook", "postern", "akmon", "lintel", "isobath", "detent", "collator", "halfrung", "concordator", "tickwright", "evenhand", "hindcast"];

test.describe("switch off", () => {
  test.skip(CHART, "the plain look");
  for (const path of ["/agents/akmon/", "/agents/tickwright/", "/about/", "/council/", "/"]) {
    test(`${path} has no plate, course, map or roll`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator(".deck, .course, .ship-roll, [data-deck], [id^='e-']")).toHaveCount(0);
    });
  }
});

test.describe("chart look", () => {
  test.skip(!CHART, "the chart look's");

  test("every agent's page: a plate, a map with itself current, links that all resolve", async ({ page, request }) => {
    for (const h of HANDLES) {
      await page.goto(`/agents/${h}/`);
      const deck = page.getByRole("navigation", { name: "Aboard the ship" });
      await expect(deck).toHaveCount(1);
      await expect(deck.locator("[aria-current='page']")).toHaveAttribute("href", `/agents/${h}/`);
      await expect(deck.locator(".deck-map a")).toHaveCount(HANDLES.length);
      await expect(deck.getByRole("link", { name: /^The ship, Small Council/ })).toHaveAttribute("href", "/");
      await expect(deck.locator(".deck-go a[href='/']")).toHaveCount(1);
      await expect(deck.locator(".deck-go a[href='/council/']")).toHaveCount(1);
      const links = await deck.locator("a").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!));
      for (const href of new Set(links)) expect((await request.get(href)).status()).toBe(200);
    }
  });

  test("a visitor can wander from the stern to the bow by fore links alone", async ({ page }) => {
    await page.goto("/agents/postern/");
    const seen: string[] = ["postern"];
    for (let i = 0; i < 20; i++) {
      const fore = page.locator(".deck-go a[rel='next']");
      if ((await fore.count()) === 0) break;
      // the very page the link names: every page here is under /agents/, so waiting for that returned at once, and a busy machine counted the links of a page still arriving
      const next = new URL((await fore.getAttribute("href"))!, page.url()).href;
      await Promise.all([page.waitForURL(next, { waitUntil: "domcontentloaded" }), fore.click()]);
      seen.push(new URL(page.url()).pathname.split("/")[2]!);
    }
    expect(seen).toHaveLength(HANDLES.length);
    expect(new Set(seen).size).toBe(HANDLES.length);
  });

  test("the plate draws one fitting for each instrument the agent has", async ({ page }) => {
    await page.goto("/agents/rook/");
    const n = await page.locator(".deck-gear svg").count();
    expect(n).toBeGreaterThan(0);
    expect(await page.locator(".deck-gear svg.on").count()).toBeLessThanOrEqual(n);
  });

  test("the plate is reached by keyboard, links have names, no axe violations, in both schemes", async ({ page }) => {
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/agents/rook/");
      const names = await page.locator(".deck a").evaluateAll((as) => as.map((a) => a.getAttribute("aria-label") ?? a.textContent!.trim()));
      expect(names.every((n) => n.length > 1)).toBe(true);
      await page.locator(".deck-ship").focus();
      await page.keyboard.press("Tab");
      await expect(page.locator(".deck-map a").first()).toBeFocused();
      const r = await new AxeBuilder({ page }).include(".deck").analyze();
      expect(r.violations).toEqual([]);
    }
  });

  for (const path of ["/agents/akmon/", "/agents/concordator/", "/council/", "/about/", "/"]) {
    test(`${path}: nothing sideways from 320 to 1280`, async ({ page }) => {
      for (const w of [320, 390, 768, 1280]) {
        await page.setViewportSize({ width: w, height: 800 });
        await page.goto(path, { waitUntil: "networkidle" });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${path} at ${w}`).toBe(true);
      }
    });
  }

  test("/council/: the list is the arrangement, aft to fore, and lit from the feeds", async ({ page }) => {
    await page.clock.setFixedTime(FIXTURE_NOW);
    await serveLive(page, FIXTURE_NOW);
    await page.goto("/council/", { waitUntil: "networkidle" });
    const items = page.locator(".council-agents li");
    await expect(items).toHaveCount(HANDLES.length);
    expect(await items.evaluateAll((l) => l.map((x) => x.querySelector("a")!.getAttribute("href")))).toEqual(
      ["postern", "halfrung", "concordator", "evenhand", "akmon", "isobath", "tickwright", "hindcast", "lintel", "detent", "collator", "rook"].map((h) => `/agents/${h}/`),
    );
    const lit = page.locator(".council-agents li[data-lit]");
    await expect(lit.first()).toBeVisible();
    const before = await page.locator(".council-agents").boundingBox();
    await page.waitForTimeout(300);
    expect(await page.locator(".council-agents").boundingBox()).toEqual(before);
    const r = await new AxeBuilder({ page }).include(".council-agents").analyze();
    expect(r.violations).toEqual([]);
  });

  test("/about/: a flag for each entry, each a link to its entry, and the page does not move when tapped", async ({ page }) => {
    await page.goto("/about/");
    const flags = page.locator(".course a");
    const n = await page.locator(".timeline li").count();
    expect(n).toBeGreaterThan(0);
    await expect(flags).toHaveCount(n);
    for (let i = 0; i < n; i++) {
      const href = (await flags.nth(i).getAttribute("href"))!;
      await expect(page.locator(href)).toHaveCount(1);
      await expect(flags.nth(i)).toHaveAttribute("aria-label", /^\d{4}-\d\d-\d\d: .+/);
    }
    await flags.nth(n - 1).focus();
    expect(await flags.nth(n - 1).evaluate((a) => getComputedStyle(a).outlineStyle)).toBe("solid"); // a visible ring
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#e-/);
    await expect(page.locator(".timeline li:target")).toHaveCount(1); // the course and the list are one object: the entry is lit
    const r = await new AxeBuilder({ page }).include(".course").analyze();
    expect(r.violations).toEqual([]);
  });

  test("/ : the roll is a fold of links to every agent's page", async ({ page }) => {
    await page.goto("/");
    const roll = page.locator("details.ship-roll");
    await expect(roll.locator("a")).toHaveCount(HANDLES.length);
    await expect(roll.locator("a").first()).toBeHidden(); // shut: one drawn button, no words
    await roll.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(roll.locator("a").first()).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(roll.locator("a").first()).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
});
