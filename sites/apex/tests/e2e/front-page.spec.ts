import { expect, test, type Page } from "@playwright/test";
import { FIXTURE_NOW, serveLive, snapshots } from "./live-fixtures";
import { courseOf } from "../../src/lib/stage.ts";

// What the front page gained and lost: the passing ship (never across the title board), the minute rule, the unknown flag and the row that left.
test.skip(process.env["LOOK"] !== "chart", "the stage is the chart look's");
test.setTimeout(120_000);

const WIDTHS = [390, 744, 820, 1180, 1440];
/** December, so New York is UTC-5 all through. */
const iso = (day: string, sod: number) => new Date(Date.parse(`${day}T05:00:00Z`) + sod * 1000).toISOString();

async function open(page: Page, width: number, now = FIXTURE_NOW, edit?: (s: Record<string, any>) => void) {
  await page.clock.setFixedTime(now);
  await page.addInitScript(() => { localStorage.setItem("stage-paused", "1"); localStorage.setItem("stage-opening", "off"); });
  await serveLive(page, now, "pictures");
  if (edit) {
    const snaps = snapshots(now, "pictures") as Record<string, any>;
    edit(snaps);
    await page.route("**/live/v1/systems.json", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify(snaps["systems"]) }));
  }
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/", { waitUntil: "networkidle" });
}
const pose = (page: Page, at: string) => page.evaluate((a) => document.getElementById("stage")!.dispatchEvent(new CustomEvent("stage:pose", { detail: { p: 0, t: 0, at: a } })), at);
const rect = (page: Page, sel: string) => page.evaluate((s) => { const r = document.querySelector(s)!.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; }, sel);

test.describe("the passing ship", () => {
  for (const width of WIDTHS) {
    test(`${width}: she crosses the stage in view and never touches the title board`, async ({ page }) => {
      await open(page, width);
      const stage = await rect(page, "#stage");
      for (const day of ["2026-12-27", "2026-12-28", "2026-12-29"]) {
        const c = courseOf(day);
        const xs: number[] = [];
        for (const p of [0.02, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 0.98]) {
          await pose(page, iso(day, c.first + 40 * c.cycle + p * c.cross));
          const ship = await rect(page, "#pass");
          const sign = await rect(page, "#sign img");
          expect(await page.locator("#pass").isHidden(), `${day} ${p}`).toBe(false);
          const apart = ship.r <= sign.l || ship.l >= sign.r || ship.b <= sign.t || ship.t >= sign.b;
          expect(apart, `${day} p=${p} ship ${JSON.stringify(ship)} sign ${JSON.stringify(sign)}`).toBe(true);
          expect(ship.t).toBeGreaterThan(stage.t);
          expect(ship.b).toBeLessThan(stage.b);
          xs.push((ship.l + ship.r) / 2);
        }
        // one way across, in the course's direction
        for (let i = 1; i < xs.length; i++) expect((xs[i]! - xs[i - 1]!) * c.dir, day).toBeGreaterThan(0);
      }
    });
  }
  test("between crossings the stage is empty, and the same night is the same everywhere", async ({ page }) => {
    await open(page, 1180);
    const c = courseOf("2026-12-27");
    await pose(page, iso("2026-12-27", c.first + 40 * c.cycle + c.cross + 60));
    await expect(page.locator("#pass")).toBeHidden();
    await pose(page, iso("2026-12-27", c.first + 40 * c.cycle + c.cross / 2));
    const a = await rect(page, "#pass");
    await pose(page, iso("2026-12-27", c.first + 40 * c.cycle + c.cross / 2));
    expect(await rect(page, "#pass")).toEqual(a);
  });
});

test("a stage at rest still moves her, a minute at a time", async ({ page }) => {
  const c = courseOf("2026-12-27");
  const mid = new Date(iso("2026-12-27", c.first + 40 * c.cycle + 60));
  await page.clock.install({ time: mid });
  await page.addInitScript(() => { localStorage.setItem("stage-paused", "1"); localStorage.setItem("stage-opening", "off"); });
  await serveLive(page, mid, "pictures");
  await page.setViewportSize({ width: 1180, height: 900 });
  await page.goto("/", { waitUntil: "load" });
  await expect(page.locator("#stage")).toHaveClass(/\bstill\b/);
  const before = await rect(page, "#pass");
  await page.clock.runFor(61_000);
  const after = await rect(page, "#pass");
  expect((after.l - before.l) * c.dir).toBeGreaterThan(5);
});

test.describe("the minute rule", () => {
  test("sixty ticks, every fifth amber, the visitor's own minute lit, hidden from screen readers", async ({ page }) => {
    await open(page, 820, new Date("2026-12-21T14:37:20Z"));
    await expect(page.locator("#ticks")).toHaveAttribute("aria-hidden", "true");
    await expect(page.locator("#ticks i")).toHaveCount(60);
    expect(await page.locator("#ticks i.q").count()).toBe(12);
    const lit = await page.evaluate(() => [...document.querySelectorAll("#ticks i")].findIndex((i) => i.classList.contains("now")));
    expect(lit).toBe(await page.evaluate(() => new Date().getMinutes()));
    expect(await page.locator("#ticks i.now").count()).toBe(1);
  });
  test("the rule fits the width at every size, with nothing over the plaques", async ({ page }) => {
    for (const width of WIDTHS) {
      await open(page, width);
      const t = await rect(page, "#ticks");
      const p = await rect(page, "#plaques");
      expect(t.t, String(width)).toBeGreaterThanOrEqual(p.b);
      expect(t.l).toBeGreaterThanOrEqual(0);
      expect(t.r).toBeLessThanOrEqual(width);
    }
  });
});

test.describe("what left", () => {
  test("no today row, and a flag with nothing to report is not drawn", async ({ page }) => {
    await open(page, 820, FIXTURE_NOW, (s) => { for (const l of s["systems"].lights) if (l.id === "cluster-flux") Object.assign(l, { value: "unknown", state: "unknown" }); });
    await expect(page.locator("#lights .light").first()).toBeVisible();
    await expect(page.locator("#lights .light[data-state=unknown]")).toHaveCount(0);
    await expect(page.locator("#lights")).not.toContainText("unknown");
    await expect(page.locator("#dots, #cards, #notebook")).toHaveCount(0);
  });
});
