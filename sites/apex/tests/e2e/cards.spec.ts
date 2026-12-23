// Hover and focus cards meet WCAG 1.4.13 (Level AA, "Content on Hover or
// Focus"): dismissible (Escape closes the open card and focus stays where it
// is), hoverable (the pointer may move onto the card, which then stays) and
// persistent (until the pointer leaves the mark and the card, focus leaves, or
// Escape). One table drives home's live marks and the timeline's dots; the
// council page adds its own rows when it reuses the module.
import { expect, type Locator, type Page, test } from "@playwright/test";
import { FIXTURE_NOW, serveLive } from "./live-fixtures";

type Target = { name: string; path: string; mark: string; /** a link: a tap follows it, so the touch test skips it */ link?: boolean };
const TARGETS: Target[] = [
  { name: "home dot", path: "/", mark: "#dots > .dot" },
  { name: "home count cell", path: "/", mark: "#cards > .cell" },
  { name: "home light", path: "/", mark: "#lights > .light" },
  { name: "home notebook", path: "/", mark: "#notebook > .nb" },
  { name: "home hour cell", path: "/", mark: "#agents-hours > .cell" },
  { name: "home day cell", path: "/", mark: "#agents-days > .cell" },
  { name: "home month cell (a row that wraps)", path: "/", mark: "#council-month > .cell" },
  { name: "home council turn", path: "/", mark: "#council-today > .turn[data-voice=agent] > .rail" },
  { name: "timeline dot", path: "/timeline/", mark: ".dot:not(a)" },
  { name: "timeline link dot", path: "/timeline/", mark: "a.dot", link: true },
];

test.use({ timezoneId: "Asia/Tokyo" });

async function open(page: Page, path: string): Promise<void> {
  await page.clock.setFixedTime(FIXTURE_NOW);
  await serveLive(page, FIXTURE_NOW);
  await page.goto(path, { waitUntil: "networkidle" });
  if (path === "/") await expect(page.locator("#council-month > .cell").first()).toBeVisible();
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
  const x = Math.min(Math.max(m.x + m.width / 2, c.x + 4), c.x + c.width - 4);
  await page.mouse.move(m.x + m.width / 2, m.y + m.height / 2);
  await page.mouse.move(x, c.y + Math.min(12, c.height / 2), { steps: 12 });
}

for (const t of TARGETS) {
  test.describe(t.name, () => {
    test.beforeEach(async ({ page }) => open(page, t.path));

    test("(a) the pointer may move onto the card, which stays", async ({ page }) => {
      const mark = page.locator(t.mark).first();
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
      const mark = page.locator(t.mark).first();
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
      const mark = page.locator(t.mark).first();
      const card = await cardOf(page, mark);
      await page.keyboard.press("Tab");
      await mark.focus();
      await expect(card).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(card).toBeHidden();
      expect(await mark.evaluate((el) => el === document.activeElement)).toBe(true);
    });

    test("(b) Escape closes a hovered card too; moving off and back opens it again", async ({ page }) => {
      const mark = page.locator(t.mark).first();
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
      const mark = page.locator(t.mark).first();
      const card = await cardOf(page, mark);
      await mark.hover();
      await expect(card).toBeVisible();
      const m = (await mark.boundingBox())!;
      const c = (await card.boundingBox())!;
      expect(apart(m, c), `mark ${JSON.stringify(m)} card ${JSON.stringify(c)}`).toBe(true);
    });

    test("(e) near the foot of the window the card goes above its mark, on screen and apart", async ({ page }) => {
      const mark = page.locator(t.mark).first();
      const card = await cardOf(page, mark);
      await mark.evaluate((el) => el.scrollIntoView({ block: "start" }));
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
      const mark = page.locator(t.mark).first();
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

// The grid of days' label and the council check mark have no card element:
// theirs is a pseudo-element of the mark, so these read its computed style.
const pseudo = (mark: Locator, prop: string) => mark.evaluate((el, prop) => getComputedStyle(el, "::after").getPropertyValue(prop), prop);

test.describe("a day's label in the grid of days", () => {
  test.beforeEach(async ({ page }) => open(page, "/"));

  test("(a) (c) the pointer goes from the square onto its label, which stays until it leaves both", async ({ page }) => {
    const sq = page.locator("a.day-sq").first();
    await centered(sq);
    await sq.hover();
    expect(await pseudo(sq, "display")).toBe("block");
    expect(await pseudo(sq, "pointer-events")).not.toBe("none");
    const m = (await sq.boundingBox())!;
    await page.mouse.move(m.x + 4, m.y + m.height + 8, { steps: 6 });
    expect(await sq.evaluate((el) => el.matches(":hover"))).toBe(true);
    expect(await pseudo(sq, "display")).toBe("block");
    await page.mouse.move(2, 2, { steps: 4 });
    expect(await pseudo(sq, "display")).not.toBe("block");
  });

  test("(b) Escape closes it and focus stays", async ({ page }) => {
    const sq = page.locator("a.day-sq").first();
    await sq.focus();
    expect(await pseudo(sq, "display")).toBe("block");
    await page.keyboard.press("Escape");
    expect(await pseudo(sq, "display")).not.toBe("block");
    expect(await sq.evaluate((el) => el === document.activeElement)).toBe(true);
  });

  test("(e) it starts at the square's lower edge and never covers the square", async ({ page }) => {
    const sq = page.locator("a.day-sq").first();
    await centered(sq);
    await sq.hover();
    expect(await pseudo(sq, "top")).toBe(`${(await sq.boundingBox())!.height}px`);
    expect(await sq.evaluate((el) => { const r = el.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el; })).toBe(true);
  });

  test.describe("at 390 px", () => {
    test.use({ viewport: { width: 390, height: 844 } });
    test("a square at the right edge keeps its label inside the window", async ({ page }) => {
      const squares = page.locator("a.day-sq");
      const n = await squares.count();
      let right = 0;
      let at = 0;
      for (let i = 0; i < n; i++) {
        const x = await squares.nth(i).evaluate((el) => el.getBoundingClientRect().right);
        if (x > right) [right, at] = [x, i];
      }
      const sq = squares.nth(at);
      await centered(sq);
      await sq.hover();
      const box = await sq.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const w = parseFloat(getComputedStyle(el, "::after").width);
        const shift = parseFloat(el.style.getPropertyValue("--card-left") || "0");
        return { left: r.left + shift, right: r.left + shift + w, vw: document.documentElement.clientWidth };
      });
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(box.vw);
    });
  });
});

test("(b) Escape closes a check mark's card, and focus stays", async ({ page }) => {
  await open(page, "/");
  const mark = page.locator("#council-today .check-mark").first();
  await mark.focus();
  expect(await pseudo(mark, "display")).toBe("block");
  await page.keyboard.press("Escape");
  expect(await pseudo(mark, "display")).not.toBe("block");
  expect(await mark.evaluate((el) => el === document.activeElement)).toBe(true);
});
