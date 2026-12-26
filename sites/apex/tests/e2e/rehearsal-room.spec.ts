import { expect, test, type Page } from "@playwright/test";
import { drawAll } from "./draw-all";

// The learning overview as the rehearsal room (src/rooms/rehearsal-room.css): the five figures are the sheets on a row of music
// stands standing on the floorboards, the subjects and the charts are cream paper on the damask wall. The page has no clock of its
// own, but the room is checked at four hours all the same, so a rule that came to depend on the hour would show here.
const HOURS = ["03:00", "08:00", "14:00", "21:00"];
const at = (hour: string) => new Date(`2026-12-26T${hour}:00-05:00`);
const FIGURES = ["settled, of", "missed, then settled", "reviews", "days with reviews", "notebooks finished"];

const open = async (page: Page, hour = "14:00") => {
  await page.clock.setFixedTime(at(hour));
  await page.goto("/learning/", { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
};

// the painted stands: the boxes that carry the stand picture (a phone: the two desks; wider: each figure's sheet)
const stands = (page: Page) => page.locator(".rh-desk, .rh-sheet").evaluateAll((els) => els
  .filter((e) => getComputedStyle(e).display !== "contents" && getComputedStyle(e).borderImageSource !== "none" && parseFloat(getComputedStyle(e).borderTopWidth) > 0)
  .map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width }; }));

test("every figure is on a stand, each with its number, as the feed gives it", async ({ page }) => {
  await open(page);
  const sheets = page.locator(".rh-stands .rh-stand");
  await expect(sheets).toHaveCount(FIGURES.length);
  for (const [i, label] of FIGURES.entries()) {
    await expect(sheets.nth(i).locator("span")).toContainText(label);
    await expect(sheets.nth(i).locator("b")).toHaveText(/^\d[\d,]*$/);
  }
  // the fixture feed's figures (tests/fixtures/learning/feed.json), as the page showed them before the room
  expect(await sheets.locator("b").allTextContents()).toEqual(["8", "8", "241", "38", "2"]);
  await expect(sheets.first()).toContainText("of 17 cards");
});

for (const hour of HOURS) {
  for (const width of [1180, 1440]) {
    test(`at ${hour}, ${width} wide: the stands stand in one row on the floor, whole, with no hollow in the row`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, hour);
      const s = await stands(page);
      expect(s).toHaveLength(FIGURES.length);
      const row = (await page.locator(".rh-stands").boundingBox())!;
      for (const x of s) {
        expect(x.l).toBeGreaterThanOrEqual(0);
        expect(x.r).toBeLessThanOrEqual(width);
        expect(Math.abs(x.t - s[0]!.t)).toBeLessThan(1);
        // the feet are on the boards: the stand ends inside the floor band at the foot of the row (2.6rem tall)
        expect(x.b).toBeLessThan(row.y + row.height);
        expect(x.b).toBeGreaterThan(row.y + row.height - 2.6 * 16);
      }
      // the row runs the column's width, and no gap between stands is wider than a stand
      const column = await page.locator(".site-nav nav").evaluate((e) => { const cs = getComputedStyle(e); return e.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); });
      expect(Math.abs(row.width - column)).toBeLessThan(2);
      for (let i = 1; i < s.length; i++) expect(s[i]!.l - s[i - 1]!.r).toBeLessThan(s[i]!.w);
      expect(s[0]!.l - row.x).toBeLessThan(s[0]!.w / 2);
      expect(row.x + row.width - s.at(-1)!.r).toBeLessThan(s[0]!.w / 2);
    });
  }
}

for (const width of [320, 390]) {
  test(`a phone ${width} wide: the figures take at most a third of the first screen, and the subjects follow on it`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await open(page);
    const row = (await page.locator(".rh-stands").boundingBox())!;
    expect(row.height).toBeLessThanOrEqual(844 / 3);
    // the stands are one row, side by side
    const s = await stands(page);
    expect(s.length).toBeGreaterThanOrEqual(2);
    for (const x of s) { expect(Math.abs(x.t - s[0]!.t)).toBeLessThan(1); expect(x.l).toBeGreaterThanOrEqual(0); expect(x.r).toBeLessThanOrEqual(width); }
    // the next thing is the subjects' heading, then the table, and the table starts on the first screen
    expect(await page.locator(".rh-stands").evaluate((e) => e.nextElementSibling?.textContent)).toBe("Subjects");
    expect((await page.locator("table.subjects").boundingBox())!.y).toBeLessThan(844 - 60);
  });
}

