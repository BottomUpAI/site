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
