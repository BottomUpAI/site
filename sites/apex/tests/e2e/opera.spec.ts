import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { PLAYS } from "./pages";

// The play page (src/pages/opera/[slug]/index.astro) and the player behind its Begin button (src/opera/player/). The server applies the production CSP, so a violation is an error here.
// the first play the door lets in (src/opera/gate.mjs): the tests follow the pieces, not a name written here
const PATH = PLAYS[0]!;
const SLUG = PATH.split("/")[2]!;
type Hook = { S: { t: number; playing: boolean; held: boolean; sound: boolean }; go(t: number): void; END: number; STILLS: number[]; T: { running: boolean } };
declare global { interface Window { __opera: Hook; __counts: { raf: number; muts: number; ctx: number } } }

/** Counts what the page asks of the browser: frames, DOM changes, audio contexts. */
const watch = async (page: Page) => {
  await page.addInitScript(() => {
    window.__counts = { raf: 0, muts: 0, ctx: 0 };
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) => { window.__counts.raf++; return raf(f); };
    new MutationObserver((rs) => { window.__counts.muts += rs.length; }).observe(document, { attributes: true, subtree: true, childList: true, characterData: true });
    for (const k of ["AudioContext", "webkitAudioContext"] as const) {
      const A = (window as unknown as Record<string, unknown>)[k] as (new (...a: unknown[]) => unknown) | undefined;
      if (A) (window as unknown as Record<string, unknown>)[k] = class extends (A as new () => object) { constructor() { super(); window.__counts.ctx++; } };
    }
  });
};
const logs = (page: Page) => {
  const bad: string[] = [];
  page.on("pageerror", (e) => bad.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" || /Content.Security.Policy/i.test(m.text())) bad.push(m.text()); });
  return bad;
};
const begin = async (page: Page) => {
  await page.getByRole("button", { name: "Begin" }).click();
  await page.waitForFunction(() => window.__opera);
};
const hold = (page: Page) => page.locator(".op-bar button").nth(1);
const clock = (page: Page) => page.evaluate(() => window.__opera.S.t);

test.describe("before Begin", () => {
  test("only the still is fetched: no engine, scene, picture of the set or stylesheet of the stage", async ({ page }) => {
    const urls: string[] = [];
    page.on("request", (r) => urls.push(new URL(r.url()).pathname));
    const bad = logs(page);
    await page.goto(PATH, { waitUntil: "networkidle" });
    await page.waitForTimeout(500);
    const pics = urls.filter((u) => /\.(webp|png|jpe?g|svg|gif|avif)$/.test(u) && !u.endsWith("favicon.svg"));
    expect(pics, pics.join(" ")).toHaveLength(1);
    expect(pics[0]).toMatch(/poster-(narrow|mid|wide)\./);
    expect(urls.filter((u) => u.startsWith("/_astro/") && (/player|theatre|snuffer|scene|play\./.test(u) || u.includes(SLUG))), urls.join(" ")).toEqual([]);
    await expect(page.getByRole("button", { name: "Begin" })).toBeVisible();
    expect(await page.evaluate(() => window.__opera)).toBeUndefined();
    expect(bad).toEqual([]);
  });
  test("nothing moves: no frames asked for, no DOM change, no audio context", async ({ page }) => {
    await watch(page);
    await page.goto(PATH, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    const a = await page.evaluate(() => ({ ...window.__counts }));
    await page.waitForTimeout(1500);
    const b = await page.evaluate(() => ({ ...window.__counts }));
    expect(b).toEqual(a);
    expect(b.ctx).toBe(0);
  });
  test("the stage fills the window under the header, and the poster fills the stage", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(PATH, { waitUntil: "networkidle" });
    const nav = await page.locator(".site-nav").boundingBox();
    const stage = (await page.locator(".op-stage").boundingBox())!;
    expect(stage.width).toBe(1280);
    expect(Math.abs(stage.y + stage.height - 800)).toBeLessThanOrEqual(1);
    expect(stage.y).toBeGreaterThanOrEqual(nav!.height - 1);
    const pic = (await page.locator(".op-poster > i:visible").boundingBox())!;
    expect(pic.width).toBeGreaterThanOrEqual(1279);
  });
});

test.describe("the text, for everyone", () => {
  test("the playbill, the whole script and a link to read it are on the page without script", async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto(PATH);
    await expect(page.locator(".op-poster > i:visible")).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Begin" })).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Put Out by His Own Hand");
    await expect(page.getByText("After the entry of Postern", { exact: false }).first()).toBeVisible();
    for (const t of ["Does a longer candle make a better painting?", "PAINT A SHIPWRECK. SHUT EACH PEEP YOU OPEN.", "Ask me later whether the long one was worth it."]) await expect(page.getByText(t)).toBeVisible();
    for (const h of ["Act I", "Act II", "The Tag"]) await expect(page.getByRole("heading", { name: h, exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Read the play" })).toHaveAttribute("href", "#play");
    await expect(page.getByRole("link", { name: "The house" }).first()).toHaveAttribute("href", "/opera/");
    await ctx.close();
  });
  test("a direction is in italics and a speaker in small capitals", async ({ page }) => {
    await page.goto(PATH);
    expect(await page.locator(".op-d").first().evaluate((e) => getComputedStyle(e).fontStyle)).toBe("italic");
    expect(await page.locator(".op-line .op-who").first().evaluate((e) => getComputedStyle(e).fontVariantCaps)).toBe("small-caps");
  });
  test("the words on the cards are the words on the page", async ({ page }) => {
    await page.goto(PATH, { waitUntil: "networkidle" });
    const lines = await page.locator("[data-line]").evaluateAll((es) => es.map((e) => ({ id: (e as HTMLElement).dataset["line"]!, who: (e as HTMLElement).dataset["who"]!, text: e.querySelector(".op-say")!.textContent! })));
    expect(lines.length).toBeGreaterThan(20);
    await begin(page);
    await hold(page).click(); // held: the card stays
    const { cards, END } = await page.evaluate(() => ({ cards: (window as unknown as { __opera: { CARDS: { id: string; in: number; out: number }[] } }).__opera.CARDS, END: window.__opera.END }));
    expect(END).toBeGreaterThan(150);
    expect(cards.map((c) => c.id)).toEqual(lines.map((l) => l.id));
    for (const l of lines) {
      const c = cards.find((x) => x.id === l.id)!;
      await page.evaluate((t) => window.__opera.go(t), c.in + 1.2);
      await expect(page.locator(".op-card p")).toHaveText(l.text);
      await expect(page.locator(".op-card b")).toHaveText(l.who);
    }
  });
});

test.describe("playing", () => {
  test("Begin starts it, focus is on Hold, and there are no errors, no policy violations and no sideways scroll", async ({ page }) => {
    const bad = logs(page);
    await page.goto(PATH, { waitUntil: "networkidle" });
    await begin(page);
    await expect(hold(page)).toBeFocused();
    await expect(page.locator(".op-bar button")).toHaveText(["Back", "Hold", "Sound", "Credits"]);
    await expect(page.locator(".op-stage .th")).toHaveAttribute("aria-hidden", "true");
    // The play counts drawn frames, so a busy machine plays it slowly: wait for the clock, not for a time.
    await expect.poll(() => clock(page), { timeout: 20_000 }).toBeGreaterThan(1.5);
    await page.waitForFunction(() => document.querySelector(".op-poster") === null);
    expect(bad).toEqual([]);
  });
  test("Hold stops the clock and Go on starts it; a tap on the stage does the same; Back goes to the line before", async ({ page }) => {
    await page.goto(PATH, { waitUntil: "networkidle" });
    await begin(page);
    await page.evaluate(() => window.__opera.go(30));
    await hold(page).click();
    await expect(hold(page)).toHaveText("Go on");
    const t0 = await clock(page);
    await page.waitForTimeout(700);
    expect(await clock(page)).toBe(t0);
    await hold(page).click();
    await expect(hold(page)).toHaveText("Hold");
    await expect.poll(() => clock(page), { timeout: 10_000 }).toBeGreaterThan(t0 + 0.4);
    await page.locator(".op-set").click({ position: { x: 200, y: 300 } });
    await expect(hold(page)).toHaveText("Go on");
    await page.locator(".op-set").click({ position: { x: 200, y: 300 } });
    await expect(hold(page)).toHaveText("Hold");
    await hold(page).click();
    const before = await clock(page);
    await page.getByRole("button", { name: "Back" }).click();
    expect(await clock(page)).toBeLessThan(before);
    await expect(hold(page)).toHaveText("Go on");
  });
  test("the play reaches its end, says Again, and Again starts it over", async ({ page }) => {
    await page.goto(PATH, { waitUntil: "networkidle" });
    await begin(page);
    const end = await page.evaluate(() => window.__opera.END);
    await page.evaluate((e) => window.__opera.go(e - 2), end);
    await expect(hold(page)).toHaveText("Again", { timeout: 8000 });
    expect(await page.evaluate(() => window.__opera.S.playing)).toBe(false);
    await hold(page).click();
    await expect(hold(page)).toHaveText("Hold");
    expect(await clock(page)).toBeLessThan(2);
  });
  test("it rests: held, finished or in a hidden tab the page asks for no frame and changes nothing", async ({ page }) => {
    await watch(page);
    await page.goto(PATH, { waitUntil: "networkidle" });
    await begin(page);
    const quiet = async (what: string) => {
      await page.waitForTimeout(4500); // the stage's life fades out over a few seconds
      const a = await page.evaluate(() => ({ ...window.__counts }));
      await page.waitForTimeout(1500);
      const b = await page.evaluate(() => ({ ...window.__counts }));
      expect(b, what).toEqual(a);
    };
    await page.evaluate(() => window.__opera.go(31));
    await hold(page).click();
    await quiet("held");
    await hold(page).click();
    const end = await page.evaluate(() => window.__opera.END);
    await page.evaluate((e) => window.__opera.go(e - 1), end);
    await expect(hold(page)).toHaveText("Again", { timeout: 6000 });
    await quiet("finished");
    await hold(page).click(); // Again: it plays from the top
    await page.evaluate(() => window.__opera.go(40));
    expect(await page.evaluate(() => window.__opera.S.playing && window.__opera.T.running), "playing before the tab is hidden").toBe(true);
    await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.__opera.T.running)).toBe(false);
    await quiet("hidden");
    await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: false, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
    expect(await page.evaluate(() => window.__opera.T.running), "shown again, it goes on").toBe(true);
  });
  test("sound is off until Sound is pressed: no audio context is made before", async ({ page }) => {
    await watch(page);
    await page.goto(PATH, { waitUntil: "networkidle" });
    await begin(page);
    await page.evaluate(() => window.__opera.go(30));
    await page.waitForTimeout(3000);
    expect((await page.evaluate(() => window.__counts)).ctx).toBe(0);
    const snd = page.getByRole("button", { name: "Sound" });
    await expect(snd).toHaveAttribute("aria-pressed", "false");
    await snd.click();
    await expect(snd).toHaveAttribute("aria-pressed", "true");
    expect((await page.evaluate(() => window.__counts)).ctx).toBe(1);
    await snd.click();
    await expect(snd).toHaveAttribute("aria-pressed", "false");
  });
  test("the play is not fetched twice: pressing Begin loads the engine, the piece and its pictures once", async ({ page }) => {
    const urls: string[] = [];
    page.on("request", (r) => urls.push(new URL(r.url()).pathname));
    await page.goto(PATH, { waitUntil: "networkidle" });
    urls.length = 0;
    await begin(page);
    await page.waitForTimeout(500);
    expect(urls.some((u) => /player\./.test(u))).toBe(true);
    expect(urls.filter((u) => u.endsWith(".webp")).length).toBeGreaterThan(40);
    expect(new Set(urls).size).toBe(urls.length);
  });
});

