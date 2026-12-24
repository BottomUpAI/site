// Hover and focus cards meet WCAG 1.4.13 (Level AA, "Content on Hover or
// Focus"): dismissible (Escape closes the open card and focus stays where it
// is), hoverable (the pointer may move onto the card, which then stays) and
// persistent (until the pointer leaves the mark and the card, focus leaves, or
// Escape). One table drives home's live marks, the timeline's dots and the
// council page's marks.
import { expect, type Locator, type Page, test } from "@playwright/test";
import { councilSnapshots, FIXTURE_NOW, serveCouncil, serveLive } from "./live-fixtures";

type Target = { name: string; path: string; mark: string; /** a link: a tap follows it, so the touch test skips it */ link?: boolean; /** as tall as a chart, so on a window barely taller than the mark a card has no room above or below it */ tall?: boolean };
const TARGETS: Target[] = [
  { name: "home dot", path: "/", mark: "#dots > .dot" },
  { name: "home count cell", path: "/", mark: "#cards > .cell" },
  { name: "home light", path: "/", mark: "#lights > .light" },
  { name: "home notebook", path: "/", mark: "#notebook > .nb" },
  { name: "home hour cell", path: "/", mark: "#agents-hours > .cell" },
  { name: "home light (a lamp of the figure)", path: "/", mark: "#agents-now > .light" },
  { name: "home incident line", path: "/", mark: "#incidents > span.cell" },
  { name: "home council turn", path: "/", mark: "#council-today > .turn[data-voice=agent] > .rail" },
  { name: "timeline dot", path: "/timeline/", mark: ".dot:not(a)" },
  { name: "timeline link dot", path: "/timeline/", mark: "a.dot", link: true },
  { name: "council turn mark", path: "/council/", mark: "#c-lanes .tm" },
  { name: "council window (an hour of the hall)", path: "/council/", mark: "#c-hall .hc", tall: true },
  { name: "council flow day", path: "/council/", mark: "#c-flow .fc", tall: true },
];

test.use({ timezoneId: "Asia/Tokyo" });

async function open(page: Page, path: string): Promise<void> {
  await page.clock.setFixedTime(FIXTURE_NOW);
  if (path === "/council/") await serveCouncil(page, FIXTURE_NOW, councilSnapshots(FIXTURE_NOW));
  else await serveLive(page, FIXTURE_NOW);
  await page.goto(path, { waitUntil: "networkidle" });
  if (path === "/council/") await expect(page.locator("#c-now")).toBeVisible();
  if (path === "/") await expect(page.locator("#agents-hours > .cell").first()).toBeVisible();
}

const cardOf = async (page: Page, mark: Locator) => page.locator(`[id="${await mark.getAttribute("aria-describedby")}"]`);

/** Every mark's accessible name and its card's text: Escape and hover must not change them. */
const names = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("[aria-describedby]")].map((m) => [m.getAttribute("aria-label"), m.getAttribute("aria-describedby"), document.getElementById(m.getAttribute("aria-describedby")!)?.textContent]),
  );

type Box = { x: number; y: number; width: number; height: number };
const apart = (a: Box, b: Box) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;

/** Scrolls the mark to the middle of the window, so its card is on screen. */
const centered = (mark: Locator) => mark.evaluate((el) => el.scrollIntoView({ block: "center" }));

/** Moves the pointer from the mark onto the card, straight down through the gap. */
async function ontoCard(page: Page, mark: Locator, card: Locator): Promise<void> {
  const m = (await mark.boundingBox())!;
  const c = (await card.boundingBox())!;
  // Straight down through the gap, at an x that is on both: a long bar and a
  // narrow card share only the card's width.
  const left = Math.max(m.x, c.x) + 4;
  const right = Math.min(m.x + m.width, c.x + c.width) - 4;
  const x = left <= right ? (left + right) / 2 : Math.min(Math.max(m.x + m.width / 2, c.x + 4), c.x + c.width - 4);
  await page.mouse.move(x, m.y + m.height / 2);
  await page.mouse.move(x, c.y + Math.min(12, c.height / 2), { steps: 12 });
}

