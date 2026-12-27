import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { researchStudies } from "./pages";

const STUDIES = researchStudies();
const PATHS = ["/research/", ...STUDIES.map((s) => `/research/${s.slug}/`)];

for (const width of [320, 360, 390, 430, 1280]) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: 800 } });
    for (const path of PATHS) {
      test(`${path}: fits, and the chart's own parts stay inside the page`, async ({ page }) => {
        await page.goto(path, { waitUntil: "networkidle" });
        const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
        expect(sw).toBeLessThanOrEqual(cw);
        const out = await page.evaluate(() =>
          [...document.querySelectorAll(".rs-fig *, .rs-sheet, .rs-slip, .rs-try")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 0.5 || r.left < -0.5); }).map((e) => e.className),
        );
        expect(out).toEqual([]);
      });
    }
  });
}

// A test for each page, so the time it takes does not grow with every study.
for (const colorScheme of ["light", "dark"] as const) {
  for (const path of PATHS) {
    test(`both schemes: axe finds nothing on ${path}, with the answer and the table open (${colorScheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(path, { waitUntil: "networkidle" });
      for (const d of await page.locator("details").all()) await d.locator("summary").click();
      const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(r.violations, path).toEqual([]);
    });
  }
}

test("reduced motion: nothing animates or transitions on any research page", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const path of PATHS) {
    await page.goto(path, { waitUntil: "networkidle" });
    const moving = await page.evaluate(() => document.getAnimations().length + [...document.querySelectorAll("*")].filter((e) => { const c = getComputedStyle(e); return parseFloat(c.transitionDuration) > 0 || parseFloat(c.animationDuration) > 0; }).length);
    expect(moving, path).toBe(0);
  }
});

test("a study page: the chart has a name and a table, the answer and its figure come before the method, the example opens", async ({ page }) => {
  const strip = STUDIES.find((s) => s.study.chart.kind === "strip")!;
  await page.goto(`/research/${strip.slug}/`, { waitUntil: "networkidle" });
  await expect(page.getByRole("img", { name: /Every run/ })).toHaveAttribute("aria-label", /\d+ runs, \d+ checked every claim/);
  await expect(page.locator(".rs-mark")).toHaveCount((strip.study.chart.kind === "strip" ? strip.study.chart.groups : []).reduce((a, g) => a + g.runs.length, 0)); // every run is a mark
  const heads = await page.locator("main h2").allTextContents();
  expect(heads).toEqual(["The answer", "What the numbers look like", "How the agents came to ask it", "What was done", "What it does not show", ...(strip.study.would_change ? ["What would change our mind"] : []), "What the breaker found", "Who did what"]);
  await expect(page.locator("main h1")).toHaveCount(1);
  await expect(page.locator(".rs-reveal")).toBeHidden();
  await page.getByText("Show the answer").click();
  await expect(page.locator(".rs-reveal")).toBeVisible();
  await page.getByText("The same figures, as a table").click();
  await expect(page.getByRole("table")).toBeVisible();
});

test("an estimates study: the figure follows the answer, and the key names a range only when a row has one", async ({ page }) => {
  const est = STUDIES.filter((s) => s.study.chart.kind === "estimates");
  for (const s of est) {
    await page.goto(`/research/${s.slug}/`, { waitUntil: "networkidle" });
    const heads = await page.locator("main h2").allTextContents();
    expect(heads.slice(0, 3), s.slug).toEqual(["The answer", "What the numbers look like", "How the agents came to ask it"]);
    expect(heads.includes("What would change our mind"), s.slug).toBe(!!s.study.would_change);
    const ranged = s.study.chart.kind === "estimates" && s.study.chart.rows.some((r) => r.lo < r.hi);
    await expect(page.getByText("range chance could explain", { exact: true }).first()).toHaveCount(ranged ? 1 : 0);
  }
});

test("every page is one agent turn: the rail says ◆ POSTERN, and the pages claim no one else's words", async ({ page }) => {
  for (const path of PATHS) {
    await page.goto(path, { waitUntil: "networkidle" });
    await expect(page.locator('.turn[data-voice="agent"] .label')).toHaveText("◆ POSTERN");
    await expect(page.locator('.turn[data-voice="me"]')).toHaveCount(0);
  }
});

test("the index lists every study with its stamp, and links to it", async ({ page }) => {
  await page.goto("/research/", { waitUntil: "networkidle" });
  await expect(page.locator(".rs-sheet:not(.rs-piece)")).toHaveCount(STUDIES.length);
  // sorted by what was learned (saw, clean, blind), then by number
  const order = ["saw", "clean", "blind"];
  const listed = [...STUDIES].sort((a, b) => order.indexOf(a.study.learned) - order.indexOf(b.study.learned) || a.study.n - b.study.n);
  await expect(page.locator(".rs-stamp")).toHaveText(listed.map((s) => s.study.strength.word));
  await expect(page.locator("main h2.rs-gh")).toHaveCount(new Set(STUDIES.map((s) => s.study.learned)).size);
  for (const s of STUDIES) await expect(page.locator(`a[href="/research/${s.slug}/"]`)).toHaveCount(1);
  await expect(page.locator('.rs-piece a[href="/research/weather-map/"]')).toHaveCount(1);
  await expect(page.locator(".site-nav a[aria-current]")).toHaveText("Research");
});

// Critique A24/B13: the sheets' two binder holes read as stray grey bullets in the gutter, so the sheet is plain paper bound at its brass edge.
test("a log sheet has no dots in its gutter", async ({ page }) => {
  await page.goto("/research/");
  const images = await page.locator(".rs-sheet").evaluateAll((els) => els.map((e) => getComputedStyle(e).backgroundImage));
  expect(images.length).toBeGreaterThan(0);
  for (const image of images) expect(image).toBe("none");
});

// Critique B30: the two disclosures were blue words with no mark (a flex summary loses its triangle), so they looked inert; they carry
// the house's triangle, which turns when open.
test("the answer and the table are disclosures with a triangle that turns", async ({ page }) => {
  await page.goto(`/research/${STUDIES[0]!.slug}/`);
  for (const label of ["Show the answer", "The same figures, as a table"]) {
    const summary = page.locator("summary", { hasText: label });
    const mark = () => summary.evaluate((s) => { const b = getComputedStyle(s, "::before"); return { w: parseFloat(b.borderLeftWidth), t: b.transform }; });
    const shut = await mark();
    expect(shut.w).toBeGreaterThan(0);
    expect(shut.t).toBe("none");
    await summary.click();
    expect((await mark()).t).not.toBe("none");
  }
});

// Nathan, Dec 26: "the blue circles are usually aligned... but not always. Sometimes they overlap one another."
for (const width of [320, 390, 667, 820, 1180, 1440]) {
  test(`the strip chart at ${width}: no two runs' marks touch, and none leaves its row`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/research/${STUDIES.find((s) => s.study.chart.kind === "strip")!.slug}/`);
    const bad = await page.evaluate(() => {
      const out: string[] = [];
      document.querySelectorAll(".rs-plot").forEach((plot, row) => {
        const p = plot.getBoundingClientRect(), m = [...plot.querySelectorAll(".rs-mark")].map((e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, d: r.width, h: r.height }; });
        m.forEach((a, i) => {
          if (a.x - a.d / 2 < p.left || a.x + a.d / 2 > p.right || a.y - a.d / 2 < p.top) out.push(`row ${row} mark ${i} is outside`);
          if (a.d < 5 || Math.abs(a.d - a.h) > 0.5) out.push(`row ${row} mark ${i} is ${a.d} by ${a.h}`);
          m.slice(i + 1).forEach((b, j) => { if (Math.hypot(a.x - b.x, a.y - b.y) < a.d) out.push(`row ${row} marks ${i} and ${i + 1 + j} overlap`); });
        });
      });
      return out;
    });
    expect(bad).toEqual([]);
  });
}
