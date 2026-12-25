import { expect, test } from "@playwright/test";
import { FIXTURE_NOW, serveLive } from "./live-fixtures";

// Home's ship must not lie over the wake's caption ("THE WAKE · AGENTS AT WORK, BY HOUR") at any width.
test.skip(process.env["LOOK"] !== "chart", "the scene is the chart look's");

for (const width of [320, 390, 768, 1280]) {
  test(`the hull stays clear of the wake's caption at ${width}`, async ({ page }) => {
    await page.clock.setFixedTime(FIXTURE_NOW);
    await serveLive(page, FIXTURE_NOW);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/", { waitUntil: "networkidle" });
    const box = (s: string) => page.locator(s).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { top: r.top + scrollY, bottom: r.bottom + scrollY, left: r.left, right: r.right }; });
    const tag = await box(".wake-tag");
    const hull = await box(".sc-hull");
    // the drawings' boxes do not meet the caption's (a small margin for the ship's bob)
    expect(hull.bottom).toBeLessThanOrEqual(tag.top - 1);
    // the keel's shadow hangs below the drawing and may reach the caption's row: the wake must paint above it, so the tag is never covered
    const tc = await page.locator(".wake-tag").evaluate((e) => { const r = e.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === e || e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); });
    expect(tc).toBe(true);
    for (const f of [0.12, 0.5, 0.9]) {
      const covered = await page.locator(".wake-tag").evaluate((e, f) => { const r = e.getBoundingClientRect(); const el = document.elementFromPoint(r.left + r.width * f, r.top + r.height * 0.6); return !!el && !e.contains(el) && !el.closest(".wake-window"); }, f);
      expect(covered).toBe(false);
    }
  });
}

// The sun's glow reaches over the header (high sun, or any hour with no script): it must not take the menu's clicks.
test("the sun's and moon's glow take no clicks", async ({ page }) => {
  await page.goto("/");
  for (const id of ["sc-sun-g", "sc-moon-g"]) expect(await page.locator(`#${id}`).evaluate((e) => getComputedStyle(e).pointerEvents)).toBe("none");
});
