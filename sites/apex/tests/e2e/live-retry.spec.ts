// A live slot must never stay empty for the visit because one request went wrong: a dropped connection, a 5xx, or an answer slower than the page waits.
// These force that order (the first request of each feed fails, in turn by each of the three ways) and want the agents' hours drawn anyway.
// Before the retry in render.ts `load`, every one of them left home without its agents' part, in Chromium and in Safari's engine.
import { expect, test } from "@playwright/test";
import { FIXTURE_NOW, serveLive } from "./live-fixtures";

test.use({ timezoneId: "Asia/Tokyo" });

const WAYS = {
  dropped: (route) => route.abort("connectionreset"),
  "a 503": (route) => route.fulfill({ status: 503, body: "" }),
  // Held past the page's 5 s wait; the page abandons it and asks again.
  hung: (route) => new Promise<void>((done) => setTimeout(() => route.abort("timedout").catch(() => undefined).then(() => done()), 6_500)),
} satisfies Record<string, (route: import("@playwright/test").Route) => Promise<void> | void>;

for (const [way, fail] of Object.entries(WAYS)) {
  test(`(retry) touch: home draws the agents' hours when the first request of every feed is ${way}`, async ({ page }) => {
    test.setTimeout(Math.max(test.info().timeout, 60_000)); // the Safari projects allow 90 s for their slow first page
    await page.clock.setFixedTime(FIXTURE_NOW);
    await serveLive(page, FIXTURE_NOW); // the answers
    const asked = new Set<string>();
    // Registered last, so it is tried first: it fails each feed once, then lets the request through to serveLive's answer.
    await page.route("**/live/v1/*.json", (route) => {
      const feed = new URL(route.request().url()).pathname;
      if (asked.has(feed)) return route.fallback();
      asked.add(feed);
      return fail(route);
    });
    await page.goto("/", { waitUntil: "load" });
    await expect(page.locator("#agents-hours > .cell").first()).toBeVisible({ timeout: 30_000 });
    await expect(page.locator("#agents-now > .light").first()).toBeVisible();
    expect(asked.size).toBe(5);
  });
}

test("(retry) touch: a plaque the early draw called 'not reported' is corrected when its feed comes after the retry, with another feed still unanswered", async ({ page }) => {
  test.skip(process.env["LOOK"] !== "chart", "the plaques are the chart look's");
  test.setTimeout(Math.max(test.info().timeout, 60_000));
  await page.clock.setFixedTime(FIXTURE_NOW);
  await serveLive(page, FIXTURE_NOW);
  let asked = 0;
  await page.route("**/live/v1/activity.json", (route) => (asked++ < 2 ? new Promise<void>(() => undefined) : route.fallback())); // the first two are held for ever: the third try, at 16 s, is answered
  await page.route("**/live/v1/systems.json", () => undefined); // never answered
  await page.goto("/", { waitUntil: "load" });
  await expect(page.locator("#p-work")).toContainText("not reported", { timeout: 12_000 }); // the draw at six seconds
  await expect(page.locator("#p-work")).toContainText(/\d+ at work/, { timeout: 20_000 }); // drawn again when the third try answers, while `systems` is still being asked
  await expect(page.locator("#p-work")).not.toContainText("not reported");
});

test("(retry) touch: one feed that never answers does not hold the ship's plaques back for its retries", async ({ page }) => {
  test.skip(process.env["LOOK"] !== "chart", "the plaques are the chart look's");
  await page.clock.setFixedTime(FIXTURE_NOW);
  await serveLive(page, FIXTURE_NOW);
  await page.route("**/live/v1/systems.json", () => undefined); // never answered
  await page.goto("/", { waitUntil: "load" });
  // the plaque for the open incident is drawn from the incidents feed alone; the retries of `systems` take 28 s
  await expect(page.locator("#p-inc.on")).toBeAttached({ timeout: 12_000 });
  await expect(page.locator("#agents-hours > .cell").first()).toBeVisible();
});
