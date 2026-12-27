import { expect, test } from "@playwright/test";
import { PAGES, PLAYS } from "./pages";
import { serveLive } from "./live-fixtures";

// The server applies the exact production CSP, so anything the browser blocks
// here would be blocked on bottomuplabs.ai too. The live snapshots are served,
// so home's script runs and draws under it. Home has exactly one script, the
// live script, as an external file from this origin (Ruling 6), and the cards
// script (Escape closes a card); the pages with cards but no live script have
// the cards script alone, and the others none. The council page has both, as
// home does.
const isAgent = (path: string) => path.startsWith("/agents/");
const CARDS = new Set(["/", "/about/", "/timeline/", "/council/", "/builds/", "/credits/", "/opera/"]);
const LIVE = new Set(["/", "/council/"]);
const live = (path: string) => LIVE.has(path) || isAgent(path);
const cards = (path: string) => CARDS.has(path) || (path.startsWith("/paper/") && path !== "/paper/back/") || isAgent(path) || path.startsWith("/research/");
// /builds/ has the cards script and the wall's own (src/wall/enhance.js: the touch rule, the middle band, the live drawings);
// the weather map has its own script (the sheet) beside the cards script, and a play of the opera house its own entry (the Begin button). Both are external files from this origin.
const OWN = new Set(["/builds/", "/research/weather-map/", ...PLAYS]);
// home's stage has a third, the opening's own (open-home.ts: two kilobytes that run before the page's, see HomeStage.astro)
// the crystals page and the slime mould's each have one, their own (src/scripts/crystals.ts, slime-mould.ts), and no cards script
const scriptsOn = (path: string) => (path === "/" ? 3 : path === "/wardian-case/crystals/" || path === "/wardian-case/slime-mould/" ? 1 : live(path) || OWN.has(path) ? 2 : cards(path) ? 1 : 0);
for (const { name, path, status } of PAGES) {
  test(`${name}: no CSP violations and ${path === "/" ? "only the live, cards and opening scripts" : live(path) ? "only the live and cards scripts" : OWN.has(path) ? "only its own and the cards script" : cards(path) ? "only the cards script" : "no scripts"}`, async ({ page }) => {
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
    if (PLAYS.includes(path)) {
      // the player, the piece and the stage's own sheets and pictures load under the policy too: nothing blocked, a hold and a credits dialog work
      await page.getByRole("button", { name: "Begin" }).click();
      await expect(page.getByRole("button", { name: "Hold" })).toBeFocused({ timeout: 60_000 });
      await page.getByRole("button", { name: "Credits" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      expect(violations).toEqual([]);
    }
  });
}
