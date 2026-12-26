import { expect, test } from "@playwright/test";
import { PAGES } from "./pages";
import { serveLive } from "./live-fixtures";

// The server applies the exact production CSP, so anything the browser blocks
// here would be blocked on bottomuplabs.ai too. The live snapshots are served,
// so home's script runs and draws under it. Home has exactly one script, the
// live script, as an external file from this origin (Ruling 6), and the cards
// script (Escape closes a card); the pages with cards but no live script have
// the cards script alone, and the others none. The council page has both, as
// home does.
const isAgent = (path: string) => path.startsWith("/agents/");
const CARDS = new Set(["/", "/about/", "/timeline/", "/council/", "/builds/", "/credits/"]);
const LIVE = new Set(["/", "/council/"]);
const live = (path: string) => LIVE.has(path) || isAgent(path);
const cards = (path: string) => CARDS.has(path) || isAgent(path) || path.startsWith("/research/");
// /builds/ has the cards script and the wall's own (src/wall/enhance.js: the touch rule, the middle band, the live drawings).
const WALL = new Set(["/builds/"]);
const scriptsOn = (path: string) => (live(path) || WALL.has(path) ? 2 : cards(path) ? 1 : 0);
for (const { name, path, status } of PAGES) {
  test(`${name}: no CSP violations and ${live(path) ? "only the live and cards scripts" : WALL.has(path) ? "only the wall's and the cards scripts" : cards(path) ? "only the cards script" : "no scripts"}`, async ({ page }) => {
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
    const scripts = page.locator("script");
    await expect(scripts).toHaveCount(scriptsOn(path));
    for (const script of await scripts.all()) {
      expect(await script.getAttribute("src")).toMatch(/^\/_astro\/[^/]+\.js$/);
      expect(await script.textContent()).toBe("");
    }
    if (path === "/council/") await expect(page.locator("#c-now")).toBeVisible();
    if (isAgent(path)) await expect(page.locator("#ap-hero")).toBeVisible();
    if (path === "/") await expect(page.locator("#lights")).toBeVisible();
  });
}
