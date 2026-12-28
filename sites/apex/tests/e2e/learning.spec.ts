import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// The learning window, built from the synthetic fixture feed (`npm run
// build:fixtures` names it in LEARNING_FEED): one page of each depth. The
// header's Learning link is in every page's baseline; the window's own pages
// are kept out of PAGES, since their charts are of the fixture.
const LEARNING = [
  { name: "learning overview", path: "/learning/" },
  { name: "learning subject", path: "/learning/widgets/" },
  { name: "learning notebook", path: "/learning/widgets/01-first-widget/" },
  { name: "learning card", path: "/learning/card/1001/" },
  { name: "learning heartbeat", path: "/learning/heartbeat/" },
];

function watchCsp(page: import("@playwright/test").Page): string[] {
  const violations: string[] = [];
  page.on("console", (msg) => {
    if (/Content.Security.Policy/i.test(msg.text())) violations.push(msg.text());
  });
  page.on("pageerror", (err) => violations.push(`page error: ${err.message}`));
  return violations;
}

for (const { name, path } of LEARNING) {
  test(`${name}: serves, no CSP violations`, async ({ page }) => {
    const violations = watchCsp(page);
    await page.addInitScript(() => {
      document.addEventListener("securitypolicyviolation", (e) => {
        console.log(`Content-Security-Policy violation: ${e.violatedDirective} ${e.blockedURI}`);
      });
    });
    const res = await page.goto(path, { waitUntil: "networkidle" });
    expect(res?.status()).toBe(200);
    expect(violations).toEqual([]);
    // Only the heartbeat carries script; every other page is 0 KB of it.
    const executable = page.locator('script:not([type="application/json"])');
    if (path.includes("heartbeat")) await expect(executable).toHaveCount(1);
    else await expect(executable).toHaveCount(0);
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`${name} (${colorScheme}): no axe violations`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(path, { waitUntil: "networkidle" });
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test("heartbeat: Replay runs under the production CSP", async ({ page }) => {
  const violations = watchCsp(page);
  await page.goto("/learning/heartbeat/", { waitUntil: "networkidle" });
  const play = page.locator("#hb-play");
  await expect(play).toHaveText("Replay");
  await play.click();
  await expect(play).toHaveAttribute("aria-pressed", "true");
  expect(violations).toEqual([]);
});

test("heartbeat: a replay pauses when its dots are scrolled out of view, and Resume runs it again", async ({ page }) => {
  await page.goto("/learning/heartbeat/", { waitUntil: "networkidle" });
  const play = page.locator("#hb-play");
  await play.click();
  await expect(play).toHaveText("Pause");
  await page.evaluate(() => { const pad = document.createElement("div"); pad.style.height = "6000px"; document.body.append(pad); scrollTo(0, 6000); });
  await expect(play).toHaveText("Resume");
  await page.evaluate(() => scrollTo(0, 0));
  await play.click();
  await expect(play).toHaveText("Pause");
});

test("the header links to the window, and marks it current inside it", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: "Learning" })).toHaveAttribute("href", "/learning/");
  await page.goto("/learning/widgets/");
  await expect(page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: "Learning" })).toHaveAttribute("aria-current", "true");
});

test("heartbeat: the words name no hue the page does not draw (a pass is the cards' cool hue, cyan in the chart room)", async ({ page }) => {
  await page.goto("/learning/heartbeat/");
  const intro = page.locator("p.lw.rule").first();
  await expect(intro).toContainText("for a pass");
  await expect(intro).not.toContainText("green");
});

test("card: the prompt's inline code is code, with no backticks left in the text", async ({ page }) => {
  await page.goto("/learning/card/1001/");
  const front = page.locator("pre.front");
  await expect(front).not.toContainText("`");
  await expect(front.locator("code")).toHaveText("make_one_0(xs)");
});

test("card: the settled line is drawn dashed in brass, and the strip's labels stay readable on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/learning/card/1001/");
  const rule = page.locator(".strip line.strip-rule");
  await expect(rule).toHaveCount(1);
  const [dash, stroke, axis] = await rule.evaluate((el) => {
    const axisLine = el.parentElement!.querySelector("line:not(.strip-rule)")!;
    return [getComputedStyle(el).strokeDasharray, getComputedStyle(el).stroke, getComputedStyle(axisLine).stroke];
  });
  expect(dash).not.toBe("none");
  expect(stroke).not.toBe(axis);
  const heights = await page.locator(".strip svg text").evaluateAll((els) => els.map((t) => t.getBoundingClientRect().height));
  for (const h of heights) expect(h).toBeGreaterThanOrEqual(9);
});

test("subject: a notebook's status is its own line under the title, and its bar is level with the title's first line", async ({ page }) => {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/learning/widgets/");
    const row = page.locator("table.lw-table tbody tr").filter({ has: page.locator(".status") }).first();
    const status = row.locator(".status");
    await expect(status).toHaveText("in progress");
    const title = await row.locator("td:first-child a").evaluate((a) => [...a.getClientRects()].map((r) => ({ top: r.top, bottom: r.bottom })));
    const s = (await status.boundingBox())!;
    expect(s.y).toBeGreaterThanOrEqual(title.at(-1)!.bottom - 1);
    const bar = (await row.locator(".barcell svg").boundingBox())!;
    const firstLine = title[0]!;
    expect(Math.abs(bar.y + bar.height / 2 - (firstLine.top + firstLine.bottom) / 2)).toBeLessThan(6);
  }
});

test("the line of days on the overview is one link to darkdell.net/days/ and one Tab stop, flags by width", async ({ page }) => {
  await page.goto("/learning/", { waitUntil: "networkidle" });
  const link = page.getByRole("link", { name: /^Days, .* to .*: all the days/ });
  await expect(link).toHaveCount(1);
  expect(await link.getAttribute("href")).toBe("https://darkdell.net/days/");
  expect(await link.evaluate((el) => (el as HTMLElement).tabIndex)).toBe(0);
  // The latest fourteen days on a phone, twenty-four from 36rem.
  const shown = () => page.locator(".dl-flags > *").evaluateAll((els) => els.filter((e) => getComputedStyle(e).display !== "none").length);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await shown()).toBe(14);
  await page.setViewportSize({ width: 1280, height: 800 });
  expect(await shown()).toBe(24);
  await link.focus();
  await expect(link).toBeFocused();
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});
