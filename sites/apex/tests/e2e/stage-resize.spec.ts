import { expect, test, type Page } from "@playwright/test";
import { serveLive } from "./live-fixtures";

// Nathan, Dec 26: "the sun can disappear sometimes while resizing". The sun and the moon glide to each minute's place over 58 seconds; a new window
// size is not the passing of time, so they must stand in their place in it at once.
test.skip(process.env["LOOK"] !== "chart", "the stage is the chart look's");

const LATE_DAY = new Date("2026-12-26T20:45:00Z"), NIGHT = new Date("2026-12-24T03:00:00Z"); // the sun low on the right; the moon, near the full, up

async function open(page: Page, width: number, at: Date) {
  await page.clock.setFixedTime(at);
  await serveLive(page, at);
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/", { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.querySelector(".stage.ready"));
  await page.waitForTimeout(3000); // the opening: what hangs has been let down
}
/** Where the disc stands: its middle, and the opening it must be in. */
const at = (page: Page, id: string) => page.evaluate((i) => {
  const b = document.getElementById(i)!.getBoundingClientRect(), s = document.getElementById("stage")!.getBoundingClientRect();
  return { x: b.left + b.width / 2, y: b.top + b.height / 2, l: s.left, r: s.right };
}, id);

for (const [id, when] of [["sun", LATE_DAY], ["moon", NIGHT]] as const) {
  test(`the ${id} stands in its place at once when the window changes size`, async ({ page, context }) => {
    test.setTimeout(90_000);
    await open(page, 1440, when);
    for (const width of [1000, 700, 390, 820, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(400);
      const now = await at(page, id);
      expect(now.x, `${id} is in the opening at ${width}`).toBeGreaterThan(now.l);
      expect(now.x, `${id} is in the opening at ${width}`).toBeLessThan(now.r);
      const fresh = await context.newPage();
      await open(fresh, width, when);
      const want = await at(fresh, id);
      await fresh.close();
      expect(Math.abs(now.x - want.x), `${id} across, at ${width}: ${now.x} for ${want.x}`).toBeLessThan(3);
      expect(Math.abs(now.y - want.y), `${id} up, at ${width}: ${now.y} for ${want.y}`).toBeLessThan(3);
    }
  });
}