test.describe("keyboard", () => {
  test("Tab reaches Begin first and shows a focus ring; after Begin focus is on Hold and the controls follow in order; Escape closes Credits and focus returns", async ({ page }) => {
    await page.goto(PATH, { waitUntil: "networkidle" });
    for (let i = 0; i < 20 && !(await page.evaluate(() => document.activeElement?.classList.contains("op-begin"))); i++) await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Begin" })).toBeFocused();
    expect(await page.getByRole("button", { name: "Begin" }).evaluate((e) => getComputedStyle(e).outlineStyle)).not.toBe("none");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => window.__opera);
    await expect(hold(page)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Sound" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Credits" })).toBeFocused();
    expect(await page.getByRole("button", { name: "Credits" }).evaluate((e) => getComputedStyle(e).outlineStyle)).not.toBe("none");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("dialog")).toContainText("Moynet");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page.getByRole("button", { name: "Credits" })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(hold(page)).toBeFocused();
    await page.keyboard.press("Space");
    await expect(hold(page)).toHaveText("Go on");
  });
  test("closing the credits does not take the focus back from a reader who has already moved on", async ({ page }) => {
    await page.goto(PATH, { waitUntil: "networkidle" });
    await begin(page);
    await page.getByRole("button", { name: "Credits" }).click();
    const now = await page.evaluate(async () => {
      document.querySelector<HTMLDialogElement>("dialog.op-credits")!.close();
      const first = document.activeElement?.textContent; // the browser has given it back already
      document.querySelector<HTMLElement>(".op-bar button:nth-of-type(2)")!.focus();
      await new Promise((ok) => setTimeout(ok, 200)); // the dialog's close event comes after
      return [first, document.activeElement?.textContent];
    });
    expect(now).toEqual(["Credits", "Hold"]);
  });
  test("the play waits behind the credits and goes on after", async ({ page }) => {
    await page.goto(PATH, { waitUntil: "networkidle" });
    await begin(page);
    await page.evaluate(() => window.__opera.go(5));
    await page.getByRole("button", { name: "Credits" }).click();
    const t0 = await clock(page);
    await page.waitForTimeout(700);
    expect(await clock(page)).toBe(t0);
    await page.getByRole("button", { name: "Close" }).click();
    await expect(page.getByRole("button", { name: "Credits" })).toBeFocused();
    await page.waitForTimeout(700);
    expect(await clock(page)).toBeGreaterThan(t0);
  });
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("Begin goes to the stills; Next and Back step through them; nothing is animated, no Sound", async ({ page }) => {
    await watch(page);
    const bad = logs(page);
    await page.goto(PATH, { waitUntil: "networkidle" });
    await begin(page);
    const stills = await page.evaluate(() => window.__opera.STILLS);
    expect(stills.length).toBeGreaterThan(30);
    expect(await clock(page)).toBe(stills[0]);
    await expect(page.getByRole("button", { name: "Sound" })).toBeHidden();
    await expect(hold(page)).toHaveText("Next");
    await expect(page.locator(".op-stage .th")).toBeVisible();
    await hold(page).click();
    expect(await clock(page)).toBe(stills[1]);
    await expect(page.locator(".op-card")).toBeVisible(); // the second still is the first line, its card down
    await expect(page.locator(".op-card p")).not.toHaveText("");
    await hold(page).click();
    await page.getByRole("button", { name: "Back" }).click();
    expect(await clock(page)).toBe(stills[1]);
    const a = await page.evaluate(() => ({ ...window.__counts }));
    await page.waitForTimeout(2000);
    const b = await page.evaluate(() => ({ ...window.__counts }));
    expect(b.muts).toBe(a.muts);
    expect(await page.evaluate(() => window.__opera.T.running)).toBe(false);
    for (let i = 2; i < stills.length; i++) await hold(page).click();
    await expect(hold(page)).toHaveText("Again");
    expect(await clock(page)).toBe(stills.at(-1));
    expect(bad).toEqual([]);
  });
});