for (const t of TARGETS) {
  test.describe(t.name, () => {
    test.beforeEach(async ({ page }) => open(page, t.path));

    test("(a) the pointer may move onto the card, which stays", async ({ page }) => {
      const mark = page.locator(`${t.mark}:visible`).first();
      const card = await cardOf(page, mark);
      await centered(mark);
      await mark.hover();
      await expect(card).toBeVisible();
      await ontoCard(page, mark, card);
      await expect(card).toBeVisible();
      await page.waitForTimeout(300);
      await expect(card).toBeVisible();
      expect(await card.evaluate((el) => getComputedStyle(el).pointerEvents)).not.toBe("none");
    });

    test("(c) it stays until the pointer leaves both mark and card", async ({ page }) => {
      const mark = page.locator(`${t.mark}:visible`).first();
      const card = await cardOf(page, mark);
      await centered(mark);
      await mark.hover();
      await ontoCard(page, mark, card);
      await expect(card).toBeVisible();
      await page.mouse.move(2, 2, { steps: 4 });
      await expect(card).toBeHidden();
      await mark.hover();
      await expect(card).toBeVisible();
      await page.mouse.move(2, 2, { steps: 4 });
      await expect(card).toBeHidden();
    });

    test("(b) Escape closes a focused mark's card and focus stays", async ({ page }) => {
      const mark = page.locator(`${t.mark}:visible`).first();
      const card = await cardOf(page, mark);
      await page.keyboard.press("Tab");
      await mark.focus();
      await expect(card).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(card).toBeHidden();
      expect(await mark.evaluate((el) => el === document.activeElement)).toBe(true);
    });

    test("(b) Escape closes a hovered card too; moving off and back opens it again", async ({ page }) => {
      const mark = page.locator(`${t.mark}:visible`).first();
      const card = await cardOf(page, mark);
      await mark.hover();
      await expect(card).toBeVisible();
      const before = await names(page);
      await page.keyboard.press("Escape");
      await expect(card).toBeHidden();
      expect(await names(page)).toEqual(before);
      await page.mouse.move(2, 2, { steps: 4 });
      await mark.hover();
      await expect(card).toBeVisible();
    });

    test("(e) the card never covers its mark", async ({ page }) => {
      const mark = page.locator(`${t.mark}:visible`).first();
      const card = await cardOf(page, mark);
      await mark.hover();
      await expect(card).toBeVisible();
      const m = (await mark.boundingBox())!;
      const c = (await card.boundingBox())!;
      expect(apart(m, c), `mark ${JSON.stringify(m)} card ${JSON.stringify(c)}`).toBe(true);
    });

      // Centred, not at the top: a page long enough to scroll a mark to the very top (home has a band below the council since the builds band) leaves no room above a short window for the card.
    test("(e) near the foot of the window the card goes above its mark, on screen and apart", async ({ page }) => {
      test.skip(t.tall === true, "a chart-tall mark leaves no room above it in a window this short; the page scrolls");
      const mark = page.locator(`${t.mark}:visible`).first();
      const card = await cardOf(page, mark);
      // Centred, not at the top: a page long enough to scroll its mark to the very top (the chart room's foot adds length) leaves no room above it to test.
      await mark.evaluate((el) => el.scrollIntoView({ block: "center" }));
      const m0 = (await mark.boundingBox())!;
      await page.setViewportSize({ width: 1280, height: Math.max(240, Math.ceil(m0.y + m0.height + 12)) });
      await mark.hover();
      await expect(card).toBeVisible();
      const m = (await mark.boundingBox())!;
      const c = (await card.boundingBox())!;
      const view = page.viewportSize()!.height;
      expect(c.y, "inside the window at the top").toBeGreaterThanOrEqual(0);
      expect(c.y + c.height, "inside the window at the foot").toBeLessThanOrEqual(view);
      expect(apart(m, c), "apart from the mark").toBe(true);
    });
  });
}

test.describe("touch", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  for (const t of TARGETS.filter((x) => !x.link)) {
    test(`(d) ${t.name}: a tap opens, a second tap elsewhere closes`, async ({ page }) => {
      await open(page, t.path);
      const mark = page.locator(`${t.mark}:visible`).first();
      const card = await cardOf(page, mark);
      await mark.scrollIntoViewIfNeeded();
      await mark.tap();
      await expect(card).toBeVisible();
      // A bare spot in the page: whatever is at that point is main, body or the root.
      const spot = await page.evaluate(() => {
        for (let y = innerHeight - 4; y > 4; y -= 8)
          for (let x = 4; x < innerWidth; x += 8) {
            const el = document.elementFromPoint(x, y);
            if (el === document.body || el === document.documentElement || el?.tagName === "MAIN") return { x, y };
          }
        return undefined;
      });
      expect(spot).toBeDefined();
      await page.touchscreen.tap(spot!.x, spot!.y);
      await expect(card).toBeHidden();
    });
  }
});

test("(f) hovering, focusing and Escape change no name and no card text", async ({ page }) => {
  await open(page, "/");
  const before = await names(page);
  expect(before.length).toBeGreaterThan(50);
  await page.locator("#dots > .dot").first().hover();
  await page.keyboard.press("Escape");
  await page.locator("#lights > .light").first().focus();
  await page.keyboard.press("Escape");
  expect(await names(page)).toEqual(before);
});

// A day's label in the grid of days and the council check mark's card have no
// card element: theirs is a pseudo-element of the mark, hanging flush under it.
// These read its computed style and work out its box.
const pseudo = (mark: Locator, prop: string) => mark.evaluate((el, prop) => getComputedStyle(el, "::after").getPropertyValue(prop), prop);

