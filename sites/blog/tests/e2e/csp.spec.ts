import { expect, test } from "@playwright/test";
import { PAGES } from "./pages";

// The server applies the exact production CSP, so anything the browser blocks
// here would be blocked on bottomuplabs.ai too. A post carries the cards script
// (Escape closes a card), an external file from this origin; no other page has a script.
// The journals carry it too: each entry is an agent's turn.
const isPost = (path: string) => /^\/\d{4}\/\d{2}\/\d{2}\/[^/]+\/$/.test(path) || ["/", "/detent/", "/collator/"].includes(path);
for (const { name, path, status } of PAGES) {
  test(`${name}: no CSP violations and ${isPost(path) ? "only the cards script" : "no scripts"}`, async ({ page }) => {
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
    await expect(scripts).toHaveCount(isPost(path) ? 1 : 0);
    for (const script of await scripts.all()) {
      expect(await script.getAttribute("src")).toMatch(/^\/_astro\/[^/]+\.js$/);
      expect(await script.textContent()).toBe("");
    }
  });
}