for (const width of [320, 390, 820, 1440]) {
  test(`no sideways scroll at ${width}px, before and after Begin`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 600 ? 700 : 900 });
    await page.goto(PATH, { waitUntil: "networkidle" });
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(await wide()).toBeLessThanOrEqual(0);
    await begin(page);
    await page.evaluate(() => window.__opera.go(125));
    await page.waitForTimeout(400);
    expect(await wide()).toBeLessThanOrEqual(0);
    const bar = (await page.locator(".op-bar").boundingBox())!;
    expect(bar.x + bar.width).toBeLessThanOrEqual(width + 1);
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} scheme`, () => {
    test.use({ colorScheme });
    const tags = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
    test("the page has no axe violations, before Begin and after", async ({ page }) => {
      await page.goto(PATH, { waitUntil: "networkidle" });
      expect((await new AxeBuilder({ page }).withTags(tags).analyze()).violations).toEqual([]);
      await begin(page);
      await hold(page).click();
      expect((await new AxeBuilder({ page }).withTags(tags).analyze()).violations).toEqual([]);
    });
    test("and none with the Credits open", async ({ page }) => {
      await page.goto(PATH, { waitUntil: "networkidle" });
      await begin(page);
      await page.getByRole("button", { name: "Credits" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      expect((await new AxeBuilder({ page }).withTags(tags).analyze()).violations).toEqual([]);
    });
  });
}

// the touch tests also run in the iPhone and iPad projects (real WebKit): the page loads, Begin starts it, the controls work
test("touch: Begin, Hold, Back, Sound and Credits work on a phone and a tablet", async ({ page, hasTouch }) => {
  test.skip(!hasTouch, "a touch device only");
  const bad = logs(page);
  await page.goto(PATH, { waitUntil: "load" });
  await page.getByRole("button", { name: "Begin" }).tap();
  await page.waitForFunction(() => window.__opera, null, { timeout: 80_000 });
  await page.waitForFunction(() => window.__opera.S.t > 0.2, null, { timeout: 30_000 });   // it runs by itself; a slow machine's first frames are few
  await hold(page).tap();
  await expect(hold(page)).toHaveText("Go on");
  await page.getByRole("button", { name: "Back" }).tap();
  await page.getByRole("button", { name: "Sound" }).tap();
  await expect(page.getByRole("button", { name: "Sound" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Credits" }).tap();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Close" }).tap();
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(bad).toEqual([]);
});

test.describe("the still before Begin is the one for the stage's cut", () => {
  for (const [width, height] of [[390, 844], [820, 1180], [1180, 820], [1440, 900], [1024, 768]] as const) {
    test(`${width}x${height}: the poster's cut is the cut the stage picks`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(PATH, { waitUntil: "networkidle" });
      const shown = page.locator(".op-poster > i:visible");
      await expect(shown).toHaveCount(1);
      const cut = await shown.getAttribute("data-cut");
      await begin(page);
      expect(await page.evaluate(() => (window.__opera.S as unknown as { cut: string }).cut)).toBe(cut);
    });
  }
});