/** The pseudo-element's box in the window: the mark's rect, the --card-left shift, and the computed size. */
const labelBox = (mark: Locator): Promise<Box> =>
  mark.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const label = getComputedStyle(el, "::after");
    const [width, height] = [parseFloat(label.width), parseFloat(label.height)];
    const x = r.left + parseFloat((el as HTMLElement).style.getPropertyValue("--card-left") || "0");
    const y = el.hasAttribute("data-above") ? r.top - height : r.bottom;
    return { x, y, width, height };
  });

const LABELS = [
  { name: "a day's label in the grid of days", mark: "a.day-sq", path: "/" },
  { name: "a check mark's card", mark: "#council-today .check-mark", path: "/" },
];

for (const t of LABELS) {
  test.describe(t.name, () => {
    test.beforeEach(async ({ page }) => open(page, t.path));

    test("(a) (c) the pointer goes from the mark onto its card, which stays until it leaves both", async ({ page }) => {
      const mark = page.locator(t.mark).first();
      await centered(mark);
      await mark.hover();
      expect(await pseudo(mark, "display")).toBe("block");
      expect(await pseudo(mark, "pointer-events")).not.toBe("none");
      const m = (await mark.boundingBox())!;
      const l = await labelBox(mark);
      // Straight down to a point inside the card, through the strip between.
      await page.mouse.move(Math.min(m.x + 4, l.x + l.width - 2), l.y + 4, { steps: 8 });
      expect(await mark.evaluate((el) => el.matches(":hover"))).toBe(true);
      expect(await pseudo(mark, "display")).toBe("block");
      await page.mouse.move(2, 2, { steps: 4 });
      expect(await pseudo(mark, "display")).not.toBe("block");
    });

    test("(b) Escape closes it and focus stays", async ({ page }) => {
      const mark = page.locator(t.mark).first();
      await mark.focus();
      expect(await pseudo(mark, "display")).toBe("block");
      await page.keyboard.press("Escape");
      expect(await pseudo(mark, "display")).not.toBe("block");
      expect(await mark.evaluate((el) => el === document.activeElement)).toBe(true);
    });

    test("(e) the card's box and the mark's box do not intersect", async ({ page }) => {
      const mark = page.locator(t.mark).first();
      await centered(mark);
      await mark.hover();
      const m = (await mark.boundingBox())!;
      const l = await labelBox(mark);
      expect(l.width).toBeGreaterThan(0);
      expect(apart(m, l), `mark ${JSON.stringify(m)} card ${JSON.stringify(l)}`).toBe(true);
    });

    test("(e) near the foot of the window it is above the mark, on screen and apart", async ({ page }) => {
      const mark = page.locator(t.mark).first();
      await mark.evaluate((el) => el.scrollIntoView({ block: "start" }));
      const m0 = (await mark.boundingBox())!;
      await page.setViewportSize({ width: 1280, height: Math.max(240, Math.ceil(m0.y + m0.height + 8)) });
      await mark.hover();
      const m = (await mark.boundingBox())!;
      const l = await labelBox(mark);
      expect(l.y).toBeGreaterThanOrEqual(0);
      expect(l.y + l.height).toBeLessThanOrEqual(page.viewportSize()!.height);
      expect(apart(m, l)).toBe(true);
    });

    test.describe("at 390 px", () => {
      test.use({ viewport: { width: 390, height: 844 } });
      test("the rightmost mark keeps its card inside the window", async ({ page }) => {
        const marks = page.locator(t.mark);
        const n = await marks.count();
        let right = 0;
        let at = 0;
        for (let i = 0; i < n; i++) {
          const x = await marks.nth(i).evaluate((el) => el.getBoundingClientRect().right);
          if (x > right) [right, at] = [x, i];
        }
        const mark = marks.nth(at);
        await centered(mark);
        await mark.hover();
        const l = await labelBox(mark);
        expect(l.x).toBeGreaterThanOrEqual(0);
        expect(l.x + l.width).toBeLessThanOrEqual(390);
      });
    });
  });
}

test("without the script, the day's label is at the foot of the window and inside it, as before", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto("/");
  const sq = page.locator("a.day-sq").last();
  await sq.focus();
  expect(await pseudo(sq, "position")).toBe("fixed");
  const w = parseFloat(await pseudo(sq, "width"));
  expect(w).toBeLessThanOrEqual(390);
  await context.close();
});

// About's entries are speaker turns made from Markdown and data: their cards
// open on hover and focus, and Escape closes them. (A turn's card hangs from
// the turn's top, so the pointer goes to the top of a tall rail.)
test("About: a turn's card opens on hover and focus, and Escape closes it", async ({ page }) => {
  await page.goto("/about/", { waitUntil: "networkidle" });
  const rail = page.locator(".turn > .rail").first();
  const card = page.locator(`[id="${await rail.getAttribute("aria-describedby")}"]`);
  await rail.scrollIntoViewIfNeeded();
  await rail.hover({ position: { x: 8, y: 8 } });
  await expect(card).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(card).toBeHidden();
  await page.mouse.move(2, 2);
  await rail.focus();
  await expect(card).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(card).toBeHidden();
  expect(await rail.evaluate((el) => el === document.activeElement)).toBe(true);
});
