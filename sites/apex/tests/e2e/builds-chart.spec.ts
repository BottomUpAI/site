import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { FIXTURE_NOW, serveLive } from "./live-fixtures";

// /builds/ in the chart look: one porthole per build, a tag with the lamp, nothing sideways at 320.
const CHART = process.env["LOOK"] === "chart";
test.skip(!CHART, "the porthole shelf is the chart look's");

test("one turn, a porthole and a tag for every build, pictures sized, only the first eager", async ({ page }) => {
  await serveLive(page, FIXTURE_NOW);
  await page.goto("/builds/", { waitUntil: "networkidle" });
  await expect(page.locator(".turn[data-by='Akmon']")).toHaveCount(1);
  const items = page.locator(".bp-shelf > .bp");
  const n = await items.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) {
    const img = items.nth(i).locator("img");
    await expect(img).toHaveAttribute("width", "640");
    await expect(img).toHaveAttribute("height", "336");
    await expect(img).toHaveAttribute("loading", i === 0 ? "eager" : "lazy");
    await expect(items.nth(i).locator(".bp-access")).toContainText(/Open to anyone|Invitation only/);
    await expect(items.nth(i).locator("a.bp-name")).toHaveAttribute("href", /^https:/);
  }
});

test("the portholes bob, and stop under reduced motion", async ({ page }) => {
  await page.goto("/builds/");
  expect(await page.locator(".bp-ring").first().evaluate((e) => getComputedStyle(e).animationName)).toBe("bp-bob");
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await page.locator(".bp-ring").first().evaluate((e) => getComputedStyle(e).animationName)).toBe("none");
});

test("no sideways scroll at 320, and the pictures come from this origin", async ({ page }) => {
  const remote: string[] = [];
  page.on("request", (r) => { if (!r.url().startsWith("http://localhost")) remote.push(r.url()); });
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/builds/", { waitUntil: "networkidle" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(remote).toEqual([]);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`no axe violations, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/builds/", { waitUntil: "networkidle" });
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(r.violations).toEqual([]);
  });
}

test("at 390 the host reads as a link and breaks only between its labels, never inside one", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await serveLive(page, FIXTURE_NOW);
  await page.goto("/builds/", { waitUntil: "networkidle" });
  const hosts = page.locator(".bp-host");
  expect(await hosts.count()).toBeGreaterThan(0);
  for (const h of await hosts.all()) {
    expect(await h.evaluate((e) => getComputedStyle(e).textDecorationLine)).toContain("underline");
    // each label (fixture-one, .build, ...) sits on one line: a hyphened one is a whole box, the others text between break points
    const lines = await h.evaluate((e) =>
      [...e.childNodes].filter((n) => n.nodeName !== "WBR").map((n) => {
        const r = document.createRange();
        r.selectNodeContents(n);
        return { t: n.textContent, tops: new Set([...r.getClientRects()].map((b) => Math.round(b.top))).size };
      }),
    );
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines) expect(l.tops, l.t ?? "").toBe(1);
    expect(await h.evaluate((e) => e.textContent)).toMatch(/^[a-z0-9.-]+$/);
  }
});