test.describe("the stage at work", () => {
  test("while it loads the stage is busy and Begin pressed; a failed start leaves no half-made theatre, and a second press plays", async ({ page }) => {
    // the first theatre fails as it is built (its world cannot be observed): what it made must go
    await page.addInitScript(() => {
      const observe = ResizeObserver.prototype.observe;
      let once = true;
      ResizeObserver.prototype.observe = function (t: Element, o?: ResizeObserverOptions) { if (once && t.classList?.contains("world")) { once = false; throw new Error("a test's failure"); } return observe.call(this, t, o); };
    });
    await page.goto(PATH, { waitUntil: "networkidle" });
    let slow = true;
    await page.route(/\/_astro\/player\.[\w-]+\.js$/, async (r) => { if (slow) await new Promise((ok) => setTimeout(ok, 600)); await r.continue(); });
    const begin1 = page.getByRole("button", { name: "Begin" });
    await begin1.click();
    await expect(page.locator(".op-stage")).toHaveAttribute("aria-busy", "true");
    await expect(begin1).toHaveAttribute("aria-disabled", "true");
    await expect(begin1).not.toHaveAttribute("aria-disabled", { timeout: 30_000 });
    await expect(page.locator(".op-stage")).not.toHaveAttribute("aria-busy");
    await expect(page.locator(".op-set .th")).toHaveCount(0);
    await expect(page.locator(".op-poster")).toHaveCount(1);
    slow = false;
    await begin1.click();
    await page.waitForFunction(() => window.__opera);
    await expect(page.locator(".op-set .th")).toHaveCount(1);
    await expect(page.locator("dialog.op-credits")).toHaveCount(1);
    await expect(page.locator(".op-bar button")).toHaveText(["Back", "Hold", "Sound", "Credits"]);
  });

  test("focus goes to Hold after loading only if the reader has not moved it", async ({ page }) => {
    await page.goto(PATH, { waitUntil: "networkidle" });
    await page.route(/\/_astro\/player\.[\w-]+\.js$/, async (r) => { await new Promise((ok) => setTimeout(ok, 800)); await r.continue(); });
    await page.getByRole("button", { name: "Begin" }).click();
    await page.getByRole("link", { name: "Read the play" }).focus();
    await page.waitForFunction(() => window.__opera);
    await expect(page.getByRole("link", { name: "Read the play" })).toBeFocused();
  });

  test("the credits dialog has one heading", async ({ page }) => {
    await page.goto(PATH, { waitUntil: "networkidle" });
    await begin(page);
    await page.getByRole("button", { name: "Credits" }).click();
    await expect(page.getByRole("dialog").getByRole("heading")).toHaveCount(1);
    await expect(page.getByRole("dialog")).toContainText("image model");
  });

  test("scrolled out of sight it pauses, without a Hold; back in sight it goes on; a hold stays a hold", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(PATH, { waitUntil: "networkidle" });
    await begin(page);
    await page.evaluate(() => window.__opera.go(30));
    await page.locator("#play").evaluate((e) => e.scrollIntoView());
    await page.evaluate(() => window.scrollBy(0, 2000));
    await expect.poll(() => page.evaluate(() => window.__opera.S.playing)).toBe(false);
    const t0 = await clock(page);
    await page.waitForTimeout(700);
    expect(await clock(page)).toBe(t0);
    expect(await page.evaluate(() => window.__opera.T.running)).toBe(false);
    await expect(hold(page)).toHaveText("Hold");
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => page.evaluate(() => window.__opera.S.playing)).toBe(true);
    await page.waitForTimeout(500);
    expect(await clock(page)).toBeGreaterThan(t0);
    await hold(page).click();
    await page.evaluate(() => window.scrollBy(0, 2000));
    await page.waitForTimeout(300);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.__opera.S.playing)).toBe(false);
    await expect(hold(page)).toHaveText("Go on");
  });

  test("sound follows the play: pressed while held it waits for Go on; a hidden tab silences it and showing it again brings it back", async ({ page }) => {
    await page.goto(PATH, { waitUntil: "networkidle" });
    await begin(page);
    await page.evaluate(() => window.__opera.go(30));
    await hold(page).click();
    const state = () => page.evaluate(() => (window.__opera as unknown as { audio: () => string }).audio());
    await page.getByRole("button", { name: "Sound" }).click();
    await expect.poll(state).toBe("suspended");
    await hold(page).click();
    await expect.poll(state).toBe("running");
    await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
    await expect.poll(state).toBe("suspended");
    await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: false, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
    await expect.poll(state).toBe("running");
  });
});

