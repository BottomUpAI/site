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

// The floor and the sheets, as drawn: the floor band is there (a height and boards), every stand's feet are on it (its foot within
// 1rem of the row's foot, and above the band's back edge), and every label's ink is at least 4.5:1 on its sheet.
const floorAndInk = async (page: Page) => {
  const f = await page.evaluate(() => {
    const row = document.querySelector(".rh-stands")!, rb = row.getBoundingClientRect(), band = getComputedStyle(row, "::before");
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const lum = (c: string) => { const [r, g, b] = (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
    const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
    const frames = [...document.querySelectorAll(".rh-desk, .rh-sheet")].filter((e) => getComputedStyle(e).display !== "contents" && parseFloat(getComputedStyle(e).borderTopWidth) > 0);
    const inks = [...document.querySelectorAll(".rh-stands span, .rh-stands b")].map((e) => { const fr = frames.find((x) => x.contains(e))!; return ratio(getComputedStyle(e).color, getComputedStyle(fr).backgroundColor); });
    return { rowBottom: rb.bottom, band: parseFloat(band.height), boards: band.backgroundImage, rem, feet: frames.map((e) => e.getBoundingClientRect().bottom), inks };
  });
  expect(f.band, "the floor band's height").toBeGreaterThan(1.5 * f.rem);
  expect(f.boards, "the floor's boards").toContain("plywood");
  for (const b of f.feet) {
    expect(f.rowBottom - b, "a stand's foot is at the front of the floor").toBeLessThanOrEqual(f.rem);
    expect(f.rowBottom - b).toBeGreaterThanOrEqual(0);
    expect(b, "a stand's foot is on the boards, not on the wall").toBeGreaterThan(f.rowBottom - f.band);
  }
  for (const r of f.inks) expect(r, "a figure's ink on its sheet").toBeGreaterThanOrEqual(4.5);
};

// Each stand is whole inside its row, not only inside the window: its box is within the row's, and the point just inside its right edge
// (on its sheet) is the stand itself, so nothing clips or covers it there.
const wholeInRow = async (page: Page) => {
  const bad = await page.evaluate(() => {
    const row = document.querySelector(".rh-stands")!.getBoundingClientRect();
    const frames = [...document.querySelectorAll(".rh-desk, .rh-sheet")].filter((e) => getComputedStyle(e).display !== "contents" && parseFloat(getComputedStyle(e).borderTopWidth) > 0);
    const out: string[] = [];
    for (const f of frames) {
      f.scrollIntoView({ block: "center" });
      const r = f.getBoundingClientRect(), row2 = document.querySelector(".rh-stands")!.getBoundingClientRect();
      if (r.left < row2.left - 0.5 || r.right > row2.right + 0.5) out.push(`${f.textContent} runs ${Math.round(r.left)}..${Math.round(r.right)} in a row ${Math.round(row2.left)}..${Math.round(row2.right)}`);
      const hit = document.elementFromPoint(r.right - 2, r.top + parseFloat(getComputedStyle(f).borderTopWidth) + 4);
      if (!hit || !f.contains(hit)) out.push(`${f.textContent}: its right edge shows ${hit ? hit.className || hit.tagName : "nothing"}`);
    }
    return out.length ? out : (row.width > 0 ? [] : ["no row"]);
  });
  expect(bad).toEqual([]);
};

const ROWS = [...HOURS.flatMap((hour) => [1180, 1440].map((width) => ({ hour, width }))), ...[640, 667, 744, 820].map((width) => ({ hour: "14:00", width }))];
for (const { hour, width } of ROWS) {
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
    }
    await wholeInRow(page);
    await floorAndInk(page);
    // the row runs the column's width, and no gap between stands is wider than a stand
    const column = await page.locator(".site-nav nav").evaluate((e) => { const cs = getComputedStyle(e); return e.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); });
    expect(Math.abs(row.width - column)).toBeLessThan(2);
    for (let i = 1; i < s.length; i++) expect(s[i]!.l - s[i - 1]!.r).toBeLessThan(s[i]!.w);
    expect(s[0]!.l - row.x).toBeLessThan(s[0]!.w / 2);
    expect(row.x + row.width - s.at(-1)!.r).toBeLessThan(s[0]!.w / 2);
  });
}

// Phones 844 tall: the counts take at most a third of the screen, and the subjects' table starts on it. A wider phone does not make
// the stands taller (each is at most 9.5rem wide).
for (const width of [320, 360, 390, 430, 600]) {
  test(`a phone ${width} wide: the figures take at most a third of the first screen, and the subjects follow on it`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await open(page);
    const row = (await page.locator(".rh-stands").boundingBox())!;
    expect(row.height).toBeLessThanOrEqual(844 / 3);
    // the stands are one row, side by side, whole in it
    const s = await stands(page);
    expect(s.length).toBeGreaterThanOrEqual(2);
    for (const x of s) expect(Math.abs(x.t - s[0]!.t)).toBeLessThan(1);
    await wholeInRow(page);
    await floorAndInk(page);
    // the subjects table fits its sheet: nothing hidden until scrolled
    expect(await page.locator(".rh-subjects").evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
    // the next thing is the line of days (which a phone draws under the subjects), then the subjects' heading and the table, and the table starts on the first screen
    await page.evaluate(() => scrollTo(0, 0));
    expect(await page.locator(".rh-stands").evaluate((e) => e.nextElementSibling?.className)).toContain("rh-days");
    expect(await page.locator(".rh-days").evaluate((e) => e.nextElementSibling?.textContent)).toBe("Subjects");
    expect((await page.locator("table.subjects").boundingBox())!.y).toBeLessThan(844 - 60);
  });
}

// Shorter phones. 360 x 800: the table's head and first row are on the first screen. 375 x 667 (an iPhone SE): the site's header, the door
// plate and the title take 369 px, so the table cannot be on the first screen; the counts take at most 40% of it and stay one row.
test("a phone 360 x 800: the subjects' head and first row are on the first screen", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await open(page);
  const first = (await page.locator("table.subjects tbody tr").first().boundingBox())!;
  expect(first.y + first.height).toBeLessThanOrEqual(800);
});
test("a phone 375 x 667: the counts stay one row of whole stands, under 40% of the screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await open(page);
  expect((await page.locator(".rh-stands").boundingBox())!.height).toBeLessThanOrEqual(667 * 0.4);
  const s = await stands(page);
  for (const x of s) expect(Math.abs(x.t - s[0]!.t)).toBeLessThan(1);
  await wholeInRow(page);
});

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
  // a figure's number and label are two lines, never "8settled"
  for (const t of await page.locator(".rh-stand").evaluateAll((els) => els.map((e) => (e as HTMLElement).innerText))) expect(t).toMatch(/^[\d,]+\n\S/);
  const blocks = await page.locator(".rh-stand").first().evaluate((e) => [...e.querySelectorAll("b, span")].map((x) => { const r = x.getBoundingClientRect(); return [getComputedStyle(x).display, r.top, r.bottom]; }));
  expect(blocks.map((x) => x[0])).toEqual(["block", "block"]);
  expect(blocks[1]![1]).toBeGreaterThanOrEqual(blocks[0]![2] as number);
  await expect(page.locator("table.subjects tbody tr")).toHaveCount(2);
  // the heartbeat's door and the first chart do not touch
  const door = (await page.locator(".hb-door").boundingBox())!, eyebrow = (await page.locator(".rh-score .lw-eyebrow").first().boundingBox())!;
  expect(eyebrow.y - (door.y + door.height)).toBeGreaterThanOrEqual(16);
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
