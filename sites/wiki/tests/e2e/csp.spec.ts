import { expect, test } from "@playwright/test";
import { PAGES } from "./pages";

// The server applies the exact production CSP, so anything the browser blocks
// here would be blocked on bottomuplabs.ai too. A page has one script, the
// cards script (Escape closes a card), as an external file from this origin; the
// index, the 404 and a removed page's answer have none.
for (const { name, path, status } of PAGES) {
  const cards = status === 200 && path !== "/" && path !== "/mathematics/";
  test(`${name}: no CSP violations and ${cards ? "only the cards script" : "no scripts"}`, async ({ page }) => {
    const violations: string[] = [];
    page.on("console", (msg) => {
      if (/Content.Security.Policy/i.test(msg.text())) violations.push(msg.text());
    });
    await page.addInitScript(() => {
      document.addEventListener("securitypolicyviolation", (e) => {
        console.log(`Content-Security-Policy violation: ${e.violatedDirective} ${e.blockedURI}`);
      });
    });
    const res = await page.goto(path, { waitUntil: "networkidle" });
    expect(res?.status()).toBe(status);
    expect(violations).toEqual([]);
    const scripts = page.locator("script");
    await expect(scripts).toHaveCount(cards ? 1 : 0);
    if (cards) {
      expect(await scripts.getAttribute("src")).toMatch(/^\/_astro\/[^/]+\.js$/);
      expect(await scripts.textContent()).toBe("");
    }
  });
}