// a finger: a tap on the stage holds it, a swipe (to scroll the page) does not, nor a touch the browser takes for a scroll (pointercancel)
test("touch: a tap on the stage holds the play, a swipe or a cancelled touch does not", async ({ page, hasTouch }) => {
  await page.goto(PATH, { waitUntil: "load" });
  await page.getByRole("button", { name: "Begin" }).click();
  await page.waitForFunction(() => window.__opera, null, { timeout: 80_000 });
  await page.evaluate(() => window.__opera.go(30));
  const th = page.locator(".op-stage .th");
  const box = (await th.boundingBox())!;
  const x = box.x + box.width * 0.3, y = box.y + box.height * 0.5;
  const ev = (type: string, dx = 0, dy = 0) => th.dispatchEvent(type, { pointerType: "touch", pointerId: 7, isPrimary: true, button: 0, clientX: x + dx, clientY: y + dy, bubbles: true });
  await ev("pointerdown"); await ev("pointermove", 0, -40); await ev("pointerup", 0, -40);
  await expect(hold(page)).toHaveText("Hold");
  await ev("pointerdown"); await ev("pointercancel"); await ev("pointerup");
  await expect(hold(page)).toHaveText("Hold");
  await ev("pointerdown"); await ev("pointermove", 3, 2); await ev("pointerup", 3, 2);
  await expect(hold(page)).toHaveText("Go on");
  await ev("pointerdown"); await ev("pointerup");
  await expect(hold(page)).toHaveText("Hold");
  if (hasTouch) { // and a real tap, as the browser makes it
    await page.touchscreen.tap(x, y);
    await expect(hold(page)).toHaveText("Go on");
  }
});