for (const width of [320, 390, 820, 1180, 1440]) {
  test(`${width} wide: no sideways scroll`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

for (const width of [390, 820, 1440]) {
  test(`text at 200% (${width} wide): every word stays on its sheet, and nothing in the room spills off the page`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await open(page);
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    const spills = await page.evaluate(() => {
      const out: string[] = [];
      for (const e of document.querySelectorAll(".rh-stands b, .rh-stands span")) {
        const frame = [...document.querySelectorAll(".rh-desk, .rh-sheet")].find((f) => f.contains(e) && getComputedStyle(f).display !== "contents" && parseFloat(getComputedStyle(f).borderTopWidth) > 0)!;
        const f = frame.getBoundingClientRect(), cs = getComputedStyle(frame), r = e.getBoundingClientRect();
        const inner = { l: f.left + parseFloat(cs.borderLeftWidth), r: f.right - parseFloat(cs.borderRightWidth), t: f.top + parseFloat(cs.borderTopWidth), b: f.bottom - parseFloat(cs.borderBottomWidth) };
        if (r.left < inner.l - 1 || r.right > inner.r + 1 || r.top < inner.t - 1 || r.bottom > inner.b + 1 || (e as HTMLElement).scrollWidth > (e as HTMLElement).clientWidth + 1) out.push(e.textContent ?? "");
      }
      // the room's own blocks end inside the window (the site's header and footer are judged elsewhere)
      for (const e of document.querySelectorAll(".rh-stands, .rh-subjects, .rh-charts, .rh-score")) if (e.getBoundingClientRect().right > innerWidth + 1) out.push(e.className);
      return out;
    });
    expect(spills).toEqual([]);
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`${colorScheme} scheme: the words are dark ink on cream; the wall is the same in either scheme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await open(page);
    const look = await page.evaluate(() => ({
      wall: getComputedStyle(document.documentElement).backgroundImage,
      sheets: [...document.querySelectorAll(".paper, .rh-desk, .rh-sheet")].filter((e) => getComputedStyle(e).display !== "contents" && getComputedStyle(e).backgroundColor !== "rgba(0, 0, 0, 0)")
        .map((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e).color]),
    }));
    expect(look.wall).toContain("paper");
    expect(look.sheets.length).toBeGreaterThanOrEqual(4);
    for (const [bg, fg] of look.sheets) {
      expect(bg).toBe("rgb(246, 239, 222)");
      expect(fg).toBe("rgb(29, 27, 24)");
    }
  });
}

test("keyboard focus on a cream sheet is an ink-blue ring", async ({ page }) => {
  await open(page);
  await page.keyboard.press("Tab");
  const link = page.locator("table.subjects a").first();
  await link.focus();
  const ring = await link.evaluate((e) => [getComputedStyle(e).outlineStyle, getComputedStyle(e).outlineColor]);
  expect(ring[0]).not.toBe("none");
  expect(ring[1]).toBe("rgb(31, 78, 140)");
  // and the wall's own focus colour is brass
  expect(await page.locator("main").evaluate((e) => getComputedStyle(e).getPropertyValue("--color-focus").trim())).toBe("#e9d08e");
});

test("printed, the room is plain paper: no wall, no stands, every figure and subject still there", async ({ page }) => {
  await page.emulateMedia({ media: "print" });
  await open(page);
  const look = await page.evaluate(() => ({
    wall: getComputedStyle(document.documentElement).backgroundImage,
    stand: getComputedStyle(document.querySelector(".rh-sheet")!).borderImageSource,
  }));
  expect(look.wall).not.toContain("paper");
  expect(look.stand).toBe("none");
  await expect(page.locator(".rh-stand")).toHaveCount(FIGURES.length);
  await expect(page.locator("table.subjects tbody tr")).toHaveCount(2);
});

test.describe("with scripts off", () => {
  test.use({ javaScriptEnabled: false });
  test("every figure, subject and chart is there", async ({ page }) => {
    await page.goto("/learning/");
    await expect(page.locator(".rh-stand")).toHaveCount(FIGURES.length);
    await expect(page.locator("table.subjects tbody tr")).toHaveCount(2);
    await expect(page.locator(".rh-score")).toHaveCount(2);
  });
});

test("the whole room draws, with no console errors, at night and by day", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  for (const hour of HOURS) {
    await open(page, hour);
    await drawAll(page);
    // every picture the room asks for is there: the wall, the stands, the boards
    const missing = await page.evaluate(async () => {
      const urls = new Set<string>();
      for (const e of [document.documentElement, ...document.querySelectorAll(".rh-stands, .rh-sheet")]) {
        for (const p of ["backgroundImage", "borderImageSource"] as const) for (const m of getComputedStyle(e)[p].matchAll(/url\("([^"]+)"\)/g)) urls.add(m[1]!);
        for (const m of getComputedStyle(e, "::before").backgroundImage.matchAll(/url\("([^"]+)"\)/g)) urls.add(m[1]!);
      }
      const bad: string[] = [];
      for (const u of urls) if (!(await fetch(u)).ok) bad.push(u);
      return { n: urls.size, bad };
    });
    expect(missing.bad).toEqual([]);
    expect(missing.n).toBeGreaterThanOrEqual(3);
  }
  expect(errors).toEqual([]);
});
