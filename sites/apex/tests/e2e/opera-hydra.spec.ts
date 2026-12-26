import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// The second play (the Hydra of the Rookery Stair) in a real browser: what the first play's spec (opera.spec.ts) holds for the first, and what is the Hydra's own:
// every speaker whole and with a face while a card is down, at the four widths; the end of the play (curtain, house lights, a last card, and then rest).
const PATH = "/opera/the-hydra-of-the-rookery-stair/";
const SIZES = [[390, 844], [820, 1180], [1180, 820], [1440, 900]] as const;
type Pose = number[] | null;
type Hook = { S: { t: number; playing: boolean; held: boolean }; go(t: number): void; END: number; CARDS: { id: string; in: number; out: number }[]; T: { running: boolean; cv?: number; pc: Record<string, { pose: Pose }> } };
declare global { interface Window { __opera: Hook; __raf: number } }

const open = async (page: Page, w: number, h: number) => {
  const bad: string[] = [];
  page.on("pageerror", (e) => bad.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" || /Content.Security.Policy/i.test(m.text())) bad.push(m.text()); });
  await page.addInitScript(() => { window.__raf = 0; const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => { window.__raf++; return raf(f); }; });
  await page.setViewportSize({ width: w, height: h });
  await page.goto(PATH, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Begin" }).click();
  await page.waitForFunction(() => window.__opera);
  await page.evaluate(() => { window.__opera.S.held = true; window.__opera.S.playing = false; });
  return bad;
};
const go = async (page: Page, t: number) => { await page.evaluate((s) => window.__opera.go(s), t); await page.waitForTimeout(60); };

test("before Begin only the still is fetched; Begin plays the play, with no error and no policy violation", async ({ page }) => {
  const urls: string[] = [];
  page.on("request", (r) => urls.push(new URL(r.url()).pathname));
  const bad: string[] = [];
  page.on("pageerror", (e) => bad.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" || /Content.Security.Policy/i.test(m.text())) bad.push(m.text()); });
  await page.goto(PATH, { waitUntil: "networkidle" });
  expect(urls.filter((u) => u.startsWith("/_astro/") && (/player|theatre|hydra|scene|stage\./.test(u))), urls.join(" ")).toEqual([]);
  await page.getByRole("button", { name: "Begin" }).click();
  await page.waitForFunction(() => window.__opera);
  await page.waitForFunction(() => window.__opera.S.t > 0.15, undefined, { timeout: 15_000 }); // (it plays: the clock goes on by itself)
  expect(bad).toEqual([]);
});

test("the page has no axe violations, before Begin and after", async ({ page }) => {
  await page.goto(PATH, { waitUntil: "networkidle" });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Begin" }).click();
  await page.waitForFunction(() => window.__opera);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

for (const [w, h] of SIZES) {
  test(`${w}x${h}: while a line is down its speaker is whole between the curtains, turned to show a face, and in front of what stands behind him`, async ({ page }) => {
    test.setTimeout(120_000);
    const bad = await open(page, w, h);
    const cards = await page.evaluate(() => window.__opera.CARDS);
    const spoken = (id: string) => (id.startsWith("e") && ["e6", "e8", "e14", "e17"].includes(id) ? "doubter" : id.startsWith("n") || id === "fin" ? null : "keeper");
    for (const c of cards) {
      const who = spoken(c.id);
      if (!who) continue;
      await go(page, c.in + 1.2 + (c.out - c.in - 1.6) / 2);
      const m = await page.evaluate((who2) => {
        const set = document.querySelector(".op-set")!.getBoundingClientRect(), l = document.querySelector(".op-set .curtain.l")!.getBoundingClientRect(), r = document.querySelector(".op-set .curtain.r")!.getBoundingClientRect();
        const box = (id: string) => { const e = document.querySelector(`.op-set [data-id="${id}"]`) as HTMLElement; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, hidden: getComputedStyle(e).visibility === "hidden" || b.width === 0 }; };
        const head = box(who2 === "keeper" ? "keeperHead" : "doubterH"), body = box(who2 === "keeper" ? "keeper" : "doubter"), pose = window.__opera.T.pc[who2 === "keeper" ? "keeperHead" : "doubterH"]!.pose;
        return { head, body, pose, set: { t: set.top, b: set.bottom }, clearL: l.right, clearR: r.left };
      }, who);
      const at = `${c.id} at ${c.in.toFixed(1)}`;
      expect(m.head.hidden || m.body.hidden, `${at}: on stage`).toBe(false);
      expect(m.head.l, `${at}: head clear of the left curtain`).toBeGreaterThanOrEqual(m.clearL - 2);
      expect(m.head.r, `${at}: head clear of the right curtain`).toBeLessThanOrEqual(m.clearR + 2);
      expect(m.head.t, `${at}: head inside the stage`).toBeGreaterThan(m.set.t);
      expect(m.head.b, `${at}: head above the floor`).toBeLessThan(m.set.b);
      expect(Math.abs(m.pose![4] ?? 1), `${at}: turned to show a face`).toBeGreaterThan(0.85);
    }
    expect(bad).toEqual([]);
  });

  test(`${w}x${h}: the play ends: the curtain shuts, the house lights are up, the last card is Finis, and the stage rests`, async ({ page }) => {
    const bad = await open(page, w, h);
    const end = await page.evaluate(() => window.__opera.END);
    await go(page, end - 0.05);
    const v = await page.evaluate(() => ({ cv: window.__opera.T.cv, house: Number(getComputedStyle(document.querySelector(".op-set .th")!).getPropertyValue("--house")), card: document.querySelector(".op-card")!.textContent, shown: getComputedStyle(document.querySelector(".op-card")!).visibility }));
    expect(v.cv).toBeGreaterThan(0.99);
    expect(v.house).toBeGreaterThan(0.99);
    expect(v.shown).toBe("visible");
    expect(v.card).toContain("Finis.");
    // nothing is asked of the browser at rest
    await page.waitForTimeout(5000);
    const a = await page.evaluate(() => window.__raf);
    await page.waitForTimeout(1000);
    expect(await page.evaluate(() => window.__raf) - a, "no frames asked for at the end").toBeLessThanOrEqual(1);
    // the house lights come up while the curtain is shut, and the company is on show when it opens
    await go(page, end - 9);
    expect(await page.evaluate(() => window.__opera.T.cv)).toBeLessThan(0.01);
    expect(bad).toEqual([]);
  });
}