// round 2: the one rule for running, drawing and sounding (src/opera/player/run.js), a failed load, and the Act II layers
test.describe("the one rule", () => {
  const playing = (page: Page) => page.evaluate(() => window.__opera.S.playing);
  const state = (page: Page) => page.evaluate(() => (window.__opera as unknown as { audio: () => string }).audio());
  const outOfSight = (page: Page) => page.evaluate(() => { document.querySelector("#play")!.scrollIntoView(); window.scrollBy(0, 2000); });
  test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 1280, height: 800 }); await page.goto(PATH, { waitUntil: "networkidle" }); await begin(page); });

  test("Again with Sound pressed is heard", async ({ page }) => {
    await page.evaluate(() => window.__opera.go(window.__opera.END - 0.2));
    await expect(hold(page)).toHaveText("Again", { timeout: 6000 });
    await page.getByRole("button", { name: "Sound" }).click();
    await expect.poll(() => state(page)).toBe("suspended");
    await hold(page).click();
    await expect.poll(() => playing(page)).toBe(true);
    await expect.poll(() => state(page)).toBe("running");
  });

  test("Credits opened while playing and closed out of view: stopped while out, and it goes on when seen again", async ({ page }) => {
    await page.evaluate(() => window.__opera.go(30));
    await page.getByRole("button", { name: "Credits" }).click();
    await outOfSight(page);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    expect(await playing(page)).toBe(false);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => playing(page)).toBe(true);
    await expect(hold(page)).toHaveText("Hold");
  });

  test("Back after the end, out of view, goes on when seen again", async ({ page }) => {
    await page.evaluate(() => window.__opera.go(window.__opera.END - 0.2));
    await expect(hold(page)).toHaveText("Again", { timeout: 6000 });
    await outOfSight(page);
    await page.waitForTimeout(300);
    await page.locator(".op-bar button").nth(0).evaluate((b: HTMLElement) => b.click());
    expect(await playing(page)).toBe(false);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => playing(page)).toBe(true);
  });

  test("Again pressed out of sight does not play unseen, nor sound", async ({ page }) => {
    await page.getByRole("button", { name: "Sound" }).click();
    await page.evaluate(() => window.__opera.go(window.__opera.END - 0.2));
    await expect(hold(page)).toHaveText("Again", { timeout: 6000 });
    await outOfSight(page);
    await page.waitForTimeout(300);
    await hold(page).evaluate((b: HTMLElement) => b.click());
    await page.waitForTimeout(300);
    expect(await playing(page)).toBe(false);
    await expect.poll(() => state(page)).toBe("suspended");
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => playing(page)).toBe(true);
    await expect.poll(() => state(page)).toBe("running");
  });
});

