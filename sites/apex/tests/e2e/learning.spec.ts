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

test("the header links to the window, and marks it current inside it", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: "Learning" })).toHaveAttribute("href", "/learning/");
  await page.goto("/learning/widgets/");
  await expect(page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: "Learning" })).toHaveAttribute("aria-current", "true");
});
