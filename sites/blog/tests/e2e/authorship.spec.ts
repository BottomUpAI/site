// The look of authorship on the fixture post that uses every tag: a rail per
// speaker turn in the voice's color, quiet labels, and a card with the source
// on hover or focus (tap, on a phone).
import { contrast } from "@bottomuplabs/ui/contrast";
import { expect, type Page, test } from "@playwright/test";

const VOICES = "/2025/12/30/voices/";
const turn = (page: Page, voice: string, nth = 0) => page.locator(`.prose > .turn[data-voice="${voice}"]`).nth(nth);

/** "rgb(18, 137, 90)" or "#12895a" as #rrggbb. */
const hex = (color: string): string => {
  const trimmed = color.trim().toLowerCase();
  if (trimmed.startsWith("#")) return trimmed;
  const parts = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(trimmed);
  if (!parts) throw new Error(`not a color: ${color}`);
  return `#${parts.slice(1, 4).map((part) => Number(part).toString(16).padStart(2, "0")).join("")}`;
};
/** The fixture post, with its fonts in, so nothing moves under the pointer. */
const open = async (page: Page) => {
  await page.goto(VOICES, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
};
const token = (page: Page, name: string) => page.evaluate((name) => getComputedStyle(document.documentElement).getPropertyValue(name), name);

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} scheme`, () => {
    test.use({ colorScheme });

    test("rail colors by voice", async ({ page }) => {
      await open(page);
      for (const voice of ["me", "agent", "human"]) {
        const rail = turn(page, voice).locator(":scope > .rail");
        const color = await rail.evaluate((element) => getComputedStyle(element).borderRightColor);
        expect(hex(color), voice).toBe(hex(await token(page, `--color-voice-${voice}`)));
      }
    });

    test("voice colors pass contrast in both schemes", async ({ page }) => {
      await open(page);
      const bg = hex(await token(page, "--color-bg"));
      const me = turn(page, "me").locator(":scope > .rail");
      expect(contrast(hex(await me.evaluate((element) => getComputedStyle(element).borderRightColor)), bg)).toBeGreaterThanOrEqual(3);
      for (const voice of ["me", "agent", "human"]) {
        const label = turn(page, voice).locator(":scope > .rail .label");
        const color = hex(await label.evaluate((element) => getComputedStyle(element).color));
        expect(contrast(color, bg), `${voice} label ${color} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    });
  });
}

test("label hidden on data-continues until hover", async ({ page }) => {
  await open(page);
  const continues = page.locator(".prose > .turn[data-continues]");
  await expect(continues).toHaveCount(1);
  const label = continues.locator(":scope > .rail .label");
  await expect(label).toHaveCSS("opacity", "0");
  // The first turn of the run shows its label.
  await expect(page.locator(".prose > .turn:not([data-continues]) > .rail .label").first()).toHaveCSS("opacity", "1");
  await continues.locator(":scope > .rail").hover();
  await expect(label).toHaveCSS("opacity", "1");
});

test("card shows on hover", async ({ page }) => {
  await open(page);
  const agent = turn(page, "agent");
  const card = agent.locator(":scope > .card");
  await expect(card).toBeHidden();
  await agent.locator(":scope > .rail").hover();
  await expect(card).toBeVisible();
  await expect(card).toHaveText("Claude · claude-opus-5-5 · a fixture conversation · 2026-12-21");
  await page.mouse.move(0, 0);
  await expect(card).toBeHidden();
});

test("card shows on focus", async ({ page }) => {
  await open(page);
  const human = turn(page, "human");
  const card = human.locator(":scope > .card");
  await expect(card).toBeHidden();
  await human.locator(":scope > .rail").focus();
  await expect(card).toBeVisible();
  await expect(card).toHaveText("Mike · a fixture chat");
});