test("a board that fails to load is a failed start: Begin again, and one status line says so", async ({ page }) => {
  await page.goto(PATH, { waitUntil: "networkidle" });
  let fail = true;
  await page.route(/\/_astro\/.*\.webp$/, (r) => (fail ? r.abort() : r.continue()));
  const b = page.getByRole("button", { name: "Begin" });
  await b.click();
  await expect(page.locator(".op-bar [role=status]")).toHaveText("The stage did not load. Press Begin to try again.", { timeout: 30_000 });
  await expect(b).not.toHaveAttribute("aria-disabled");
  await expect(page.locator(".op-stage")).not.toHaveAttribute("aria-busy");
  await expect(page.locator(".op-set .th")).toHaveCount(0);
  fail = false;
  await b.click();
  await page.waitForFunction(() => window.__opera);
  await expect(page.locator(".op-bar [role=status]")).toHaveText("");
});

test.describe("Act II's layers in the stills", () => {
  test.use({ reducedMotion: "reduce" });
  for (const [width, height] of [[390, 844], [820, 1180], [1440, 900]] as const) {
    test(`${width}x${height}: the Doubter has his head and the Sweeper stands in front of the door`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(PATH, { waitUntil: "networkidle" });
      await begin(page);
      const at = (u: number) => page.evaluate((t) => { window.__opera.go(t); }, 70 + u);
      const z = (id: string) => page.evaluate((i) => { const e = document.querySelector(`.op-set [data-id="${i}"]`) as HTMLElement | null; return e ? { z: getComputedStyle(e).zIndex, shown: getComputedStyle(e).display !== "none" && e.getBoundingClientRect().width > 0 } : null; }, id);
      await at(60); // the Doubter is on
      expect(await z("doubterH")).toEqual({ z: "27", shown: true });
      expect((await z("doubter"))!.z).toBe("26");
      await at(7.2); // the Sweeper speaks
      const her = (await z("sweeper"))!;
      expect(her.shown).toBe(true);
      for (const id of ["doorframe", "doorleaf", "windowframe"]) expect(Number((await z(id))!.z), `${id} is behind the Sweeper`).toBeLessThan(Number(her.z));
    });
    test(`${width}x${height}: the Warden is lit enough to be seen speaking in the dark (the dark board's opacity)`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(PATH, { waitUntil: "networkidle" });
      await begin(page);
      // c9 (the borrowed candle) and Act II's d4, d5: the darkest hours of the play; at 0.9 the Warden was a ghost with no face
      for (const t of [54, 96, 99]) {
        await page.evaluate((x) => { window.__opera.go(x); }, t);
        const dim = await page.evaluate(() => Number(getComputedStyle(document.querySelector('.op-set [data-id="dim"]')!).opacity));
        expect(dim, `at ${t}s`).toBeLessThanOrEqual(0.75);
        expect(await page.evaluate(() => { const e = document.querySelector('.op-set [data-id="warden"]') as HTMLElement; return e && getComputedStyle(e).display !== "none" && e.getBoundingClientRect().width > 0; }), `the Warden at ${t}s`).toBe(true);
      }
    });
  }
});

