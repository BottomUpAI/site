import { expect, test } from "@playwright/test";
import { PAGES } from "./pages";
import { serveLive } from "./live-fixtures";

// The server applies the exact production CSP, so anything the browser blocks
// here would be blocked on bottomuplabs.ai too. The live snapshots are served,
// so home's script runs and draws under it. Home has exactly one script, the
// live script, as an external file from this origin (Ruling 6); every other
// page has none.
for (const { name, path, status } of PAGES) {
  test(`${name}: no CSP violations and ${path === "/" ? "only the live script" : "no scripts"}`, async ({ page }) => {
    const violations: string[] = [];
    page.on("console", (msg) => {
      if (/Content.Security.Policy/i.test(msg.text())) violations.push(msg.text());
    });
    await page.addInitScript(() => {
      document.addEventListener("securitypolicyviolation", (e) => {
        console.log(`Content-Security-Policy violation: ${e.violatedDirective} ${e.blockedURI}`);
      });
    });
    await serveLive(page);
    const res = await page.goto(path, { waitUntil: "networkidle" });
    expect(res?.status()).toBe(status);
    expect(violations).toEqual([]);
    if (path === "/") {
      await expect(page.locator("script")).toHaveCount(1);
      expect(await page.locator("script").getAttribute("src")).toMatch(/^\/_astro\/[^/]+\.js$/);
      expect(await page.locator("script").textContent()).toBe("");
      await expect(page.locator("#lights")).toBeVisible();
    } else {
      await expect(page.locator("script")).toHaveCount(0);
    }
  });
}