test("an inline quote's card shows on hover and focus", async ({ page }) => {
  await open(page);
  const quote = page.locator("q.said-inline");
  const card = quote.locator("xpath=following-sibling::span[1]");
  await expect(card).toHaveClass("card");
  await expect(card).toBeHidden();
  // Over its words: Playwright's default point is the middle of the first box,
  // which here is the opening quotation mark, and that hit-tests as the paragraph.
  const box = (await quote.boundingBox())!;
  await quote.hover({ position: { x: box.width / 2, y: box.height / 2 } });
  await expect(card).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(card).toBeHidden();
  await quote.focus();
  await expect(card).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

  test("the label sits above the turn and a tap shows the card on screen", async ({ page }) => {
    await open(page);
    const agent = turn(page, "agent");
    const label = await agent.locator(":scope > .rail .label").boundingBox();
    const said = await agent.locator(":scope > .said").boundingBox();
    expect(label!.y + label!.height).toBeLessThanOrEqual(said!.y + 1);
    await agent.locator(":scope > .rail").tap();
    const card = agent.locator(":scope > .card");
    await expect(card).toBeVisible();
    const box = (await card.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
  });
});

test("printed, cards are hidden and labels are plain text", async ({ page }) => {
  await page.emulateMedia({ media: "print" });
  await open(page);
  await expect(page.locator(".prose .card").first()).toBeHidden();
  await turn(page, "agent").locator(":scope > .rail").focus();
  await expect(turn(page, "agent").locator(":scope > .card")).toBeHidden();
  await expect(turn(page, "human").locator(":scope > .rail .label")).toBeVisible();
});

// WCAG 1.4.13: a card is dismissible (Escape, focus stays), hoverable (the
// pointer may go onto it) and persistent, and never covers its own mark.
test.describe("cards: dismiss, hover, persist", () => {
  const apart = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
    a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;

  test("Escape closes a turn's card and focus stays on the rail", async ({ page }) => {
    await open(page);
    const human = turn(page, "human");
    const rail = human.locator(":scope > .rail");
    const card = human.locator(":scope > .card");
    await rail.focus();
    await expect(card).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(card).toBeHidden();
    expect(await rail.evaluate((el) => el === document.activeElement)).toBe(true);
  });

  test("Escape closes a hovered turn's card; moving off and back opens it again", async ({ page }) => {
    await open(page);
    const agent = turn(page, "agent");
    const card = agent.locator(":scope > .card");
    await agent.locator(":scope > .rail").hover();
    await expect(card).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(card).toBeHidden();
    await page.mouse.move(0, 0);
    await agent.locator(":scope > .rail").hover();
    await expect(card).toBeVisible();
  });

  test("the pointer may move onto a turn's card, which stays until it leaves both", async ({ page }) => {
    await open(page);
    const agent = turn(page, "agent");
    const rail = agent.locator(":scope > .rail");
    const card = agent.locator(":scope > .card");
    await rail.hover();
    await expect(card).toBeVisible();
    const r = (await rail.boundingBox())!;
    const c = (await card.boundingBox())!;
    expect(apart(r, c), `rail ${JSON.stringify(r)} card ${JSON.stringify(c)}`).toBe(true);
    await page.mouse.move(c.x + 8, c.y + Math.min(10, c.height / 2), { steps: 12 });
    await page.waitForTimeout(300);
    await expect(card).toBeVisible();
    await page.mouse.move(0, 0, { steps: 4 });
    await expect(card).toBeHidden();
  });

  test("Escape closes an inline quote's card and focus stays", async ({ page }) => {
    await open(page);
    const quote = page.locator("q.said-inline");
    const card = quote.locator("xpath=following-sibling::span[1]");
    await quote.focus();
    await expect(card).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(card).toBeHidden();
    expect(await quote.evaluate((el) => el === document.activeElement)).toBe(true);
  });

  test("the pointer may move from an inline quote onto its card", async ({ page }) => {
    await open(page);
    const quote = page.locator("q.said-inline");
    const card = quote.locator("xpath=following-sibling::span[1]");
    const box = (await quote.boundingBox())!;
    await quote.hover({ position: { x: box.width / 2, y: box.height / 2 } });
    await expect(card).toBeVisible();
    const c = (await card.boundingBox())!;
    await page.mouse.move(Math.min(box.x + box.width / 2, c.x + c.width - 4), c.y + 6, { steps: 12 });
    await page.waitForTimeout(300);
    await expect(card).toBeVisible();
  });

  test("a tap opens a turn's card and a second tap elsewhere closes it", async ({ browser }) => {
    const context = await browser.newContext({ hasTouch: true, viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await open(page);
    const agent = turn(page, "agent");
    const card = agent.locator(":scope > .card");
    await agent.locator(":scope > .rail").tap();
    await expect(card).toBeVisible();
    await page.touchscreen.tap(2, 2);
    await expect(card).toBeHidden();
    await context.close();
  });
});