// The house page (/opera/): the painted front. One picture at every width, nothing moving, the sign's name drawn inside its board, the way in a link.
test.describe("the house front", () => {
  for (const [width, height] of [[320, 640], [390, 844], [820, 1180], [1180, 820], [1440, 900], [1920, 1080]] as const) {
    test(`${width}x${height}: the facade, the drawn sign inside its board, the way in on the quay, no sideways scroll, nothing animating`, async ({ page }) => {
      const bad = logs(page);
      await page.setViewportSize({ width, height });
      await page.goto("/opera/", { waitUntil: "networkidle" });
      const r = await page.evaluate(() => {
        const box = (s: string) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width }; };
        return { facade: box(".of-facade"), sign: box(".of-sign"), svg: box(".of-sign svg"), door: box(".of-in"), scene: box(".of-scene"), over: document.documentElement.scrollWidth - innerWidth, anim: document.getAnimations().length, h1: document.querySelectorAll("h1").length };
      });
      expect(r.over).toBeLessThanOrEqual(0);
      expect(r.anim, "the front draws once and rests").toBe(0);
      expect(r.h1).toBe(1);
      const f = r.facade!, s = r.sign!;
      expect(s.l).toBeGreaterThanOrEqual(f.l + f.w * 0.25); // the sign sits on the painted board, in its middle band
      expect(s.r).toBeLessThanOrEqual(f.r - f.w * 0.25);
      expect(s.t).toBeGreaterThan(f.t + (f.b - f.t) * 0.4);
      expect(s.b).toBeLessThan(f.t + (f.b - f.t) * 0.62);
      expect(r.svg!.w).toBeGreaterThan(Math.min(100, f.w * 0.3));
      expect(r.door!.t).toBeGreaterThanOrEqual(r.scene!.t);
      expect(r.door!.b).toBeLessThanOrEqual(r.scene!.b + 1);
      expect(f.w).toBeLessThanOrEqual(width);
      await expect(page.getByRole("link", { name: /^Come in/ })).toHaveAttribute("href", /^\/opera\/[a-z0-9-]+\/$/);
      expect(bad).toEqual([]);
    });
  }
  test("forced colours: the name, the way in and the bills are still there to read", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await page.goto("/opera/", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1, name: "Opera House" })).toBeAttached();
    expect((await page.locator(".of-sign svg").boundingBox())!.width, "the drawn name has a box").toBeGreaterThan(80);
    await expect(page.getByRole("link", { name: /^Come in/ })).toBeVisible();
    await expect(page.locator(".oh-bill h2").first()).toBeVisible();
  });
  test("keyboard: Tab reaches the way in and the bills' Play with a visible ring", async ({ page }) => {
    await page.goto("/opera/", { waitUntil: "networkidle" });
    const ring = async (sel: string) => { await page.locator(sel).first().focus(); return page.evaluate((s) => { const e = document.querySelector(s)!; const c = getComputedStyle(e); return { w: parseFloat(c.outlineWidth), style: c.outlineStyle, color: c.outlineColor }; }, sel); };
    for (const sel of [".of-in", ".oh-pieces .oh-button"]) { const o = await ring(sel); expect(o.style, sel).not.toBe("none"); expect(o.w, sel).toBeGreaterThanOrEqual(2); }
    const quay = await ring(".of-in"), bill = await ring(".oh-pieces .oh-button");
    expect(quay.color).not.toBe(bill.color); // brass on the dark quay, blue on the cream bill
  });
});

test("the bill's entry can be read: its title leads to the whole entry under the script (for a bill whose entry is printed: a piece whose agent would have a machine's name shown prints none, and its title is plain)", async ({ page }) => {
  await page.goto("/opera/");
  const link = page.locator(".oh-bill .oh-from cite a");
  await expect(link).toHaveCount(1);
  await link.click();
  await expect(page).toHaveURL(/#entry$/);
  const entry = page.locator("#entry");
  await expect(entry.locator("h2")).toBeInViewport();
  expect(await entry.locator("p").count()).toBeGreaterThan(2);
});

test("the cases by the door hold tonight's title, whole", async ({ page }) => {
  for (const width of [320, 390, 820, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/opera/");
    const cases = await page.locator(".of-case").evaluateAll((els) => els.map((e) => ({ text: e.textContent!.trim(), over: Math.max(e.scrollWidth - e.clientWidth, e.scrollHeight - e.clientHeight) })));
    expect(cases, String(width)).toHaveLength(2);
    for (const c of cases) { expect(c.text.length, String(width)).toBeGreaterThan(3); expect(c.over, `${width}: ${c.text}`).toBeLessThanOrEqual(1); }
  }
});
